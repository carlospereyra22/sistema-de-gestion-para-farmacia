#!/usr/bin/env bash
# Borra las bases de prueba que quedaron sueltas en Docker (SISTEMA-210).
#
# Un contenedor de prueba borrado sin `-v` deja su base en un volumen sin nombre
# que nadie vuelve a usar: en la PC se juntaron 123 (44 GB). Lo corren solos
# scripts/docker-local.ps1 al iniciar y la revisión diaria del servidor.
#
# Borra un volumen sólo si se cumple todo:
#   - no tiene nombre (los de verdad lo tienen: gestion-local_datos...);
#   - ningún contenedor lo usa, ni siquiera uno apagado;
#   - adentro hay un PostgreSQL y su única base es gestion_dev, la que exigen los
#     tests. Con cualquier otra base, de este u otro proyecto, no se toca y se avisa.
#
#   sudo bash deploy/docker/limpiar-pruebas.sh --ver    dice qué borraría
#   sudo bash deploy/docker/limpiar-pruebas.sh          borra
set -uo pipefail
ver=no
[ "${1:-}" = "--ver" ] && ver=si

# Nombres de las bases de un volumen, según el índice del propio PostgreSQL.
bases_de() {
  local indice
  # Hasta PostgreSQL 17 los datos están en la raíz; desde el 18, en 18/docker.
  indice=$(find "$1" -maxdepth 4 -path '*/global/1262' -type f 2>/dev/null)
  [ "$(printf '%s' "$indice" | grep -c .)" -eq 1 ] || return 1
  # Una base ya borrada puede seguir figurando: en la duda, no se borra.
  LC_ALL=C grep -aoE '[A-Za-z][A-Za-z0-9_-]{3,}' "$indice" | sort -u |
    grep -vxE 'postgres|template[01]|utf8.?|UTF-8.?|C.UTF-8.?|en_US.*' | tr '\n' ' '
}

borradas=0
ajenas=0
while IFS= read -r volumen; do
  [[ "$volumen" =~ ^[0-9a-f]{64}$ ]] || continue
  carpeta=$(docker volume inspect -f '{{.Mountpoint}}' "$volumen" 2>/dev/null) || continue
  if [ "$(bases_de "$carpeta")" != "gestion_dev " ]; then
    ajenas=$((ajenas + 1))
    continue
  fi
  # Sin --force: si justo lo tomó un contenedor, Docker se niega.
  if [ "$ver" = no ]; then docker volume rm "$volumen" >/dev/null 2>&1 || continue; fi
  borradas=$((borradas + 1))
done < <(docker volume ls -q -f dangling=true)

verbo=borradas
[ "$ver" = no ] || verbo="para borrar"
[ "$borradas" -eq 0 ] || echo "Bases de prueba sueltas $verbo: $borradas."
[ "$ajenas" -eq 0 ] ||
  echo "Volúmenes sin uso que no son de nuestras pruebas: $ajenas (no se tocan; ver con: docker volume ls -f dangling=true)."
