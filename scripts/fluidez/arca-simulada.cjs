// ARCA simulada del entorno descartable (SISTEMA-207). entorno.mjs la carga antes
// que la API (node --require) y contesta en lugar de los servicios de ARCA con la
// misma simulada de los tests. Responde a nivel de red: la API arma el pedido, lo
// firma y lee la respuesta como siempre, y nada sale hacia la ARCA de verdad.
//
// Se maneja desde afuera, como si fuera la página de ARCA. «computador» es el
// Computador Fiscal: el CUIT y el nombre que muestra el panel al pedir el
// certificado, separados por una barra.
//
//   curl --data-binary @solicitud.csr "http://127.0.0.1:3012/certificado?dias=365"
//   curl "http://127.0.0.1:3012/autorizar?cuit=30111111118&computador=20111111112/facturacion"
//   curl "http://127.0.0.1:3012/revocar?cuit=30111111118&computador=20111111112/facturacion"
//   curl "http://127.0.0.1:3012/punto?cuit=30111111118&numero=3"          (&tipo= &bloqueado=1 &baja=20261201)
//   curl "http://127.0.0.1:3012/serie?cuit=30111111118&punto=3&tipo=11&numero=128"   ya usado en otro sistema
//   curl "http://127.0.0.1:3012/envio?cuit=30111111118&punto=3&modo=rechaza"         ok | no-llega | respuesta-perdida | solo-errores
//   curl "http://127.0.0.1:3012/padron?computador=20111111112/padron"
//   curl "http://127.0.0.1:3012/persona?cuit=30111111118&nombre=FARMACIA&iva=ri"     mono | exento | ri
//   curl "http://127.0.0.1:3012/caida?si=1"       no responde (si=0: vuelve)
//   curl "http://127.0.0.1:3012/demora?ms=8000"   tarda en contestar
//   curl "http://127.0.0.1:3012/tiempo"           ya se puede pedir otro permiso
//   curl "http://127.0.0.1:3012/pedidos"          todo lo que se le pidió
const { createServer } = require("node:http");
const https = require("node:https");
const { createRequire } = require("node:module");
const { join } = require("node:path");
const { Readable, Writable } = require("node:stream");

const puerto = Number(process.env.ARCA_SIMULADA_PUERTO);
if (!puerto || !/@127\.0\.0\.1:5441\//.test(process.env.DATABASE_URL ?? ""))
  throw new Error("La ARCA simulada sólo se usa desde entorno.mjs.");

const raiz = join(__dirname, "../..");
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/** La simulada de los tests está en TypeScript: se junta en memoria. */
function cargar() {
  const vite = createRequire(join(raiz, "apps/web/package.json")).resolve(
    "vite",
  );
  const { buildSync } = createRequire(vite)("esbuild");
  const api = join(raiz, "apps/api");
  const { outputFiles } = buildSync({
    entryPoints: [join(api, "test/support/arca-con-autorizaciones.ts")],
    tsconfig: join(api, "tsconfig.json"),
    bundle: true,
    write: false,
    platform: "node",
    format: "cjs",
    packages: "external",
  });
  const pedir = createRequire(join(api, "package.json"));
  pedir("reflect-metadata");
  const modulo = { exports: {} };
  new Function("require", "module", "exports", outputFiles[0].text)(
    pedir,
    modulo,
    modulo.exports,
  );
  return modulo.exports;
}
const { arcaConAutorizaciones, certificadoDeArca } = cargar();
const arca = arcaConAutorizaciones();
const estado = { demora: 250 };
const personas = new Map();
const llamadas = [];

const texto = (valor) =>
  String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
const aXml = (datos) =>
  Object.entries(datos)
    .flatMap(([campo, valor]) =>
      (Array.isArray(valor) ? valor : [valor]).map(
        (v) =>
          `<${campo}>${v && typeof v === "object" ? aXml(v) : texto(v)}</${campo}>`,
      ),
    )
    .join("");
const sobre = (cuerpo) =>
  `<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>${cuerpo}</soap:Body></soap:Envelope>`;

function buscarPersona(cuerpo) {
  if (arca.estado.caida) throw new Error("ARCA no responde");
  const persona = personas.get(/<idPersona>(\d+)</.exec(cuerpo)?.[1]);
  if (!persona)
    throw Object.assign(new Error(), {
      arcaFault: "soap:Server No existe persona con ese Id",
    });
  return persona;
}

/** Contesta un pedido SOAP. Si falla sin código, es un corte de la conexión. */
async function contestar(url, cuerpo) {
  const ambiente = /homo\./.test(url.hostname) ? "HOMOLOGATION" : "PRODUCTION";
  const servicio = /LoginCms/i.test(url.pathname)
    ? "wsaa"
    : /padron/i.test(url.pathname)
      ? "padron"
      : "wsfe";
  const operacion = /<soap:Body><(?:\w+:)?(\w+)/.exec(cuerpo)[1];
  const hora = new Date().toTimeString().slice(0, 8);
  llamadas.push(`${hora} ${ambiente} ${servicio} ${operacion}`);
  await dormir(estado.demora);
  try {
    const datos =
      servicio === "padron"
        ? { personaReturn: buscarPersona(cuerpo) }
        : await arca.call(servicio, operacion, cuerpo, ambiente);
    const respuesta =
      servicio === "wsfe" ? { [`${operacion}Result`]: datos } : datos;
    return {
      codigo: 200,
      xml: sobre(aXml({ [`${operacion}Response`]: respuesta })),
    };
  } catch (error) {
    if (!error.arcaFault) throw error;
    const [codigo, ...explicacion] = error.arcaFault.split(" ");
    const falla = { faultcode: codigo, faultstring: explicacion.join(" ") };
    return {
      codigo: 500,
      xml: sobre(`<soap:Fault>${aXml(falla)}</soap:Fault>`),
    };
  }
}

const esDeArca = (servidor) =>
  /(^|\.)(afip\.gov|arca\.gob)\.ar$/i.test(servidor);

const fetchReal = globalThis.fetch;
globalThis.fetch = async (destino, opciones = {}) => {
  const url = new URL(destino instanceof Request ? destino.url : destino);
  if (!esDeArca(url.hostname)) return fetchReal(destino, opciones);
  const cortado = new Promise((_, rechazar) =>
    opciones.signal?.addEventListener("abort", () =>
      rechazar(opciones.signal.reason),
    ),
  );
  const { codigo, xml } = await Promise.race([
    contestar(url, String(opciones.body)),
    cortado,
  ]);
  return new Response(xml, { status: codigo });
};

// La facturación real va por https.request (arca-production-transport.ts).
const requestReal = https.request;
https.request = function (...args) {
  const [destino] = args;
  const url =
    typeof destino === "string" || destino instanceof URL
      ? new URL(destino)
      : new URL(
          `https://${destino.hostname ?? destino.host ?? "localhost"}${destino.path ?? "/"}`,
        );
  if (!esDeArca(url.hostname)) return requestReal.apply(this, args);
  const alResponder = args.at(-1);
  const partes = [];
  const pedido = new Writable({
    autoDestroy: false,
    write(parte, _codificacion, seguir) {
      partes.push(parte);
      seguir();
    },
    final(seguir) {
      seguir();
      contestar(url, Buffer.concat(partes).toString("utf8")).then(
        ({ codigo, xml }) => {
          if (pedido.destroyed) return;
          const respuesta = Readable.from([Buffer.from(xml)]);
          respuesta.statusCode = codigo;
          alResponder(respuesta);
        },
        (error) => pedido.destroy(error),
      );
    },
  });
  return pedido;
};

const IVA = {
  mono: { datosMonotributo: { categoria: "A" } },
  exento: { datosRegimenGeneral: { impuesto: [{ idImpuesto: "32" }] } },
  ri: { datosRegimenGeneral: { impuesto: [{ idImpuesto: "30" }] } },
};
const acciones = {
  certificado: (p, cuerpo) =>
    certificadoDeArca(cuerpo, Number(p.get("dias") ?? 365)),
  autorizar: (p) => arca.autorizar(p.get("cuit"), p.get("computador")),
  revocar: (p) => arca.revocar(p.get("cuit"), p.get("computador")),
  padron: (p) => arca.autorizarPadron(p.get("computador")),
  punto: (p) =>
    arca.crearPunto(
      p.get("cuit"),
      Number(p.get("numero")),
      p.get("tipo") ?? undefined,
      {
        ...(p.has("bloqueado") ? { Bloqueado: "S" } : {}),
        ...(p.has("baja") ? { FchBaja: p.get("baja") } : {}),
      },
    ),
  serie: (p) =>
    arca
      .serie(p.get("cuit"), Number(p.get("punto")))
      .deOtroSistema(Number(p.get("tipo")), Number(p.get("numero"))),
  envio: (p) => {
    arca.serie(p.get("cuit"), Number(p.get("punto"))).estado.envio =
      p.get("modo");
  },
  persona: (p) => {
    personas.set(p.get("cuit"), {
      datosGenerales: {
        razonSocial: p.get("nombre"),
        estadoClave: "ACTIVO",
        domicilioFiscal: {
          direccion: p.get("direccion") ?? "AV SAN MARTIN 1234",
          localidad: p.get("localidad") ?? "POSADAS",
          descripcionProvincia: p.get("provincia") ?? "MISIONES",
          codPostal: "3300",
        },
      },
      ...IVA[p.get("iva") ?? "ri"],
    });
  },
  caida: (p) => {
    arca.estado.caida = p.get("si") !== "0";
  },
  demora: (p) => {
    estado.demora = Number(p.get("ms"));
  },
  tiempo: () => arca.pasoElTiempo(),
  pedidos: () =>
    JSON.stringify(
      { llamadas: llamadas.slice(-100), pedidos: arca.pedidos.slice(-100) },
      null,
      1,
    ),
};
createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const partes = [];
  req.on("data", (parte) => partes.push(parte));
  req.on("end", () => {
    try {
      const accion = acciones[url.pathname.slice(1)];
      if (!accion) throw new Error(`No existe: ${url.pathname}`);
      const cuerpo = Buffer.concat(partes).toString("utf8");
      const hecho = accion(url.searchParams, cuerpo);
      res.end(typeof hecho === "string" ? hecho : "hecho\n");
    } catch (error) {
      res.statusCode = 400;
      res.end(`${error.message}\n`);
    }
  });
}).listen(puerto, "127.0.0.1");
