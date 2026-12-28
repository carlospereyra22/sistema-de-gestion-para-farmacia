#!/usr/bin/env bash
# Publica una versión de la API en contenedores (SISTEMA-106, SISTEMA-188).
#
#   sudo bash deploy/docker/actualizar.sh <produccion|preprod> <id de versión> [--pase]
#
# Lo llaman solos los publicadores (deploy/oracle/publicar-version.sh) cuando el
# ambiente ya corre en Docker. `--pase` es la primera vez: cambia el ambiente de
# systemd a Docker. Compila con systemd todavía atendiendo, corta sólo para el
# cambio y, si los contenedores no quedan sanos, vuelve solo a systemd.
#
# Sin migraciones pendientes reinicia de a una copia, sin corte. Si las hay,
# detiene todo, migra y arranca. No hace seed ni reset. Requiere autorización
# del responsable (AGENTS.md).
set +x
set -euo pipefail
umask 027
test "$EUID" -eq 0

ambiente=${1:?ambiente requerido: produccion o preprod}
release_id=${2:?id de version requerido}
pase=no
case "${3:-}" in
  '') ;;
  --pase) pase=si ;;
  *) echo "Opción desconocida: $3"; exit 1 ;;
esac
[[ "$release_id" =~ ^[0-9]{8}-[0-9]{6}-[a-f0-9]{8}$ ]]

case "$ambiente" in
  produccion)
    releases=/home/ubuntu/gestion-releases
    config=/etc/gestion-api
    verificador=deploy/oracle/check-migrations.cjs
    servicio=gestion-api
    respaldos=/var/backups/gestion/releases
    ;;
  preprod)
    releases=/home/ubuntu/gestion-preprod-releases
    config=/etc/gestion-preprod
    verificador=deploy/oracle/check-preprod-migrations.cjs
    servicio=gestion-preprod-api
    respaldos=/var/backups/gestion-preprod/releases
    ;;
  *) echo 'Ambiente desconocido: usar produccion o preprod.'; exit 1 ;;
esac

release="$releases/$release_id"
test "$(readlink -f "$release")" = "$release"
test -f "$release/apps/api/Dockerfile"
test -f "$release/.dockerignore"
test -r "$config/environment"
command -v docker >/dev/null || { echo 'Falta instalar Docker (docs/INSTALACION.md).'; exit 1; }
# Las prioridades de cada ambiente son slices de systemd.
test "$(docker info -f '{{.CgroupDriver}}')" = systemd || { echo 'Docker tiene que usar el controlador de cgroups de systemd.'; exit 1; }

exec 9>"/run/lock/gestion-docker-$ambiente.lock"
flock -n 9 || { echo 'Ya hay otro despliegue en curso.'; exit 1; }

# systemd y los contenedores usan los mismos puertos: nunca los dos a la vez.
if [ "$pase" = si ]; then
  test ! -f "$config/modo-docker" || { echo "$ambiente ya corre en Docker: publicar sin --pase."; exit 1; }
  systemctl is-active --quiet "$servicio" || { echo "$servicio no está activo: el pase parte de un ambiente sano."; exit 1; }
  if [ "$ambiente" = produccion ] &&
    systemctl show "$servicio" -p Environment --value | grep -q 'FISCAL_PRODUCTION_ISSUANCE=enabled' &&
    [ ! -f "$config/usar-fiscal-produccion" ]; then
    echo "Producción emite facturas reales con systemd, y en Docker quedaría sin emitir."
    echo "Si tiene que seguir emitiendo: sudo touch $config/usar-fiscal-produccion"
    exit 1
  fi
else
  test -f "$config/modo-docker" || { echo "$ambiente corre con systemd: la primera vez va con --pase (docs/DOCKER.md)."; exit 1; }
  ! systemctl is-active --quiet "$servicio" || { echo "$servicio está activo y usa los mismos puertos. Revisar docs/DOCKER.md."; exit 1; }
fi

# systemd toma los valores literales; compose interpreta `$` y corta en ` #`.
# Una clave así cambiaría sin aviso: mejor frenar acá.
if grep -qE '^[A-Za-z0-9_]+=.*([$\]| #)' "$config/environment"; then
  echo "Hay valores con \$, barra invertida o ' #' en $config/environment (no se muestran)."
  echo 'Docker los leería distinto que systemd. Cambiar esos valores antes de publicar.'
  exit 1
fi

fase=preparacion
corte=no
terminado=no
al_salir() {
  local codigo=$?
  [ "$terminado" = no ] || return 0
  [ "$codigo" -ne 0 ] || codigo=1
  echo "ERROR en fase: $fase. La base no se revierte sola; ver docs/DOCKER.md, \"Volver atrás\"."
  if [ "$pase" = si ] && [ "$corte" = si ]; then
    echo "Volviendo a systemd ($servicio)..."
    gestion logs --no-color --tail 15 api-1 api-2 worker || true
    gestion down || true
    if systemctl start "$servicio"; then echo "$servicio atiende de nuevo."; else echo "ATENCIÓN: $servicio no arrancó."; fi
  elif [ "$corte" = si ]; then
    echo 'ATENCIÓN: la API quedó detenida. Revisar ahora.'
  else
    echo 'El ambiente sigue atendiendo con la versión anterior.'
  fi
  exit "$codigo"
}
trap al_salir EXIT

if [ ! -f "$config/docker.env" ]; then
  install -m 600 "$release/deploy/docker/entorno.$ambiente.env" "$config/docker.env"
  echo "Creado $config/docker.env con los valores de $ambiente."
fi
if [ "$ambiente" = produccion ]; then
  # Prepara la clave maestra sin reemplazar una existente, igual que systemd.
  bash "$release/deploy/oracle/prepare-fiscal-vault.sh"
fi
clave=$(sed -n 's/^GESTION_CLAVE_FISCAL=//p' "$config/docker.env")
test -s "$clave" || { echo "Falta la clave maestra de las credenciales: $clave"; exit 1; }

gestion() { GESTION_VERSION="$release_id" bash "$release/deploy/docker/gestion-docker.sh" "$ambiente" "$@"; }
gestion config --quiet

# Prioridades antes de compilar: producción no espera a nadie (SISTEMA-151).
bash "$release/deploy/oracle/recursos/instalar.sh" "$release" \
  "system-gestion$ambiente.slice" system-gestioncompilacion.slice

echo 'Construyendo la imagen (el ambiente sigue atendiendo)...'
# Al compilar, Docker toma la ruta del grupo tal cual (no el nombre del slice) y
# el slice tiene que estar activo para que valga su prioridad.
systemctl start system-gestioncompilacion.slice
docker build --cgroup-parent /system.slice/system-gestioncompilacion.slice \
  -f "$release/apps/api/Dockerfile" -t "gestion-api:$release_id" "$release"

echo 'Comprobando las migraciones...'
gestion run --rm --no-deps -T -w /app consola node "$verificador"
# `migrate status` también falla si no llega a la base: sólo cuenta como
# pendiente si lo dice. Cualquier otra cosa frena antes de cortar el servicio.
if estado=$(gestion run --rm --no-deps -T migrate node node_modules/prisma/build/index.js migrate status 2>&1); then
  pendientes=no
elif grep -q 'have not yet been applied' <<<"$estado"; then
  pendientes=si
else
  echo 'No se pudo leer el estado de las migraciones.'
  exit 1
fi
if [ "$pase" = si ] && [ "$pendientes" = si ]; then
  echo 'El pase va con la misma versión que ya está activa, sin migraciones pendientes:'
  echo 'así se puede volver a systemd sin tocar la base. Publicarla primero con systemd.'
  exit 1
fi

fase=respaldo
install -d -m 700 "$respaldos"
respaldo="$respaldos/$release_id.dump"
if [ "$pase" = si ] && [ -s "$respaldo" ]; then
  # Esta versión ya se publicó con systemd: se conserva el respaldo de antes.
  echo 'Se conserva el respaldo previo de esta versión.'
elif [ "$ambiente" = produccion ]; then
  echo 'Respaldando produccion y verificando restauracion aislada...'
  inicio=$(date +%s)
  systemctl start gestion-backup.service
  test "$(systemctl show gestion-backup.service -p Result --value)" = success
  test -s /var/backups/gestion/latest.dump
  test "$(stat -Lc %Y /var/backups/gestion/latest.dump)" -ge "$inicio"
  test ! -e "$respaldo"
  cp --reflink=auto /var/backups/gestion/latest.dump "$respaldo"
  chmod 600 "$respaldo"
else
  test ! -e "$respaldo"
  url=$(sed -n 's/^DATABASE_URL=//p' "$config/environment" | tr -d "\"'" | sed 's/?schema=public$//')
  /usr/bin/pg_dump --format=custom --file="$respaldo" --no-owner --no-privileges "$url"
  chmod 600 "$respaldo"
  /usr/bin/pg_restore --list "$respaldo" >/dev/null
fi

# Versión anterior, para la vuelta atrás; limpiar-versiones.cjs no la borra.
if [ "$pase" = si ]; then
  anterior=''
  systemctl show "$servicio" -p WorkingDirectory --value > "$release/previous-working-directory.txt"
else
  anterior=$(cat "$config/modo-docker")
  printf '%s\n' "$releases/$anterior/apps/api" > "$release/previous-working-directory.txt"
fi

fase=activacion
if [ "$pase" = si ]; then
  echo "Cambiando $servicio por los contenedores..."
  corte=si
  systemctl stop "$servicio"
  gestion up -d --no-deps --force-recreate api-1 api-2 worker
elif [ "$pendientes" = si ]; then
  echo 'Hay migraciones pendientes: pausa breve de la API.'
  corte=si
  gestion stop api-1 api-2 worker
  fase=migracion
  gestion run --rm --no-deps -T migrate
  fase=activacion
  gestion up -d --no-deps --force-recreate api-1 api-2 worker
else
  echo 'Sin migraciones pendientes: reinicio de a una copia, sin corte.'
  gestion reiniciar
fi

fase=salud
gestion sanas

# Desde acá la versión nueva es la activa.
printf '%s\n' "$release_id" > "$config/modo-docker.nuevo"
chmod 644 "$config/modo-docker.nuevo"
mv -T "$config/modo-docker.nuevo" "$config/modo-docker"
install -m 750 "$release/deploy/docker/gestion-docker.sh" /usr/local/sbin/gestion-docker
[ "$pase" = no ] || systemctl disable "$servicio" >/dev/null 2>&1 || echo "AVISO: no se pudo deshabilitar $servicio."
[ "$ambiente" = produccion ] || ln -sfn "$release" "$releases/current"
printf '%s\n' "$release_id" > "$release/DEPLOYED_OK"
terminado=si

# nginx tiene que dejar pasar lo mismo que acepta la API (SISTEMA-216).
sed 's/\r$//' "$release/deploy/docker/tope-de-archivos.sh" | bash -s -- "$ambiente" \
  || echo 'AVISO: no se pudo ajustar en nginx el tamaño de los archivos; revisar docs/DOCKER.md.'

# Limpieza automática (SISTEMA-149): cada publicación construye una imagen nueva
# (~1,2 GB) y deja caché de compilación. Se conservan la imagen activa, la
# anterior, la del otro ambiente y las 3 más nuevas; el caché, en 5 GB. Si algo
# falla, avisa pero no deshace la publicación, que ya quedó bien.
limpiar_docker() {
  local etiqueta en_uso
  en_uso=" $release_id $anterior $(cat /etc/gestion-api/modo-docker /etc/gestion-preprod/modo-docker 2>/dev/null | tr '\n' ' ') "
  docker image ls gestion-api --format '{{.Tag}}' | { grep -E '^[0-9]{8}-[0-9]{6}-[a-f0-9]{8}$' || true; } | sort -r | tail -n +4 |
    while read -r etiqueta; do
      [[ "$en_uso" != *" $etiqueta "* ]] || continue
      docker image rm "gestion-api:$etiqueta" >/dev/null && echo "Imagen vieja eliminada: gestion-api:$etiqueta"
    done
  docker image prune -f >/dev/null || return 1
  docker builder prune -f --max-used-space 5gb >/dev/null 2>&1 || docker builder prune -f --keep-storage 5gb >/dev/null || return 1
  # La carpeta del servicio systemd se protege: es la vuelta atrás tras el pase.
  node "$release/deploy/oracle/limpiar-versiones.cjs" "$releases" "$respaldos" "$release_id" \
    "$(systemctl show "$servicio" -p WorkingDirectory --value 2>/dev/null || true)"
}
limpiar_docker || echo 'AVISO: no se pudo terminar la limpieza de imágenes y versiones viejas; revisar el disco (df -h).'
# Revisión diaria del disco: se instala o actualiza en cada publicación (SISTEMA-150).
sed 's/\r$//' "$release/deploy/oracle/disco/instalar.sh" | bash -s -- "$release" \
  || echo 'AVISO: no se pudo instalar la revisión diaria del disco.'
echo "BACKEND_DOCKER_OK: $ambiente $release_id"
