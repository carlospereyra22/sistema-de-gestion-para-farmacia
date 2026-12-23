#!/usr/bin/env bash
# Ensayo de migraciones (SISTEMA-186): aplica las migraciones de una release ya
# subida al VPS sobre una COPIA del ultimo respaldo de produccion, en una base y
# un rol temporales que se borran siempre al terminar. No toca gestion_prod ni
# gestion_preprod, no detiene servicios y no imprime claves.
#
# Reproduce las condiciones de produccion: el rol es dueno de la base y no es
# superusuario (asi corre `prisma migrate deploy` el publicador).
#
# Uso, desde Windows (requiere autorizacion: usa datos reales):
#   ssh ... "sed 's/\r$//' /home/ubuntu/gestion-preprod-releases/current/deploy/oracle/ensayar-migraciones.sh | sudo -n bash -s -- /home/ubuntu/gestion-preprod-releases/current"
set +x
set -euo pipefail
umask 077
test "$EUID" -eq 0

release=$(readlink -f "${1:?release requerida}")
[[ "$release" == /home/ubuntu/gestion-preprod-releases/* || "$release" == /home/ubuntu/gestion-releases/* ]]
test -d "$release/apps/api/prisma/migrations"
# En Docker (SISTEMA-188) la versión no se compila en su carpeta: va en la imagen.
imagen="gestion-api:$(basename "$release")"
if test ! -d "$release/node_modules"; then
  docker image inspect "$imagen" >/dev/null || { echo "Falta la imagen $imagen."; exit 1; }
fi
dump=$(readlink -f /var/backups/gestion/latest.dump)
test -s "$dump"

sufijo=$(date +%Y%m%d%H%M%S)
base="gestion_ensayo_$sufijo"
rol="gestion_ensayo_$sufijo"
clave=$(openssl rand -hex 24)
como_postgres() { runuser -u postgres -- psql -v ON_ERROR_STOP=1 -qAt "$@"; }

limpiar() {
  como_postgres -c "DROP DATABASE IF EXISTS $base WITH (FORCE)" || echo "AVISO: no se pudo borrar $base" >&2
  como_postgres -c "DROP ROLE IF EXISTS $rol" || echo "AVISO: no se pudo borrar $rol" >&2
}
trap limpiar EXIT

# La clave va por la entrada de psql, no en la linea de comandos.
printf "CREATE ROLE %s LOGIN PASSWORD '%s'" "$rol" "$clave" | como_postgres
como_postgres -c "CREATE DATABASE $base OWNER $rol"
echo "Restaurando $(basename "$dump") en una base temporal..."
# root abre el respaldo (carpeta 700) y se lo pasa a pg_restore por la entrada.
runuser -u postgres -- pg_restore --no-owner --no-privileges --role="$rol" --exit-on-error -d "$base" < "$dump"

conteos() {
  como_postgres -d "$base" -c "select 'migraciones=' || (select count(*) from _prisma_migrations where finished_at is not null and rolled_back_at is null)
    || ' organizaciones=' || (select count(*) from \"Organization\")
    || ' productos=' || (select count(*) from \"Product\")
    || ' clientes=' || (select count(*) from \"Customer\")
    || ' ventas=' || (select count(*) from \"Sale\")
    || ' movimientos=' || (select count(*) from \"InventoryMovement\")"
}
antes=$(conteos)
echo "Antes:   $antes"

puerto=$(como_postgres -c 'show port')
export DATABASE_URL="postgresql://$rol:$clave@127.0.0.1:$puerto/$base?schema=public"
inicio=$(date +%s)
cd "$release"
# Prioridad baja: produccion sigue atendiendo en el mismo servidor (2 procesadores).
if test -d "$release/node_modules"; then
  nice -n 15 ionice -c 2 -n 7 runuser -u ubuntu --whitelist-environment=DATABASE_URL -- \
    /usr/local/bin/pnpm --filter @gestion/api exec prisma migrate deploy
else
  docker run --rm --network host --cgroup-parent system-gestioncompilacion.slice \
    -e DATABASE_URL -e CHECKPOINT_DISABLE=1 "$imagen" node node_modules/prisma/build/index.js migrate deploy
fi
unset DATABASE_URL
despues=$(conteos)
echo "Despues: $despues"

# Las migraciones pueden sumar filas de configuracion, pero no tocar los datos
# comerciales: todo menos la cantidad de migraciones tiene que quedar igual.
if test "${antes#* }" != "${despues#* }"; then
  echo 'ENSAYO CON DIFERENCIAS: cambiaron datos comerciales. No publicar sin revisar.' >&2
  exit 1
fi
total=$(find "$release/apps/api/prisma/migrations" -mindepth 1 -maxdepth 1 -type d | wc -l)
aplicadas=${despues%% *}
aplicadas=${aplicadas#migraciones=}
if test "$aplicadas" != "$total"; then
  echo "ENSAYO INCOMPLETO: $aplicadas de $total migraciones." >&2
  exit 1
fi
echo "ENSAYO OK: $total migraciones en $(( $(date +%s) - inicio )) s sobre la copia del $(basename "$dump"). Datos comerciales iguales."
