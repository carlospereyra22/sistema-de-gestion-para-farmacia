#!/usr/bin/env bash
# Revisión diaria del disco del servidor (SISTEMA-150). La instala y la
# actualiza sola cada publicación (deploy/oracle/disco/instalar.sh); no se corre
# a mano.
#
# Si el disco pasa el 80 %, primero borra sola lo que se puede regenerar (logs
# viejos del sistema, paquetes de apt descargados, caché de Docker y de pnpm).
# Nunca toca la base ni las versiones (de eso se ocupa cada publicación). Si igual
# sigue alto, falla: queda en `systemctl --failed` y el panel de plataforma
# muestra el aviso.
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
[ "$ver" = no ] || exit 0

antes=$(uso)
if [ "$antes" -ge "$umbral" ]; then
  echo "Disco al ${antes} %: limpiando lo que se puede regenerar..."
  journalctl --vacuum-size=300M >/dev/null 2>&1 || true
  apt-get clean >/dev/null 2>&1 || true
  if command -v docker >/dev/null 2>&1; then
    docker builder prune -f --max-used-space 2gb >/dev/null 2>&1 || docker builder prune -af >/dev/null 2>&1 || true
    docker image prune -f >/dev/null 2>&1 || true
  fi
  if [ -x /usr/local/bin/pnpm ] && id ubuntu >/dev/null 2>&1; then
    runuser -u ubuntu -- /usr/local/bin/pnpm store prune >/dev/null 2>&1 || true
  fi
fi

despues=$(uso)
if [ "$despues" -ge "$umbral" ]; then
  echo "ALERTA: el disco sigue al ${despues} % después de limpiar. Revisar con: sudo du -xh / --max-depth=2 | sort -h | tail -20" >&2
  exit 1
fi
echo "Disco bien: ${despues} % usado (antes ${antes} %)."
