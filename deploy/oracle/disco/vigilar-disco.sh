#!/usr/bin/env bash
# Revisión diaria del disco del servidor (SISTEMA-150). La instala y la
# actualiza sola cada publicación (deploy/oracle/disco/instalar.sh); no se corre
# a mano.
#
# Todos los días, aunque sobre lugar (SISTEMA-189): borra lo que se puede
# regenerar (logs del sistema de más de 300 MB, paquetes de apt descargados, caché
# de Docker de más de 5 GB, imágenes sueltas y paquetes de pnpm sin uso) y deja 5
# versiones y 5 respaldos previos a publicar de cada proyecto del servidor, también
# de los que no limpian al publicar. Nunca toca una base ni los respaldos diarios.
#
# Si igual el disco pasa el 80 %, recorta más el caché. Si sigue alto, o si creció
# más de 15 GB en una semana, falla: queda en `systemctl --failed` con lo que más
# ocupa. Con el disco alto, además, el panel de plataforma muestra el aviso.
#
# Siempre (aunque haya lugar) borra las copias viejas del catálogo externo
# (SISTEMA-164): los respaldos hechos a mano y las bases anteriores que deja un
# reemplazo. Sólo cuando ya no hacen falta: el catálogo vigente está instalado y
# sano, y la actualización tiene un respaldo propio más nuevo que esa copia. Esos
# respaldos propios los limita ella misma (quedan dos). Nunca toca otra base.
#
#   gestion-disco --ver    dice qué borraría, sin borrar nada
set -uo pipefail
umbral=80
ver=no
[ "${1:-}" = "--ver" ] && ver=si
catalogo=catalogo_juncos_external
codigos_minimos=20000
uso() { df --output=pcent / | tail -1 | tr -dc '0-9'; }

sql() { runuser -u postgres -- psql -XAtq -v ON_ERROR_STOP=1 -d "$1" -c "$2" 2>/dev/null; }

# El respaldo propio más nuevo, sólo si el catálogo vigente está bien. Sin eso no
# se borra ninguna copia: puede ser la única para volver atrás.
respaldo_vigente() {
  local estado codigos respaldo
  estado=$(systemctl show gestion-catalogo-mensual -p ActiveState --value 2>/dev/null)
  if [ "$estado" = active ] || [ "$estado" = activating ]; then return 1; fi
  grep -q '"instalado"' /var/lib/gestion-catalogo/datos/estado.json 2>/dev/null || return 1
  codigos=$(sql "$catalogo" 'SELECT count(*) FROM reference_catalog.product WHERE eligible') || return 1
  [ "${codigos:-0}" -ge "$codigos_minimos" ] || return 1
  respaldo=$(find /var/backups/gestion-catalogo -maxdepth 1 -type f -name 'catalogo-*.dump' -size +100M 2>/dev/null | sort | tail -1)
  [ -n "$respaldo" ] || return 1
  echo "$respaldo"
}

limpiar_copias_del_catalogo() {
  local respaldo copia base fecha
  respaldo=$(respaldo_vigente) || {
    echo "Copias viejas del catálogo: no se tocan (corriendo, sin instalar o sin respaldo propio)."
    return 0
  }
  while IFS= read -r copia; do
    echo "Copia vieja del catálogo: $copia ($(du -h "$copia" | cut -f1))"
    [ "$ver" = si ] || rm -f -- "$copia"
  done < <(find /var/backups/gestion-external /home/ubuntu -maxdepth 1 -type f \
    \( -name 'catalog*.dump' -o -name 'external-catalog*.dump' \) ! -newer "$respaldo" 2>/dev/null)
  while IFS= read -r base; do
    # Nombre exacto, con su fecha: ninguna otra base puede coincidir.
    [[ "$base" =~ ^catalogo_juncos_external_prev_([0-9]{8})$ ]] || continue
    fecha="${BASH_REMATCH[1]}"
    [ "$fecha" -lt "$(date -u -r "$respaldo" +%Y%m%d)" ] || continue
    echo "Base anterior del catálogo: $base ($(sql postgres "SELECT pg_size_pretty(pg_database_size('$base'))"))"
    # Sin FORCE: si algo la está usando, queda para mañana.
    [ "$ver" = si ] || sql postgres "DROP DATABASE \"$base\"" || echo "  está en uso; queda para mañana."
  done < <(sql postgres "SELECT datname FROM pg_database WHERE datname LIKE 'catalogo\_juncos\_external\_prev\_%'")
}
limpiar_copias_del_catalogo

# Cada proyecto publica en /home/ubuntu/<proyecto>-releases. Lo que está en uso
# sale de los servicios, de `modo-docker` y de `current`. Si no se sabe cuál está
# activa, no se toca nada de ese proyecto. Tampoco si su nombre está en
# /etc/gestion-disco.sin-limpiar (uno por línea): en ese caso sólo avisa.
limpiador=/usr/local/lib/gestion/limpiar-versiones.cjs
limpiar_versiones() {
  local carpeta proyecto respaldos ruta id activa
  local -a en_uso protegidas opcion
  mapfile -t en_uso < <(
    awk 1 /etc/gestion-api/modo-docker /etc/gestion-preprod/modo-docker 2>/dev/null
    systemctl show '*.service' -p WorkingDirectory --value 2>/dev/null | grep -- '-releases/' | sort -u
  )
  for carpeta in /home/ubuntu/*-releases; do
    [ -d "$carpeta" ] && [ ! -L "$carpeta" ] || continue
    proyecto=$(basename "$carpeta"); proyecto=${proyecto%-releases}
    if grep -qxF -- "$proyecto" /etc/gestion-disco.sin-limpiar 2>/dev/null; then
      echo "Versiones de $proyecto: no se tocan (está en la lista de no limpiar)."
      continue
    fi
    protegidas=(); activa=''
    for ruta in "${en_uso[@]}" "$(readlink -f "$carpeta/current" 2>/dev/null)"; do
      id=${ruta#"$carpeta/"}; id=${id%%/*}
      [[ "$id" =~ ^[0-9]{8}-[0-9]{6}-[a-f0-9]{8}$ ]] && [ -d "$carpeta/$id" ] || continue
      protegidas+=("$id"); activa=${activa:-$id}
    done
    if [ -z "$activa" ]; then
      echo "Versiones de $proyecto: no se tocan (no se sabe cuál está en uso)."
      continue
    fi
    respaldos="/var/backups/$proyecto/releases"
    [ -d "$respaldos" ] || respaldos="/var/backups/$proyecto"
    opcion=(); [ "$ver" = no ] || opcion=(--ver)
    node "$limpiador" "$carpeta" "$respaldos" "$activa" "${protegidas[@]}" "${opcion[@]}" |
      sed "s/^/[$proyecto] /"
  done
}
if [ -f "$limpiador" ]; then limpiar_versiones; fi

[ "$ver" = no ] || exit 0

journalctl --vacuum-size=300M >/dev/null 2>&1 || true
apt-get clean >/dev/null 2>&1 || true
if command -v docker >/dev/null 2>&1; then
  docker builder prune -f --max-used-space 5gb >/dev/null 2>&1 || true
  docker image prune -f >/dev/null 2>&1 || true
fi
if [ -x /usr/local/bin/pnpm ] && id ubuntu >/dev/null 2>&1; then
  runuser -u ubuntu -- /usr/local/bin/pnpm store prune >/dev/null 2>&1 || true
fi

antes=$(uso)
if [ "$antes" -ge "$umbral" ]; then
  echo "Disco al ${antes} %: recortando más el caché..."
  journalctl --vacuum-size=100M >/dev/null 2>&1 || true
  if command -v docker >/dev/null 2>&1; then
    docker builder prune -f --max-used-space 2gb >/dev/null 2>&1 || docker builder prune -af >/dev/null 2>&1 || true
  fi
fi

lo_que_mas_ocupa() {
  du -xm --max-depth=3 / 2>/dev/null | sort -rn | awk '$1 >= 1024 { printf "  %.1f GB  %s\n", $1 / 1024, $2 }' | head -15 >&2
}
# Cuánto se usa cada día (MB), para ver si algo crece sin parar mucho antes de
# llegar al 80 %. Se guardan 60 días.
crecimiento_maximo=15360
historial=/var/lib/gestion-disco/uso.txt
usado=$(df --output=used -m / | tail -1 | tr -dc '0-9')
install -d -m 755 "$(dirname "$historial")"
hace_una_semana=$(awk -v limite="$(date -u -d '7 days ago' +%Y%m%d)" '$1 >= limite { print $2; exit }' "$historial" 2>/dev/null)
{ grep -v "^$(date -u +%Y%m%d) " "$historial" 2>/dev/null; echo "$(date -u +%Y%m%d) $usado"; } | tail -60 > "$historial.nuevo"
mv -T "$historial.nuevo" "$historial"

despues=$(uso)
if [ "$despues" -ge "$umbral" ]; then
  echo "ALERTA: el disco sigue al ${despues} % después de limpiar. Lo que más ocupa:" >&2
  lo_que_mas_ocupa
  exit 1
fi
if [ -n "$hace_una_semana" ] && [ $((usado - hace_una_semana)) -ge "$crecimiento_maximo" ]; then
  echo "ALERTA: el disco creció $(((usado - hace_una_semana) / 1024)) GB en una semana. Lo que más ocupa:" >&2
  lo_que_mas_ocupa
  exit 1
fi
echo "Disco bien: ${despues} % usado (antes ${antes} %)."
