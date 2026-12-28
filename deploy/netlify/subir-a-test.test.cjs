const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const {
  SITIOS,
  comprobarCarpeta,
  leerClave,
  subirSitio,
} = require("./subir-a-test.cjs");

const [gestion, catalogo] = SITIOS;
const DE_TEST = {
  [gestion.nombre]:
    "/api/v1/* https://10.0.0.1/preprod/api/v1/:splat 200!\r\n/* /index.html 200",
  [catalogo.nombre]:
    "/api/v1/catalogo/* https://10.0.0.1/preprod/api/v1/catalogo/:splat 200!\n/* /index.html 200",
};

function carpeta(t, reglas, extra = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "netlify-"));
  t.after(() => fs.rmSync(raiz, { recursive: true }));
  fs.mkdirSync(path.join(raiz, "assets"));
  const archivos = {
    "index.html": '<script src="/assets/index-abc.js"></script>',
    "assets/index-abc.js": "nuevo",
    "assets/copia ñ.js": "nuevo",
    _redirects: reglas,
    ...extra,
  };
  for (const [nombre, texto] of Object.entries(archivos))
    fs.writeFileSync(path.join(raiz, nombre), texto);
  return raiz;
}

/** Netlify simulado: pide todos los archivos y publica cuando los recibe. */
function netlify(cambios = {}) {
  const pedidos = [];
  let huellas = [];
  const json = (dato, status = 200) => Response.json(dato, { status });
  const pedir = async (url, { method = "GET", body } = {}) => {
    pedidos.push(`${method} ${url}`);
    const { pathname, hostname } = new URL(url);
    const propio = cambios.responder?.({ method, pathname, hostname, pedidos });
    if (propio) return propio;
    if (hostname !== "api.netlify.com")
      return pathname === "/"
        ? new Response('<script src="/assets/index-abc.js"></script>')
        : json({ status: "ok" });
    if (pathname.startsWith("/api/v1/sites/") && method === "GET")
      return json({
        id: "sitio-1",
        name: pathname.split("/").pop().replace(".netlify.app", ""),
      });
    if (method === "POST") {
      const enviado = JSON.parse(body);
      pedidos.borrador = enviado.draft;
      huellas = [...new Set(Object.values(enviado.files))];
      return json({ id: "pub-1", state: "uploading", required: huellas });
    }
    if (method === "PUT") return json({});
    return json({
      id: "pub-1",
      state: "ready",
      deploy_ssl_url: "https://pub-1--prueba.netlify.app",
    });
  };
  return { pedidos, pedir };
}

const opciones = (pedir) => ({
  clave: "clave-secreta",
  titulo: "main abc",
  pedir,
  pausa: async () => {},
});

test("sólo conoce los dos sitios de test, nunca los de producción", () => {
  assert.deepEqual(
    SITIOS.map(({ nombre, carpeta }) => [nombre, carpeta]),
    [
      ["preprod-sistema-de-gestion", "SUBIR-A-NETLIFY-PREPROD"],
      [
        "preprod-catalogo-sistema-de-gestion",
        "SUBIR-A-NETLIFY-CATALOGO-PREPROD",
      ],
    ],
  );
});

test("rechaza una carpeta de producción o la del otro sitio, sin llamar a Netlify", async (t) => {
  const produccion = "/api/v1/* https://10.0.0.1/api/v1/:splat 200!";
  const casos = [
    [gestion, produccion],
    [gestion, `${DE_TEST[gestion.nombre]}\n${produccion}`],
    [gestion, DE_TEST[catalogo.nombre]],
    [catalogo, DE_TEST[gestion.nombre]],
    [catalogo, "/* /index.html 200"],
  ];
  for (const [sitio, reglas] of casos) {
    const { pedidos, pedir } = netlify();
    await assert.rejects(
      subirSitio(sitio, carpeta(t, reglas), opciones(pedir)),
      /no apunta a la API de test/,
    );
    assert.equal(pedidos.length, 0);
  }
  for (const sitio of SITIOS)
    comprobarCarpeta(carpeta(t, DE_TEST[sitio.nombre]), sitio);
});

test("sube cada contenido una vez y comprueba el sitio", async (t) => {
  for (const sitio of SITIOS) {
    const { pedidos, pedir } = netlify();
    const raiz = carpeta(t, DE_TEST[sitio.nombre]);
    const resultado = await subirSitio(sitio, raiz, opciones(pedir));
    assert.deepEqual(resultado, {
      direccion: `https://${sitio.nombre}.netlify.app`,
      nuevos: 3,
      total: 4,
    });
    assert.equal(pedidos.filter((p) => p.startsWith("PUT")).length, 3);
    assert.equal(pedidos.borrador, false);
    assert.ok(
      pedidos.includes(
        `GET https://${sitio.nombre}.netlify.app${sitio.prueba}`,
      ),
    );
  }
});

test("no sube nada si Netlify devuelve otro sitio", async (t) => {
  const { pedidos, pedir } = netlify({
    responder: ({ pathname }) =>
      pathname.startsWith("/api/v1/sites/") &&
      Response.json({ id: "x", name: "sistema-de-gestion22" }),
  });
  await assert.rejects(
    subirSitio(gestion, carpeta(t, DE_TEST[gestion.nombre]), opciones(pedir)),
    /otro sitio/,
  );
  assert.equal(pedidos.length, 1);
});

test("reintenta un corte pasajero y no insiste con una clave vencida", async (t) => {
  let cortes = 0;
  const pasajero = netlify({
    responder: ({ method }) =>
      method === "PUT" && ++cortes === 1 && new Response("", { status: 503 }),
  });
  const raiz = carpeta(t, DE_TEST[gestion.nombre]);
  await subirSitio(gestion, raiz, opciones(pasajero.pedir));
  assert.equal(cortes, 4);

  const vencida = netlify({
    responder: () => new Response("", { status: 401 }),
  });
  await assert.rejects(
    subirSitio(gestion, raiz, opciones(vencida.pedir)),
    (error) =>
      /vencida/.test(error.message) && !/clave-secreta/.test(error.message),
  );
  assert.equal(vencida.pedidos.length, 1);
});

test("avisa si el sitio sigue mostrando la versión anterior o no llega a la API", async (t) => {
  const raiz = carpeta(t, DE_TEST[gestion.nombre]);
  const viejo = netlify({
    responder: ({ hostname, pathname }) =>
      hostname !== "api.netlify.com" &&
      pathname === "/" &&
      new Response("viejo"),
  });
  await assert.rejects(
    subirSitio(gestion, raiz, opciones(viejo.pedir)),
    /versión anterior/,
  );
  const sinApi = netlify({
    responder: ({ hostname, pathname }) =>
      hostname !== "api.netlify.com" &&
      pathname !== "/" &&
      new Response("<html>", { headers: { "content-type": "text/html" } }),
  });
  await assert.rejects(
    subirSitio(gestion, raiz, opciones(sinApi.pedir)),
    /no llega a la API de test/,
  );
});

test("no sube archivos privados", async (t) => {
  const { pedidos, pedir } = netlify();
  const raiz = carpeta(t, DE_TEST[gestion.nombre], { ".env.local": "x" });
  await assert.rejects(
    subirSitio(gestion, raiz, opciones(pedir)),
    /Archivo privado/,
  );
  assert.equal(pedidos.length, 0);
});

test("lee la clave aunque el Bloc de notas agregue marcas o renglones", (t) => {
  const raiz = carpeta(t, "", { clave: "\uFEFFabc123\r\n", vacia: "\r\n" });
  assert.equal(leerClave(path.join(raiz, "clave")), "abc123");
  assert.equal(leerClave(path.join(raiz, "vacia")), null);
  assert.equal(leerClave(path.join(raiz, "no-existe")), null);
});

test("el publicador de test sube las webs y el de producción no", (t) => {
  const scripts = path.resolve(__dirname, "../../scripts");
  if (!fs.existsSync(path.join(scripts, "publicar-produccion.ps1")))
    return t.skip("sin publicadores en esta copia");
  const leer = (nombre) => fs.readFileSync(path.join(scripts, nombre), "utf8");
  assert.match(leer("publicar-preproduccion.ps1"), /subir-a-test\.cjs/);
  assert.doesNotMatch(leer("publicar-produccion.ps1"), /subir-a-test\.cjs/);
});
