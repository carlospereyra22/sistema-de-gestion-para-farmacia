#!/usr/bin/env bash
# Publica una versión ya subida según cómo corre el ambiente (SISTEMA-188):
# Docker si existe /etc/<ambiente>/modo-docker, systemd si no. La llaman
# `Publicar Produccion.cmd` y `Publicar Preproduccion.cmd`; así el pase a Docker
# no obliga a cambiar los publicadores.
#   sudo bash publicar-version.sh <produccion|preprod> <id de versión>
set +x
set -euo pipefail
test "$EUID" -eq 0
ambiente=${1:?ambiente requerido: produccion o preprod}
release_id=${2:?id de version requerido}
[[ "$release_id" =~ ^[0-9]{8}-[0-9]{6}-[a-f0-9]{8}$ ]]
case "$ambiente" in
  produccion) config=/etc/gestion-api; release="/home/ubuntu/gestion-releases/$release_id"; systemd=update-release.sh ;;
  preprod) config=/etc/gestion-preprod; release="/home/ubuntu/gestion-preprod-releases/$release_id"; systemd=update-preproduction-release.sh ;;
  *) echo 'Ambiente desconocido: usar produccion o preprod.'; exit 1 ;;
esac
if [ -f "$config/modo-docker" ]; then
  echo "$ambiente corre en Docker."
  exec bash "$release/deploy/docker/actualizar.sh" "$ambiente" "$release_id"
fi
echo "$ambiente corre con systemd."
exec bash "$release/deploy/oracle/$systemd" "$release_id"
