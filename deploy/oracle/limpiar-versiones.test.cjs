const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const {
  versionesABorrar,
  respaldosABorrar,
  idDeRuta,
  limpiar,
} = require("./limpiar-versiones.cjs");

const id = (n) => `202612${String(n).padStart(2, "0")}-120000-abcdef0${n % 10}`;

test("conserva las versiones más nuevas y borra las viejas", () => {
  const nombres = [1, 2, 3, 4, 5, 6, 7].map(id);
  assert.deepEqual(versionesABorrar(nombres, new Set(), 5), [id(2), id(1)]);
});

test("nunca borra una versión protegida aunque sea vieja", () => {
  const nombres = [1, 2, 3, 4, 5, 6, 7].map(id);
  assert.deepEqual(versionesABorrar(nombres, new Set([id(1)]), 5), [id(2)]);
});

test("ignora lo que no tiene nombre de versión", () => {
  assert.deepEqual(
    versionesABorrar(["current", "otra-cosa", id(1)], new Set(), 0),
    [id(1)],
  );
});

test("borra respaldos viejos salvo los de versiones protegidas", () => {
  const nombres = [1, 2, 3, 4, 5, 6, 7]
    .map((n) => `${id(n)}.dump`)
    .concat("latest.dump");
  assert.deepEqual(respaldosABorrar(nombres, new Set([id(2)]), 5), [
    `${id(1)}.dump`,
  ]);
});

test("saca el id de una ruta de trabajo", () => {
  const raiz = path.join(os.tmpdir(), "versiones");
  assert.equal(idDeRuta(raiz, path.join(raiz, id(3), "apps", "api")), id(3));
  assert.equal(idDeRuta(raiz, "/home/ubuntu/gestion-app/apps/api"), null);
  assert.equal(idDeRuta(raiz, null), null);
});

test("limpia una carpeta de prueba respetando la activa y la anterior", () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "limpiar-versiones-"));
  const versiones = path.join(raiz, "versiones");
  const respaldos = path.join(raiz, "respaldos");
  fs.mkdirSync(versiones);
  fs.mkdirSync(respaldos);
  try {
    for (let n = 1; n <= 8; n += 1) {
      fs.mkdirSync(path.join(versiones, id(n), "apps", "api"), {
        recursive: true,
      });
      fs.writeFileSync(path.join(respaldos, `${id(n)}.dump`), "x");
    }
    // La activa es la 8 y su anterior, la 1 (vuelta atrás a una versión vieja).
    fs.writeFileSync(
      path.join(versiones, id(8), "previous-working-directory.txt"),
      `${path.join(versiones, id(1), "apps", "api")}\n`,
    );
    fs.writeFileSync(path.join(respaldos, "latest.dump"), "x");

    limpiar(versiones, respaldos, id(8), 5);

    assert.deepEqual(
      fs.readdirSync(versiones).sort(),
      [1, 4, 5, 6, 7, 8].map(id),
    );
    assert.deepEqual(
      fs.readdirSync(respaldos).sort(),
      [...[1, 4, 5, 6, 7, 8].map((n) => `${id(n)}.dump`), "latest.dump"].sort(),
    );
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test("respeta las rutas protegidas extra (carpeta de systemd tras el pase)", () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "limpiar-versiones-"));
  const versiones = path.join(raiz, "versiones");
  fs.mkdirSync(versiones);
  try {
    for (let n = 1; n <= 7; n += 1) fs.mkdirSync(path.join(versiones, id(n)));
    limpiar(versiones, path.join(raiz, "no-existe"), id(7), 5, [
      path.join(versiones, id(1), "apps", "api"),
      "",
    ]);
    assert.deepEqual(
      fs.readdirSync(versiones).sort(),
      [1, 3, 4, 5, 6, 7].map(id),
    );
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test("rechaza una versión activa inválida", () => {
  assert.throws(() => limpiar(os.tmpdir(), os.tmpdir(), "../algo"), /inválida/);
});

test("con ver no borra nada", () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "limpiar-versiones-"));
  const versiones = path.join(raiz, "versiones");
  const respaldos = path.join(raiz, "respaldos");
  fs.mkdirSync(versiones);
  fs.mkdirSync(respaldos);
  try {
    for (let n = 1; n <= 8; n += 1) {
      fs.mkdirSync(path.join(versiones, id(n)));
      fs.writeFileSync(path.join(respaldos, `${id(n)}.dump`), "x");
    }
    limpiar(versiones, respaldos, id(8), 5, [], true);
    assert.equal(fs.readdirSync(versiones).length, 8);
    assert.equal(fs.readdirSync(respaldos).length, 8);
    limpiar(versiones, respaldos, id(8), 5, [], false);
    assert.equal(fs.readdirSync(versiones).length, 5);
    assert.equal(fs.readdirSync(respaldos).length, 5);
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});
