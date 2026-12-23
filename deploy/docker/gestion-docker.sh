#!/usr/bin/env bash
# Maneja los contenedores de un ambiente en el servidor (SISTEMA-188). Cada
# publicación en Docker la instala como /usr/local/sbin/gestion-docker.
#
#   sudo gestion-docker <produccion|preprod> <comando de docker compose...>
#   sudo gestion-docker preprod ps
#   sudo gestion-docker produccion logs --since 1h worker
#   sudo gestion-docker produccion reiniciar     # de a una copia, con salud
#
# Usar siempre esto y no `docker compose` a mano: suma los archivos que le tocan
# a cada ambiente. Sin compose.custodio-fiscal.yaml, por ejemplo, la API arranca
# pero no puede abrir los certificados de ARCA.
#
# La versión activa es la que dice /etc/<ambiente>/modo-docker. Si ese archivo no
# existe, el ambiente todavía corre con systemd. actualizar.sh usa
# GESTION_VERSION para trabajar con una versión que todavía no está activa.
set +x
set -euo pipefail
test "$EUID" -eq 0 || { echo 'Hace falta sudo.' >&2; exit 1; }

ambiente=${1:?ambiente requerido: produccion o preprod}
shift
case "$ambiente" in
  produccion) releases=/home/ubuntu/gestion-releases; config=/etc/gestion-api ;;
  preprod) releases=/home/ubuntu/gestion-preprod-releases; config=/etc/gestion-preprod ;;
  *) echo 'Ambiente desconocido: usar produccion o preprod.' >&2; exit 1 ;;
esac

version=${GESTION_VERSION:-}
if [ -z "$version" ]; then
  test -f "$config/modo-docker" || { echo "$ambiente todavía corre con systemd, no con Docker." >&2; exit 3; }
  version=$(cat "$config/modo-docker")
fi
[[ "$version" =~ ^[0-9]{8}-[0-9]{6}-[a-f0-9]{8}$ ]] || { echo 'Identificador de versión inválido.' >&2; exit 1; }
docker_dir="$releases/$version/deploy/docker"
test -f "$docker_dir/compose.prod.yaml"
test -r "$config/docker.env"

archivos=(-f "$docker_dir/compose.prod.yaml" -f "$docker_dir/compose.custodio-fiscal.yaml")
# Emisión fiscal real: sólo producción y sólo si el responsable la habilitó.
if [ "$ambiente" = produccion ] && [ -f "$config/usar-fiscal-produccion" ]; then
  archivos+=(-f "$docker_dir/compose.fiscal-produccion.yaml")
fi

# Lo que depende del servidor no se escribe a mano: el dueño de la clave fiscal
# es el grupo de `ubuntu`, que no siempre es 1000 (en Oracle es 1001).
GESTION_IMAGEN="gestion-api:$version"
GESTION_UID=$(id -u ubuntu)
GESTION_GID=$(id -g ubuntu)
export GESTION_IMAGEN GESTION_UID GESTION_GID
compose() { docker compose --env-file "$config/docker.env" "${archivos[@]}" "$@"; }

sana() { # sana <copia>: espera a que responda en su puerto, hasta un minuto
  local puerto
  puerto=$(sed -n "s/^GESTION_PUERTO_${1#api-}=//p" "$config/docker.env")
  test -n "$puerto"
  for _ in {1..30}; do
    if curl -fsS --max-time 5 "http://127.0.0.1:$puerto/api/v1/health" 2>/dev/null | grep -Fq '"database":"ok"'; then return 0; fi
    sleep 2
  done
  echo "$1 no respondió sana en el puerto $puerto." >&2
  return 1
}

case "${1:-}" in
  reiniciar)
    # De a una: mientras una copia arranca, nginx atiende con la otra. Si la
    # primera no levanta, la segunda no se toca y sigue atendiendo.
    for copia in api-1 api-2; do
      compose up -d --no-deps --force-recreate "$copia"
      sana "$copia"
    done
    compose up -d --no-deps --force-recreate worker
    ;;
  sanas)
    sana api-1
    sana api-2
    test "$(compose ps --status running --services | grep -cE '^(api-1|api-2|worker)$')" = 3
    ;;
  '') echo 'Falta el comando. Ejemplos: ps, logs worker, reiniciar.' >&2; exit 1 ;;
  *) compose "$@" ;;
esac
