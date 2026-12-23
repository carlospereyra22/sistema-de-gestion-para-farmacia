#!/usr/bin/env bash
# Carga la base de medicamentos (SISTEMA-26) en el release activo de un ambiente.
# Solo agrega lo que falta: repetirla no pisa precios ya actualizados.
# Uso en el VPS: sudo bash import-medicine-catalog.sh <preprod|prod> <archivo.jsonl>
# Fichas de PR Vademécum (SISTEMA-123) y guías corregidas:
#   sudo bash import-medicine-catalog.sh <preprod|prod> <monografias.json> monografias
set +x
set -euo pipefail
test "$EUID" -eq 0

case "${1:-}" in
  preprod) ambiente=preprod; service=gestion-preprod-api; environment=/etc/gestion-preprod/environment ;;
  prod) ambiente=produccion; service=gestion-api; environment=/etc/gestion-api/environment ;;
  *) echo 'Uso: import-medicine-catalog.sh <preprod|prod> <archivo.jsonl>'; exit 1 ;;
esac
file=$(readlink -f "${2:?Falta el archivo .jsonl}")
test -r "$file"
test -r "$environment"

if [ -f "${environment%/*}/modo-docker" ]; then
  # En Docker (SISTEMA-188) el comando corre dentro de la imagen activa, que ve
  # el archivo montado de sólo lectura.
  origen=$file
  file=/datos/importar
  run() {
    /usr/local/sbin/gestion-docker "$ambiente" run --rm --no-deps -T -v "$origen:$file:ro" \
      consola sh -c 'exec node "$(find /app/entrada/ -name medicine-catalog.cli.js | head -n 1)" "$@"' sh "$@"
  }
else
  api=$(systemctl show "$service" -p WorkingDirectory --value)
  test -f "$api/package.json"
  cli=$(find "$api/dist" -name medicine-catalog.cli.js -not -path '*/node_modules/*' | head -n 1)
  test -n "$cli" || { echo 'El release activo no tiene el comando: publicá primero.'; exit 1; }
  run() { run_systemd "$@"; }
fi

run_systemd() {
  systemd-run --quiet --wait --pipe --collect --uid=ubuntu \
    --property="WorkingDirectory=$api" \
    --property=EnvironmentFile="$environment" \
    --setenv=PRICE_REFRESH_SCHEDULER=off \
    --setenv=SUBSCRIPTION_SCHEDULER=off \
    --setenv=FISCAL_QUEUE_WORKER=off \
    /usr/local/bin/node "$cli" "$@"
}

if [ "${3:-}" = monografias ]; then
  run guias
  run monografias "$file"
  exit 0
fi

echo "Antes en $1:"
run estado
run importar "$file"
echo "Después en $1:"
run estado
