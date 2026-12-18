// Puesta a punto del servidor y novedades del catálogo (SISTEMA-164).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const leer = (archivo) =>
  fs.readFileSync(path.join(__dirname, archivo), "utf8").replace(/\r\n/g, "\n");
const afinar = leer("servidor/afinar.sh");

test("sin --aplicar sólo revisa", () => {
  assert.match(afinar, /^aplicar=no$/m);
  assert.match(afinar, /^base=no$/m);
  // Cada bloque que cambia algo está detrás de --aplicar.
  for (const cambio of [
    "fallocate -l 4G",
    "systemctl reload ssh",
    "systemctl restart systemd-journald",
    "sed -i -E",
    "systemctl disable --now rpcbind",
    "ALTER SYSTEM SET",
  ]) {
    const donde = afinar.indexOf(cambio);
    assert.ok(donde > 0, cambio);
    const bloque = afinar.slice(afinar.lastIndexOf('\necho "', donde), donde);
    assert.match(bloque, /elif \[ "\$aplicar" = si \]/, cambio);
  }
});

test("la base se reinicia sólo si se pide aparte", () => {
  const antes = afinar.slice(
    0,
    afinar.indexOf("systemctl restart postgresql@18-main"),
  );
  assert.match(antes, /\[ "\$aplicar" = si \] && \[ "\$base" = si \]/);
});

test("valida ssh y nginx antes de recargarlos", () => {
  assert.ok(
    afinar.indexOf("if sshd -t") < afinar.indexOf("systemctl reload ssh"),
  );
  assert.ok(
    afinar.indexOf("if nginx -t") < afinar.indexOf("systemctl reload nginx"),
  );
});

test("las consultas lentas se registran sin datos de clientes", () => {
  assert.match(afinar, /"log_parameter_max_length=0"/);
  assert.match(afinar, /"log_parameter_max_length_on_error=0"/);
});

test("nunca reinicia el servidor ni toca el firewall", () => {
  assert.doesNotMatch(afinar, /^\s*(reboot|shutdown|iptables|ufw)\b/m);
});

test("el catálogo busca novedades todos los días, después del respaldo", () => {
  const timer = leer("catalogo-mensual/gestion-catalogo-mensual.timer");
  assert.match(timer, /^OnCalendar=\*-\*-\* 07:00:00 UTC$/m);
  const servicio = leer("catalogo-mensual/gestion-catalogo-mensual.service");
  assert.match(servicio, /^MemoryMax=4G$/m);
  assert.match(servicio, /^CPUWeight=20$/m);
});

test("el catálogo conserva sólo dos respaldos", () => {
  const corrida = leer("catalogo-mensual/gestion-catalogo-mensual.sh");
  assert.match(corrida, /sort -r \| tail -n \+3/);
  assert.match(corrida, /trap limpiar EXIT/);
});

test("las copias viejas del catálogo se borran sólo si el vigente está sano", () => {
  const disco = leer("disco/vigilar-disco.sh");
  const control = disco.slice(
    disco.indexOf("respaldo_vigente() {"),
    disco.indexOf("limpiar_copias_del_catalogo() {"),
  );
  for (const condicion of [
    '"$estado" = activating',
    "estado.json",
    '-ge "$codigos_minimos"',
    '[ -n "$respaldo" ]',
  ])
    assert.ok(control.includes(condicion), condicion);
  // Todo borrado de copias respeta --ver y va después del control.
  for (const borrado of ['rm -f -- "$copia"', "DROP DATABASE"]) {
    const linea = disco.split("\n").find((l) => l.includes(borrado));
    assert.match(linea, /\[ "\$ver" = si \] \|\|/);
    assert.ok(
      disco.indexOf(borrado) > disco.indexOf("respaldo=$(respaldo_vigente)"),
    );
  }
  // Sólo la base anterior del catálogo, con nombre y fecha exactos.
  assert.ok(disco.includes("^catalogo_juncos_external_prev_([0-9]{8})$"));
  assert.equal(disco.match(/DROP DATABASE/g).length, 1);
});
