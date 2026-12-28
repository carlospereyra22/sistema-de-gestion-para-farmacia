#!/usr/bin/env bash
# Cuánto puede pesar un pedido en nginx (SISTEMA-216): lo corre cada publicación.
#
#   sudo bash deploy/docker/tope-de-archivos.sh <produccion|preprod>
#
# La API recibe fotos y archivos de hasta 10 MB, pero nginx cortaba en 1 MB: en
# la PC andaba y en el servidor no se podía mandar una foto de celular. Toca sólo
# la dirección de ese ambiente, valida antes de recargar y, si algo no cierra,
# deja todo como estaba. Repetirlo no cambia nada.
set -euo pipefail
tope='client_max_body_size 11m;'
nginx_dir=${GESTION_NGINX_DIR:-/etc/nginx}
case "${1:?ambiente requerido: produccion o preprod}" in
  produccion) archivo=$nginx_dir/sites-available/gestion-api; bloque='location /api/v1/ {' ;;
  preprod) archivo=$nginx_dir/snippets/gestion-preprod-api.conf; bloque='location ^~ /preprod/api/v1/ {' ;;
  *) echo 'Ambiente desconocido: usar produccion o preprod.' >&2; exit 1 ;;
esac
grep -qF "$bloque" "$archivo" || { echo "No está «$bloque» en $archivo: revisar a mano." >&2; exit 1; }

nuevo=$(mktemp)
copia=$(mktemp)
trap 'rm -f "$nuevo" "$copia"' EXIT
# Saca el tope que hubiera en ese bloque y pone el nuevo.
awk -v bloque="$bloque" -v tope="$tope" '
  adentro && /^[[:space:]]*client_max_body_size / { next }
  { print }
  index($0, bloque) { sub(/[^[:space:]].*/, ""); print $0 "    " tope; adentro = 1 }
  adentro && /^[[:space:]]*}/ { adentro = 0 }
' "$archivo" > "$nuevo"
if cmp -s "$archivo" "$nuevo"; then
  echo 'Archivos de hasta 10 MB: ya estaba.'
  exit 0
fi
cp -p "$archivo" "$copia"
cat "$nuevo" > "$archivo"
if nginx -t 2>/dev/null && systemctl reload nginx; then
  echo 'Archivos de hasta 10 MB: habilitados en nginx.'
else
  cat "$copia" > "$archivo"
  echo 'nginx no aceptó el cambio; quedó como estaba.' >&2
  exit 1
fi
