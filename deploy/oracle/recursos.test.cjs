// Prioridades y topes de los servicios del servidor (SISTEMA-151).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const leer = (archivo) =>
  fs.readFileSync(path.join(__dirname, archivo), "utf8").replace(/\r\n/g, "\n");

/** Las claves de la sección [Service] de un drop-in de systemd. */
function claves(archivo) {
  const valores = {};
  for (const linea of leer(archivo).split("\n")) {
    const encontrada = /^([A-Za-z]+)=(.*)$/.exec(linea.trim());
    if (encontrada) valores[encontrada[1]] = encontrada[2];
  }
  return valores;
}

const megas = (valor) => {
  const [, numero, unidad] = /^(\d+)([MG])$/.exec(valor);
  return Number(numero) * (unidad === "G" ? 1024 : 1);
};

test("producción tiene más peso de procesador y de disco que test y el respaldo", () => {
  const produccion = claves("recursos/gestion-api.conf");
  const prueba = claves("recursos/gestion-preprod-api.conf");
  const respaldo = claves("recursos/gestion-backup.conf");
  assert.ok(Number(produccion.CPUWeight) > Number(prueba.CPUWeight));
  assert.ok(Number(produccion.CPUWeight) > Number(respaldo.CPUWeight));
  assert.ok(Number(produccion.IOWeight) > Number(prueba.IOWeight));
  // Si falta memoria, Linux corta antes test que producción.
  assert.ok(Number(produccion.OOMScoreAdjust) < Number(prueba.OOMScoreAdjust));
  // A producción nunca se la corta por memoria.
  assert.equal(produccion.MemoryMax, undefined);
});

test("test limpia su memoria antes de llegar al tope del sistema", () => {
  const prueba = claves("recursos/gestion-preprod-api.conf");
  const heap = Number(/--max-old-space-size=(\d+)/.exec(prueba.Environment)[1]);
  assert.ok(heap < megas(prueba.MemoryHigh) + 1);
  assert.ok(megas(prueba.MemoryHigh) < megas(prueba.MemoryMax));
});

test("cada publicación pone sus topes antes de arrancar la API, y test sólo los suyos", () => {
  for (const [script, servicio, unidades] of [
    ["update-release.sh", "gestion-api", ""],
    [
      "update-preproduction-release.sh",
      "gestion-preprod-api",
      " gestion-preprod-api",
    ],
  ]) {
    const texto = leer(script);
    const instala = texto.indexOf(
      `recursos/instalar.sh" | bash -s -- "$release"${unidades} \\`,
    );
    assert.ok(instala > 0, `${script} instala los recursos`);
    assert.ok(
      instala < texto.indexOf(`systemctl start ${servicio}`),
      `${script} los instala antes de arrancar`,
    );
  }
});

test("la compilación al publicar corre con prioridad baja", () => {
  for (const script of [
    "update-release.sh",
    "update-preproduction-release.sh",
  ]) {
    const texto = leer(script);
    assert.match(texto, /compilar\(\) \{ nice -n 15 ionice/);
    const sinPrioridad = texto
      .split("\n")
      .filter((linea) =>
        /^runuser .*pnpm .*(install|build|prisma:generate)/.test(linea),
      );
    assert.deepEqual(
      sinPrioridad,
      [],
      `${script} compila todo con prioridad baja`,
    );
  }
});
