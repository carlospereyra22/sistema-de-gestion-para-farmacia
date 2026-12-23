// Ensayo de migraciones sobre una copia del respaldo de producción (SISTEMA-186).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ensayo = fs
  .readFileSync(path.join(__dirname, "ensayar-migraciones.sh"), "utf8")
  .replace(/\r\n/g, "\n");

test("trabaja sobre una base y un rol temporales que siempre se borran", () => {
  assert.match(ensayo, /^base="gestion_ensayo_\$sufijo"$/m);
  assert.match(ensayo, /^rol="gestion_ensayo_\$sufijo"$/m);
  assert.match(ensayo, /^trap limpiar EXIT$/m);
  assert.match(ensayo, /DROP DATABASE IF EXISTS \$base WITH \(FORCE\)/);
  assert.match(ensayo, /DROP ROLE IF EXISTS \$rol/);
  // Nunca se conecta ni migra las bases reales.
  assert.doesNotMatch(ensayo, /-d\s+gestion_(prod|preprod)\b/);
  assert.doesNotMatch(ensayo, /\/gestion_(prod|preprod)\b/);
  assert.doesNotMatch(ensayo, /systemctl (stop|restart)/);
});

test("restaura el último respaldo de producción sin dueños ni permisos", () => {
  assert.match(ensayo, /readlink -f \/var\/backups\/gestion\/latest\.dump/);
  assert.match(
    ensayo,
    /pg_restore --no-owner --no-privileges --role="\$rol" --exit-on-error/,
  );
});

test("migra como dueño sin superusuario, igual que el publicador", () => {
  assert.match(ensayo, /CREATE DATABASE \$base OWNER \$rol/);
  assert.doesNotMatch(ensayo, /SUPERUSER/);
  assert.match(ensayo, /prisma migrate deploy/);
  assert.match(ensayo, /--whitelist-environment=DATABASE_URL/);
});

test("la clave no aparece en la línea de comandos ni se imprime", () => {
  // Va por la entrada de psql, no con -c.
  assert.match(
    ensayo,
    /printf "CREATE ROLE %s LOGIN PASSWORD '%s'".*\| como_postgres/,
  );
  assert.doesNotMatch(ensayo, /-c "CREATE ROLE/);
  assert.doesNotMatch(ensayo, /echo[^\n]*\$clave/);
  assert.doesNotMatch(ensayo, /echo[^\n]*DATABASE_URL/);
  assert.match(ensayo, /^unset DATABASE_URL$/m);
});

test("falla si cambian datos comerciales o faltan migraciones", () => {
  assert.match(ensayo, /ENSAYO CON DIFERENCIAS/);
  assert.match(ensayo, /ENSAYO INCOMPLETO/);
  assert.match(ensayo, /ENSAYO OK/);
});
