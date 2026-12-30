const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const {
  comprobarArchivos,
  comprobarWebs,
  informe,
  leerContenedores,
  leerTareas,
} = require("./comprobar.cjs");
const { FUNCIONES, evaluar } = require("./sonda.cjs");

const SECRETO = "valor-secreto-que-no-se-muestra";
const AHORA = Date.parse("2026-12-28T12:00:00Z");
const ENTORNO = {
  DATABASE_URL: `postgresql://u:${SECRETO}@h/b`,
  JWT_ACCESS_SECRET: SECRETO,
  CORS_ORIGIN: "https://x",
  FISCAL_PRODUCTION_ISSUANCE: "enabled",
  FISCAL_VAULT_KEY: "ab".repeat(32),
  MP_APP_ID: "1",
  MP_CLIENT_SECRET: SECRETO,
  MP_REDIRECT_URI: "https://farmatec.cosmostec.com.ar/mercado-pago/vuelta",
  MP_WEBHOOK_SECRET: SECRETO,
  COBROS_ONLINE_REALES: "on",
  CATALOGO_ORIGIN: "https://e-commerce.cosmostec.com.ar",
  SMTP_HOST: "smtp.x",
  SMTP_FROM: "a@x.com",
  GOOGLE_CLIENT_ID: "g",
  CHAT_IA_URL: "https://ia/v1",
  CHAT_IA_MODELO: "m",
  CHAT_IA_CLAVE: SECRETO,
  CHAT_IA_2_URL: "https://ia2/v1",
  CHAT_IA_2_MODELO: "m",
  CHAT_IA_2_CLAVE: SECRETO,
  VISION_IA_URL: "https://ia/v1",
  VISION_IA_MODELO: "m",
  VISION_IA_CLAVE: SECRETO,
  EXTERNAL_CATALOG_ENABLED: "true",
  EXTERNAL_CATALOG_DATABASE_URL: `postgresql://c:${SECRETO}@h/b`,
  CATALOG_APORTES_AMBIENTE: "produccion",
  CATALOG_APORTES_DATABASE_URL: `postgresql://a:${SECRETO}@h/b`,
};
const fila = {
  total: 3,
  medias: 0,
  n: 1,
  medicamentos: 5,
  ultima: "2026-12-28T09:00:00Z",
};
const contexto = (cambios = {}) => ({
  ambiente: "produccion",
  ahora: AHORA,
  leerArchivo: () => "",
  sql: async () => [fila],
  externo: async () => [{ productos: 1, fotos: 1, respaldo: 1, belleza: 1 }],
  pedir: async () => ({ status: 200 }),
  conectar: async () => true,
  arca: async () => [],
  ...cambios,
  entorno: { ...ENTORNO, ...cambios.entorno },
});
const estados = async (cambios) =>
  Object.fromEntries(
    (await evaluar(contexto(cambios))).map((r) => [r.id, r.estado]),
  );

test("toda variable que lee la API está en la lista de funciones", (t) => {
  const raiz = path.resolve(__dirname, "../../apps/api/src");
  if (!fs.existsSync(raiz)) return t.skip("sin la API en esta copia");
  const declaradas = new Set(
    FUNCIONES.flatMap(({ necesita, opcional = [] }) => [
      ...necesita,
      ...opcional,
    ]),
  );
  const familias = FUNCIONES.flatMap(({ familias = [] }) => familias);
  const formas = [
    /\b(?:process\.env|entorno|env)\.([A-Z][A-Z0-9]*_?[A-Z0-9_]*)\b/g,
    /\b(?:process\.env|entorno|env)\[\s*["'`]([A-Z][A-Z0-9_]+)/g,
    /config\.get\(\s*["']([A-Z][A-Z0-9_]+)/g,
  ];
  const leidas = new Map();
  for (const archivo of fs.readdirSync(raiz, { recursive: true })) {
    if (!archivo.endsWith(".ts") || archivo.endsWith(".spec.ts")) continue;
    const texto = fs.readFileSync(path.join(raiz, archivo), "utf8");
    for (const forma of formas)
      for (const [, nombre] of texto.matchAll(forma))
        leidas.set(nombre, archivo);
    if (archivo.endsWith("environment.validation.ts"))
      for (const [, nombre] of texto.matchAll(/^\s+([A-Z][A-Z0-9_]+):/gm))
        leidas.set(nombre, archivo);
  }
  assert.ok(leidas.size > 30, "no se encontraron las variables");
  const sueltas = [...leidas].filter(
    ([nombre]) =>
      nombre !== "SystemRoot" &&
      !declaradas.has(nombre) &&
      !familias.some((familia) => nombre.startsWith(familia)),
  );
  assert.deepEqual(
    sueltas,
    [],
    "Sumalas a FUNCIONES en deploy/ambientes/sonda.cjs: para qué función son y qué falta si no están.",
  );
});

test("con todo cargado anda todo y nunca muestra un valor", async () => {
  const resultados = await evaluar(contexto());
  assert.deepEqual(
    resultados.filter(({ estado }) => estado !== "OK"),
    [],
  );
  const roto = await evaluar(
    contexto({
      sql: async () => {
        throw new Error(`no entra a postgresql://u:${SECRETO}@h`);
      },
    }),
  );
  assert.ok(roto.some(({ estado }) => estado === "FALLA"));
  assert.ok(!JSON.stringify([resultados, roto]).includes(SECRETO));
});

test("producción factura de verdad y test nunca", async () => {
  const enPrueba = { FISCAL_LOCAL_TESTING: "true" };
  assert.equal((await estados()).facturacion, "OK");
  for (const entorno of [enPrueba, { FISCAL_PRODUCTION_ISSUANCE: "disabled" }])
    assert.equal((await estados({ entorno })).facturacion, "FALLA");
  assert.equal((await estados({ ambiente: "test" })).facturacion, "FALLA");
  assert.equal(
    (await estados({ ambiente: "test", entorno: enPrueba })).facturacion,
    "OK",
  );
});

test("MODO y Payway: cuentas reales sólo en producción", async () => {
  const con = async (ambiente, valor, pedir = async () => ({ status: 200 })) =>
    (
      await estados({
        ambiente,
        entorno: { COBROS_ONLINE_REALES: valor },
        pedir,
      })
    )["modo-y-payway"];
  assert.equal(await con("produccion", "on"), "OK");
  assert.equal(await con("produccion", ""), "FALTA");
  assert.equal(await con("test", ""), "OK");
  assert.equal(await con("test", "on"), "FALLA");
  // MODO caído no frena la publicación.
  assert.equal(await con("test", "", async () => ({ status: 503 })), "OK");
});

test("Google anda sólo si acepta el sitio del catálogo de ese ambiente", async () => {
  let pedida = "";
  const pedir = (status) => async (url) => {
    if (!url.startsWith("https://accounts.google.com/")) return { status: 200 };
    pedida = new URL(url).searchParams.get("origin");
    return { status };
  };
  assert.equal((await estados({ pedir: pedir(200) })).google, "OK");
  assert.equal(pedida, "https://e-commerce.cosmostec.com.ar");
  assert.equal((await estados({ pedir: pedir(403) })).google, "FALLA");
  assert.equal((await estados({ pedir: pedir(503) })).google, "OK");
});

test("distingue una cuenta sin cargar de algo que se rompió", async () => {
  const sinCargar = await estados({
    entorno: { MP_APP_ID: "", SMTP_HOST: " ", CATALOGO_ORIGIN: "" },
  });
  assert.equal(sinCargar["mercado-pago"], "FALTA");
  assert.equal(sinCargar.correo, "FALTA");
  assert.equal(sinCargar["sitio-del-catalogo"], "FALLA");
  const cruzado = await estados({
    entorno: {
      CATALOGO_ORIGIN: "http://localhost:5175",
      MP_REDIRECT_URI:
        "https://preprod-sistema-de-gestion.netlify.app/mercado-pago/vuelta",
      CATALOG_APORTES_AMBIENTE: "test",
    },
    arca: async () => ["facturas"],
    conectar: async () => false,
  });
  for (const id of [
    "sitio-del-catalogo",
    "mercado-pago",
    "aportes",
    "arca",
    "correo",
  ])
    assert.equal(cruzado[id], "FALLA", id);
});

test("precios viejos o una base a medias son una falla", async () => {
  const con = (cambios) =>
    estados({ sql: async () => [{ ...fila, ...cambios }] });
  assert.equal(
    (await con({ ultima: "2026-12-26T09:00:00Z" })).precios,
    "FALLA",
  );
  assert.equal((await con({ medicamentos: 0 })).precios, "FALLA");
  assert.equal((await con({ medias: 1 })).base, "FALLA");
});

test("una IA saturada no molesta; una clave rechazada, sí", async () => {
  const contesta = (status) => ({
    pedir: async (url) => ({
      status: url.startsWith("https://ia2") ? status : 200,
    }),
  });
  assert.equal((await estados(contesta(429)))["ia-chat"], "OK");
  assert.equal((await estados(contesta(401)))["ia-chat"], "FALLA");
  assert.equal(
    (await estados({ pedir: async () => ({ status: 429 }) }))["ia-chat"],
    "FALLA",
  );
});

test("avisa si se cayó una copia o quedó una tarea apagada", () => {
  const arriba = [
    "CONTENEDOR gestion-api-1-1 Up 3 days (healthy)",
    "CONTENEDOR gestion-api-2-1 Up 3 days (healthy)",
    "CONTENEDOR gestion-worker-1 Up 3 days",
    "WORKER",
  ].join("\n");
  assert.equal(leerContenedores(arriba, "produccion").estado, "OK");
  assert.equal(leerContenedores(arriba, "test").estado, "FALLA");
  assert.equal(
    leerContenedores(arriba.replace("(healthy)", "(unhealthy)"), "produccion")
      .estado,
    "FALLA",
  );
  assert.equal(leerTareas(arriba).estado, "OK");
  assert.equal(leerTareas("").estado, "FALLA");
  assert.match(
    leerTareas(`${arriba}\nAPAGADA FISCAL_QUEUE_WORKER`).detalle,
    /FISCAL_QUEUE_WORKER/,
  );
});

test("una web que abre pero no llega al sistema es una falla", async () => {
  const responder = (tipo) => async (url) =>
    new Response("", {
      status: url.includes("no-existe") ? 404 : 200,
      headers: { "content-type": tipo },
    });
  const bien = await comprobarWebs("test", responder("application/json"));
  assert.deepEqual(
    bien.map(({ estado }) => estado),
    ["OK", "OK"],
  );
  const mal = await comprobarWebs("test", responder("text/html"));
  assert.ok(mal.every(({ estado }) => estado === "FALLA"));
});

test("si el servidor rechaza una foto de 5 MB, es una falla", async () => {
  const pesos = [];
  const responder =
    (status) =>
    async (_url, { body }) => {
      pesos.push(body.length);
      return { status };
    };
  assert.equal((await comprobarArchivos("test", responder(401))).estado, "OK");
  const corta = await comprobarArchivos("test", responder(413));
  assert.equal(corta.estado, "FALLA");
  assert.match(corta.detalle, /tamaño/);
  assert.ok(pesos.every((peso) => peso > 4e6));
});

test("el informe pone primero lo que falla y sale con su código", () => {
  const r = (estado) => ({ nombre: estado, estado, detalle: "" });
  assert.equal(informe("test", [r("OK")]).codigo, 0);
  assert.equal(informe("test", [r("OK"), r("FALTA")]).codigo, 2);
  const { codigo, texto } = informe("test", [r("OK"), r("FALTA"), r("FALLA")]);
  assert.equal(codigo, 1);
  assert.match(texto, /FALLA[\s\S]*FALTA[\s\S]*OK/);
});

test("los dos publicadores comprueban las funciones al terminar", (t) => {
  const scripts = path.resolve(__dirname, "../../scripts");
  if (!fs.existsSync(path.join(scripts, "publicar-produccion.ps1")))
    return t.skip("sin publicadores en esta copia");
  for (const [archivo, ambiente] of [
    ["publicar-preproduccion.ps1", "test"],
    ["publicar-produccion.ps1", "produccion"],
  ])
    assert.match(
      fs.readFileSync(path.join(scripts, archivo), "utf8"),
      new RegExp(`ambientes\\\\comprobar\\.cjs'\\) ${ambiente}`),
    );
});

test("producción no se toca si en test hay una función con falla", (t) => {
  const archivo = path.resolve(
    __dirname,
    "../../scripts/publicar-produccion.ps1",
  );
  if (!fs.existsSync(archivo)) return t.skip("sin publicadores en esta copia");
  const publicador = fs.readFileSync(archivo, "utf8");
  const control = publicador.indexOf("ambientes\\comprobar.cjs') test");
  assert.ok(control > 0);
  assert.ok(control < publicador.indexOf("PREPARANDO $releaseId"));
  assert.match(
    publicador.slice(control, control + 200),
    /LASTEXITCODE -notin @\(0, 2\)\) \{ throw/,
  );
});
