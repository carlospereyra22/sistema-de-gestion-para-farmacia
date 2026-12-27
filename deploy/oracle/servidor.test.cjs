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

test("la limpieza diaria corre siempre, no sólo con el disco lleno", () => {
  const disco = leer("disco/vigilar-disco.sh");
  const siempre = disco.slice(0, disco.indexOf("antes=$(uso)"));
  for (const paso of [
    "journalctl --vacuum-size=300M",
    "apt-get clean",
    "docker builder prune -f --max-used-space 5gb",
    "store prune",
    "limpiar_versiones; fi",
  ])
    assert.ok(siempre.includes(paso), paso);
  // Con --ver no se llega a borrar nada de eso.
  assert.ok(
    disco.indexOf('[ "$ver" = no ] || exit 0') <
      disco.indexOf("journalctl --vacuum-size=300M"),
  );
  assert.match(disco, /opcion=\(--ver\)/);
});

test("no toca las versiones de un proyecto si no sabe cuál está en uso", () => {
  const disco = leer("disco/vigilar-disco.sh");
  const control = disco.indexOf('if [ -z "$activa" ]');
  assert.ok(control > 0 && control < disco.indexOf('node "$limpiador"'));
  assert.match(disco.slice(control, control + 200), /continue/);
});

test("avisa si el disco crece mucho en una semana", () => {
  const disco = leer("disco/vigilar-disco.sh");
  assert.match(disco, /^crecimiento_maximo=15360$/m);
  assert.match(disco, /-ge "\$crecimiento_maximo"/);
});

test("la revisión diaria mira la memoria y sólo avisa (SISTEMA-210)", () => {
  const disco = leer("disco/vigilar-disco.sh");
  assert.match(disco, /MemAvailable/);
  assert.match(disco, /^crecimiento_memoria=2048$/m);
  assert.match(disco, /-ge "\$crecimiento_memoria"/);
  assert.match(disco, /docker stats --no-stream/);
  assert.match(disco, /^exit "\$falla"$/m);
  // Nunca reinicia ni corta nada de lo que atiende a la gente.
  const codigo = disco.replace(/^\s*#.*$/gm, "");
  assert.doesNotMatch(
    codigo,
    /docker (restart|stop|kill|rm)|systemctl (restart|stop|kill)|volume prune|system prune/,
  );
});

test("borra las bases de prueba sueltas con el mismo script que la PC", () => {
  const disco = leer("disco/vigilar-disco.sh");
  assert.match(leer("disco/instalar.sh"), /docker\/limpiar-pruebas\.sh/);
  // También se simula con --ver, así que va antes de salir.
  assert.ok(
    disco.indexOf('bash "$limpiador_pruebas" "${opcion[@]}"') <
      disco.indexOf('[ "$ver" = no ] || exit 0'),
  );
});
