// Archivos de Docker del servidor (SISTEMA-188): lo que hacía fallar el pase.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const raiz = path.resolve(__dirname, "../..");
const leer = (archivo) =>
  fs.readFileSync(path.join(raiz, archivo), "utf8").replace(/\r\n/g, "\n");
const variables = (archivo) =>
  Object.fromEntries(
    leer(archivo)
      .split("\n")
      .filter((linea) => /^[A-Z]/.test(linea))
      .map((linea) => {
        const corte = linea.indexOf("=");
        return [linea.slice(0, corte), linea.slice(corte + 1)];
      }),
  );
const megas = (valor) => {
  const [, numero, unidad] = /^(\d+)([mg]?)$/i.exec(valor);
  return Number(numero) * (unidad.toLowerCase() === "g" ? 1024 : 1);
};
const produccion = variables("deploy/docker/entorno.produccion.env");
const prueba = variables("deploy/docker/entorno.preprod.env");
const compose = leer("deploy/docker/compose.prod.yaml");
const actualizar = leer("deploy/docker/actualizar.sh");

test("nginx deja pasar lo que acepta la API (SISTEMA-216)", () => {
  const api = Math.max(
    ...[...leer("apps/api/src/main.ts").matchAll(/limit: "(\d+)mb"/g)].map(
      ([, mb]) => Number(mb),
    ),
  );
  const topes = [
    leer("deploy/docker/tope-de-archivos.sh"),
    /location \/api\/v1\/ \{[^}]*\}/.exec(
      leer("deploy/oracle/gestion-api.nginx"),
    )[0],
    /location \^~ \/preprod\/api\/v1\/ \{[^}]*\}/.exec(
      leer("deploy/oracle/gestion-preprod-api.nginx"),
    )[0],
  ].map((texto) => Number(/client_max_body_size (\d+)m;/.exec(texto)[1]));
  for (const tope of topes) assert.ok(tope > api, `${tope} MB y ${api} MB`);
  assert.match(actualizar, /tope-de-archivos\.sh" \| bash -s -- "\$ambiente"/);
});

test("los scripts del servidor no llevan rutas de Windows", () => {
  for (const archivo of [
    "deploy/docker/actualizar.sh",
    "deploy/docker/gestion-docker.sh",
    "deploy/docker/tope-de-archivos.sh",
    "deploy/oracle/publicar-version.sh",
  ])
    assert.doesNotMatch(leer(archivo), /[A-Z]:[\\/]/, archivo);
});

test("cada ambiente define todo lo que el compose exige", () => {
  const deScript = ["GESTION_IMAGEN", "GESTION_UID", "GESTION_GID"];
  const usadas = new Set(
    [
      ...(
        compose + leer("deploy/docker/compose.custodio-fiscal.yaml")
      ).matchAll(/\$\{(GESTION_[A-Z0-9_]+)/g),
    ].map((encontrada) => encontrada[1]),
  );
  for (const nombre of deScript) {
    assert.ok(usadas.delete(nombre), nombre);
    // Del servidor: a mano se cargaba 1000 y en Oracle `ubuntu` es 1001.
    assert.ok(!(nombre in produccion) && !(nombre in prueba), nombre);
  }
  for (const entorno of [produccion, prueba])
    assert.deepEqual(Object.keys(entorno).sort(), [...usadas].sort());
});

test("test y producción no comparten clave, puertos, secretos ni proyecto", () => {
  for (const nombre of [
    "GESTION_PROYECTO",
    "GESTION_ENTORNO",
    "GESTION_CLAVE_FISCAL",
    "GESTION_SLICE",
  ])
    assert.notEqual(produccion[nombre], prueba[nombre], nombre);
  const puertos = [produccion, prueba].flatMap((entorno) => [
    entorno.GESTION_PUERTO_1,
    entorno.GESTION_PUERTO_2,
  ]);
  assert.equal(new Set(puertos).size, 4);
});

test("la clave maestra no tiene valor por defecto y se monta siempre", () => {
  const custodio = leer("deploy/docker/compose.custodio-fiscal.yaml");
  assert.doesNotMatch(custodio, /GESTION_CLAVE_FISCAL:-/);
  assert.match(
    leer("deploy/docker/gestion-docker.sh"),
    /archivos=\(.*compose\.custodio-fiscal\.yaml"\)/,
  );
});

test("producción no tiene tope de memoria; Node de test limpia antes del suyo", () => {
  assert.equal(produccion.GESTION_MEMORIA_API, "0");
  assert.equal(produccion.GESTION_MEMORIA_WORKER, "0");
  const heap = Number(/=(\d+)$/.exec(prueba.GESTION_NODE_OPTIONS)[1]);
  assert.ok(heap < megas(prueba.GESTION_MEMORIA_API));
  assert.ok(heap < megas(prueba.GESTION_MEMORIA_WORKER));
  assert.ok(Number(produccion.GESTION_OOM) < Number(prueba.GESTION_OOM));
});

test("sólo el worker devuelve la memoria que libera (SISTEMA-210)", () => {
  for (const archivo of ["compose.prod.yaml", "compose.local.yaml"]) {
    const compose = leer(`deploy/docker/${archivo}`);
    const worker = /^ {2}worker:\n(?: {4}.*\n|\n)+/m.exec(compose)[0];
    for (const nombre of [
      'MALLOC_ARENA_MAX: "2"',
      'MALLOC_TRIM_THRESHOLD_: "131072"',
      'MALLOC_MMAP_THRESHOLD_: "131072"',
    ]) {
      assert.ok(worker.includes(nombre), `${archivo}: ${nombre}`);
      assert.equal(compose.split(nombre).length, 2, `${archivo}: ${nombre}`);
    }
  }
});

test("las bases de prueba se borran con su volumen (SISTEMA-210)", (t) => {
  if (!fs.existsSync(path.join(raiz, "scripts/probar-fluidez.mjs")))
    return t.skip("sin pruebas de fluidez en esta copia");
  // Sin -v cada corrida dejaba unos 400 MB: se juntaron 45 GB.
  for (const archivo of ["probar-fluidez.mjs", "fluidez/entorno.mjs"]) {
    const borrados = leer(`scripts/${archivo}`).match(/"rm", "-f",[^\]]*/g);
    assert.ok(borrados?.length, archivo);
    for (const uno of borrados) assert.match(uno, /"-v"/, archivo);
  }
});

test("cada slice existe y producción pesa más que test y que compilar", () => {
  const peso = (slice) =>
    Number(
      /^CPUWeight=(\d+)$/m.exec(leer(`deploy/oracle/recursos/${slice}`))[1],
    );
  assert.ok(peso(produccion.GESTION_SLICE) > peso(prueba.GESTION_SLICE));
  assert.ok(
    peso(prueba.GESTION_SLICE) > peso("system-gestioncompilacion.slice"),
  );
  assert.doesNotMatch(
    leer(`deploy/oracle/recursos/${produccion.GESTION_SLICE}`),
    /^Memory/m,
  );
});

test("toda tarea programada de la API está apagada en las copias y en la consola", () => {
  const fuentes = fs
    .readdirSync(path.join(raiz, "apps/api/src"), { recursive: true })
    .filter((archivo) => /\.ts$/.test(archivo) && !/\.spec\.ts$/.test(archivo));
  const tareas = new Set(
    fuentes.flatMap((archivo) =>
      [
        ...leer(path.join("apps/api/src", archivo)).matchAll(
          /\b[A-Z]+(?:_[A-Z]+)*_(?:SCHEDULER|WORKER)\b/g,
        ),
      ].map((encontrada) => encontrada[0]),
    ),
  );
  assert.ok(tareas.size >= 9);
  for (const tarea of tareas)
    assert.equal(compose.split(`${tarea}: "off"`).length - 1, 2, tarea);
});

test("el pase compila y comprueba antes de cortar, y si falla vuelve a systemd", () => {
  const corte = actualizar.indexOf('systemctl stop "$servicio"');
  assert.ok(corte > 0);
  for (const antes of ["docker build", "migrate status", "fase=respaldo"])
    assert.ok(actualizar.indexOf(antes) < corte, antes);
  // El servicio se deshabilita recién con los contenedores sanos.
  assert.ok(
    actualizar.indexOf("gestion sanas") <
      actualizar.indexOf('systemctl disable "$servicio"'),
  );
  assert.match(actualizar, /gestion down[^\n]*\n\s+if systemctl start/);
});

test("la imagen se compila con la prioridad baja del slice activo", () => {
  const activa = actualizar.indexOf(
    "systemctl start system-gestioncompilacion.slice",
  );
  const compila = actualizar.indexOf(
    "docker build --cgroup-parent /system.slice/system-gestioncompilacion.slice ",
  );
  assert.ok(activa > 0 && activa < compila);
});

test("los publicadores suben lo que necesita Docker y eligen el modo", (t) => {
  const archivo = path.join(raiz, "scripts/publicar-produccion.ps1");
  // La copia aislada del publicador no se incluye a sí misma.
  if (!fs.existsSync(archivo)) return t.skip("sin publicadores en esta copia");
  const publicador = leer("scripts/publicar-produccion.ps1");
  for (const parte of [
    "'.dockerignore','apps/api'",
    "'deploy/docker')",
    "'deploy\\docker')",
    "'Dockerfile')",
    "publicar-version.sh' produccion",
  ])
    assert.ok(publicador.includes(parte), parte);
  assert.match(
    leer("scripts/publicar-preproduccion.ps1"),
    /publicar-version\.sh' preprod/,
  );
});

test("el publicador copia lo que las pruebas de la API usan de test/ (SISTEMA-212)", (t) => {
  const archivo = path.join(raiz, "scripts/publicar-produccion.ps1");
  if (!fs.existsSync(archivo)) return t.skip("sin publicadores en esta copia");
  const publicador = leer("scripts/publicar-produccion.ps1");
  const carpetas = new Set(
    fs
      .readdirSync(path.join(raiz, "apps/api/src"), { recursive: true })
      .filter((nombre) => nombre.endsWith(".ts"))
      .flatMap((nombre) =>
        [
          ...leer(path.join("apps/api/src", nombre)).matchAll(
            /["'](?:\.\.\/)+test\/([\w-]+)/g,
          ),
        ].map(([, carpeta]) => carpeta),
      ),
  );
  assert.ok(carpetas.has("fixtures") && carpetas.has("support"));
  for (const carpeta of carpetas)
    assert.ok(
      publicador.includes(`'apps\\api\\test\\${carpeta}'`),
      `falta copiar apps/api/test/${carpeta}`,
    );
});

test("la limpieza de bases de prueba sólo toca las nuestras", () => {
  const limpiar = leer("deploy/docker/limpiar-pruebas.sh");
  // Sin nombre, sin uso y con gestion_dev como única base.
  assert.match(limpiar, /\^\[0-9a-f\]\{64\}\$/);
  assert.match(limpiar, /docker volume ls -q -f dangling=true/);
  assert.match(limpiar, /!= "gestion_dev "/);
  assert.equal(limpiar.match(/docker volume rm/g).length, 1);
  assert.match(limpiar, /if \[ "\$ver" = no \]; then docker volume rm/);
  // Se llevarían también lo de otros proyectos.
  const codigo = limpiar.replace(/^\s*#.*$/gm, "");
  assert.doesNotMatch(codigo, /volume prune|system prune|--force|rm -rf/);
});

test("la PC limpia Docker en cada inicio, no sólo al reconstruir", (t) => {
  const archivo = path.join(raiz, "scripts/docker-local.ps1");
  if (!fs.existsSync(archivo)) return t.skip("sin lanzadores en esta copia");
  const local = leer("scripts/docker-local.ps1");
  const iniciar = local.slice(
    local.indexOf("function Iniciar {"),
    local.indexOf("function Detener {"),
  );
  assert.match(iniciar, /^ {2}LimpiarCacheDeCompilacion$/m);
  assert.match(iniciar, /^ {2}LimpiarBasesDePrueba$/m);
});
