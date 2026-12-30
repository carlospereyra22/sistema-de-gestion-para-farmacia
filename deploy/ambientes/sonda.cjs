// Qué necesita cada función para andar en un servidor y si anda de verdad
// (SISTEMA-215). comprobar.cjs manda este archivo adentro del contenedor de la API.
// Sólo lee. Nunca devuelve un valor: ni claves, ni direcciones de bases, ni datos.
const SITIOS = {
  test: {
    gestion: ["https://preprod-sistema-de-gestion.netlify.app"],
    catalogo: "https://preprod-catalogo-sistema-de-gestion.netlify.app",
  },
  produccion: {
    gestion: [
      "https://farmatec.cosmostec.com.ar",
      "https://sistema-de-gestion22.netlify.app",
    ],
    catalogo: "https://e-commerce.cosmostec.com.ar",
  },
};

/**
 * - necesita: variables sin las que la función no anda.
 * - opcional: afinan la función; sin ellas anda igual.
 * Toda variable que lea la API va acá: lo exige sonda.test.cjs.
 */
const FUNCIONES = [
  {
    id: "base",
    nombre: "Entrar al sistema y base de datos",
    necesita: ["DATABASE_URL", "JWT_ACCESS_SECRET", "CORS_ORIGIN"],
    opcional: [
      "NODE_ENV",
      "HOST",
      "PORT",
      "SESSION_INACTIVITY_DAYS",
      "DATABASE_CONNECTION_LIMIT",
      "DATABASE_POOL_TIMEOUT",
    ],
  },
  {
    id: "facturacion",
    nombre: "Facturación: real en producción, de prueba en test",
    necesita: [],
    opcional: [
      "FISCAL_LOCAL_TESTING",
      "FISCAL_PRODUCTION_ISSUANCE",
      "FISCAL_RECOVERY_VERIFIED",
      "FISCAL_VAULT_KEY",
      "FISCAL_VAULT_KEY_FILE",
    ],
  },
  {
    id: "arca",
    nombre: "Llegar a los servicios de ARCA",
    necesita: [],
  },
  {
    id: "autorizacion",
    nombre: "Facturar con la autorización en ARCA (sin certificado propio)",
    necesita: [],
    falta:
      "Panel de plataforma → Facturación: cargar el certificado del sistema que da ARCA.",
  },
  {
    id: "padron",
    nombre: "Botón «Buscar en ARCA» por CUIT",
    necesita: [],
    falta:
      "Panel de plataforma → Facturación: alcanza con el certificado del sistema habilitado para el padrón.",
  },
  {
    id: "mercado-pago",
    nombre: "Cobrar con Mercado Pago (QR y catálogo)",
    necesita: [
      "MP_APP_ID",
      "MP_CLIENT_SECRET",
      "MP_REDIRECT_URI",
      "MP_WEBHOOK_SECRET",
    ],
    opcional: [
      "MP_AVISOS_URL",
      "MP_PRUEBA_ACCESS_TOKEN",
      "MP_PRUEBA_PUBLIC_KEY",
    ],
    falta: "Crear la aplicación en Mercado Pago: docs/MERCADO_PAGO.md.",
  },
  {
    id: "modo-y-payway",
    nombre: "Cobrar en la tienda con MODO y Payway",
    necesita: [],
    opcional: ["COBROS_ONLINE_REALES"],
    falta:
      "Poner COBROS_ONLINE_REALES=on en el servidor de producción: docs/PAGOS_ONLINE.md.",
  },
  {
    id: "sitio-del-catalogo",
    nombre: "Links del catálogo (correos y vuelta del pago)",
    necesita: ["CATALOGO_ORIGIN"],
  },
  {
    id: "correo",
    nombre: "Correos: registro de clientes y «Olvidé mi contraseña»",
    necesita: ["SMTP_HOST", "SMTP_FROM"],
    opcional: ["SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASSWORD"],
    falta: "Cargar una cuenta de correo: docs/CATALOGO_ONLINE.md.",
  },
  {
    id: "google",
    nombre: "Entrar al catálogo con Google",
    necesita: ["GOOGLE_CLIENT_ID"],
    falta: "Crear el ID de cliente en Google Cloud: docs/CATALOGO_ONLINE.md.",
  },
  {
    id: "ia-chat",
    nombre: "Asistentes con IA (catálogo y gestión)",
    necesita: ["CHAT_IA_URL", "CHAT_IA_MODELO", "CHAT_IA_CLAVE"],
    familias: ["CHAT_IA_", "GESTION_IA_"],
  },
  {
    id: "ia-fotos",
    nombre: "Leer fotos de facturas de compra",
    necesita: ["VISION_IA_URL", "VISION_IA_MODELO", "VISION_IA_CLAVE"],
    familias: ["VISION_IA_"],
  },
  {
    id: "base-de-productos",
    nombre: "Base de productos, fotos y precios de respaldo",
    necesita: ["EXTERNAL_CATALOG_ENABLED", "EXTERNAL_CATALOG_DATABASE_URL"],
    opcional: ["EXTERNAL_CATALOG_ORGANIZATION_ID", "EXTERNAL_CATALOG_PREVIEW"],
  },
  {
    id: "aportes",
    nombre: "Sumar a la base los productos que cargan las empresas",
    necesita: ["CATALOG_APORTES_AMBIENTE", "CATALOG_APORTES_DATABASE_URL"],
  },
  {
    id: "precios",
    nombre: "Medicamentos y precios automáticos",
    necesita: [],
  },
  {
    id: "mapa",
    nombre: "Buscar direcciones en el mapa",
    necesita: [],
    opcional: ["NOMINATIM_URL", "GEOREF_URL"],
  },
  {
    id: "tareas",
    nombre: "Tareas automáticas",
    necesita: [],
    /** Las mira comprobar.cjs en el worker: en la API van apagadas. */
    enElWorker: true,
    opcional: [
      "PRICE_REFRESH_SCHEDULER",
      "FISCAL_QUEUE_WORKER",
      "SUBSCRIPTION_SCHEDULER",
      "CATALOG_APORTES_SCHEDULER",
      "MEDICINE_PHOTOS_SCHEDULER",
      "POINTS_EXPIRY_SCHEDULER",
      "CATALOG_CHAT_BOT_WORKER",
      "MERCADO_PAGO_WORKER",
      "SEGUIMIENTOS_WORKER",
    ],
  },
];

const falla = (detalle) => ({ estado: "FALLA", detalle });
const falta = (detalle) => ({ estado: "FALTA", detalle });
const bien = (detalle) => ({ estado: "OK", detalle });
const HORA = 3_600_000;

/** Un proveedor de IA: la clave entra y el modelo contesta. */
async function preguntarIa({ entorno, pedir }, familia) {
  const prefijos = Object.keys(entorno)
    .filter((n) => new RegExp(`^${familia}(\\d+_)?URL$`).test(n) && entorno[n])
    .map((n) => n.slice(0, -3));
  const contestan = await Promise.all(
    prefijos.map(async (p) => {
      try {
        const r = await pedir(
          `${entorno[`${p}URL`].replace(/\/+$/, "")}/chat/completions`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              authorization: `Bearer ${entorno[`${p}CLAVE`]}`,
            },
            body: JSON.stringify({
              model: entorno[`${p}MODELO`],
              messages: [{ role: "user", content: "Respondé sólo: ok" }],
              max_tokens: 40,
            }),
          },
        );
        return r.status;
      } catch {
        return 0;
      }
    }),
  );
  const buenos = contestan.filter((s) => s === 200).length;
  const rechazadas = prefijos.filter((_, i) =>
    [400, 401, 403, 404].includes(contestan[i]),
  );
  const detalle = `${buenos} de ${prefijos.length} proveedores contestan`;
  if (!buenos) return falla(detalle);
  return rechazadas.length
    ? falla(
        `${detalle}; revisar la clave o el modelo de ${rechazadas.join(", ")}`,
      )
    : bien(detalle);
}

/** Qué se mira de cada función, además de que tenga sus variables. */
const COMPROBAR = {
  base: async ({ sql }) => {
    const [r] = await sql(
      `select count(*)::int total, count(*) filter (where finished_at is null and rolled_back_at is null)::int medias from _prisma_migrations`,
    );
    return r.medias
      ? falla(`${r.medias} cambios de la base quedaron a medias`)
      : bien(`${r.total} cambios de la base aplicados`);
  },
  facturacion: async ({ entorno, ambiente, leerArchivo }) => {
    const prueba = entorno.FISCAL_LOCAL_TESTING === "true";
    const emite = !prueba && entorno.FISCAL_PRODUCTION_ISSUANCE === "enabled";
    if (ambiente === "produccion" && !emite)
      return falla("PRODUCCIÓN no está emitiendo facturas reales");
    if (ambiente === "test" && !prueba)
      return falla("TEST está apuntando a la ARCA real");
    const clave =
      entorno.FISCAL_VAULT_KEY ??
      (entorno.FISCAL_VAULT_KEY_FILE
        ? leerArchivo(entorno.FISCAL_VAULT_KEY_FILE)
        : "");
    if (!/^[a-f0-9]{64}$/i.test(clave.trim()))
      return falla("no se puede leer la clave que protege los certificados");
    return bien(emite ? "real" : "de prueba");
  },
  arca: async ({ arca, ambiente }) => {
    const caidos = await arca(ambiente);
    return caidos.length
      ? falla(`no responde: ${caidos.join(", ")}`)
      : bien("");
  },
  autorizacion: async ({ sql, ambiente }) => {
    const filas = await sql(
      `select 1 from "FiscalProvider" p join "FiscalProviderCertificate" c on c."providerId"=p.id where p.current and p."suspendedAt" is null and p.environment='${ambiente === "produccion" ? "PRODUCTION" : "HOMOLOGATION"}' and c.status='ACTIVE' and c."expiresAt">now()`,
    );
    return filas.length ? bien("") : falta("falta el certificado del sistema");
  },
  padron: async ({ sql }) => {
    const [r] = await sql(
      `select (select count(*) from "PlatformPadronCredential" where certificate is not null and "expiresAt">now())::int + (select count(*) from "FiscalProviderCertificate" where status='ACTIVE' and "expiresAt">now())::int n`,
    );
    return r.n ? bien("") : falta("no hay ningún certificado para consultar");
  },
  "mercado-pago": async ({ entorno, ambiente, pedir }) => {
    const vueltas = SITIOS[ambiente].gestion.map(
      (s) => `${s}/mercado-pago/vuelta`,
    );
    if (!vueltas.includes(entorno.MP_REDIRECT_URI.trim()))
      return falla("la dirección de vuelta no es la de este ambiente");
    const r = await pedir("https://api.mercadopago.com/sites");
    return r.status === 200 ? bien("") : falla("Mercado Pago no responde");
  },
  // Las cuentas las conecta cada empresa: acá sólo se mira que el servidor
  // acepte las que corresponden, reales en producción y de prueba en test.
  "modo-y-payway": async ({ entorno, ambiente, pedir }) => {
    const reales = entorno.COBROS_ONLINE_REALES?.trim() === "on";
    if (ambiente === "test" && reales)
      return falla("TEST está aceptando cuentas reales");
    if (ambiente === "produccion" && !reales)
      return falta("sólo acepta cuentas de prueba");
    const r = await pedir(
      `https://merchants.${reales ? "" : "preprod."}playdigital.com.ar/v2/payment-requests/.well-known/jwks.json`,
    ).catch(() => ({ status: 0 }));
    // Que MODO esté caído no frena una publicación.
    return bien(r.status === 200 ? "" : "sin comprobar: MODO no contestó");
  },
  "sitio-del-catalogo": async ({ entorno, ambiente }) =>
    entorno.CATALOGO_ORIGIN.replace(/\/+$/, "") === SITIOS[ambiente].catalogo
      ? bien("")
      : falla("los links apuntan a otro sitio"),
  correo: async ({ entorno, conectar }) =>
    (await conectar(entorno.SMTP_HOST.trim(), Number(entorno.SMTP_PORT || 465)))
      ? bien("")
      : falla("el servidor de correo no responde"),
  "ia-chat": (c) => preguntarIa(c, "CHAT_IA_"),
  "ia-fotos": (c) => preguntarIa(c, "VISION_IA_"),
  "base-de-productos": async ({ externo, entorno }) => {
    if (entorno.EXTERNAL_CATALOG_ENABLED !== "true") return falta("apagada");
    const [r] = await externo(
      entorno.EXTERNAL_CATALOG_DATABASE_URL,
      `select (select count(*) from reference_catalog.product where eligible)::int productos, (select count(*) from reference_catalog.medicine_photo)::int fotos, (select count(*) from reference_catalog.medicine_fallback)::int respaldo, (select count(*) from beauty_odbl.product where eligible)::int belleza`,
    );
    const vacias = Object.keys(r).filter((k) => !r[k]);
    return vacias.length
      ? falla(`sin datos: ${vacias.join(", ")}`)
      : bien(`${r.productos} productos y ${r.fotos} fotos`);
  },
  aportes: async ({ externo, entorno, ambiente }) => {
    if (entorno.CATALOG_APORTES_AMBIENTE !== ambiente)
      return falla("aporta con el nombre de otro ambiente");
    await externo(entorno.CATALOG_APORTES_DATABASE_URL, "select 1");
    return bien("");
  },
  precios: async ({ sql, ahora }) => {
    const [r] = await sql(
      `select (select count(*) from "MedicineCatalogItem")::int medicamentos, (select max("startedAt") from "PriceRefreshRun" where status='SUCCEEDED') ultima`,
    );
    if (!r.medicamentos) return falla("no hay medicamentos cargados");
    if (!r.ultima || ahora - new Date(r.ultima).getTime() > 26 * HORA)
      return falla("hace más de un día que no se actualizan los precios");
    return bien(`${r.medicamentos} medicamentos, precios al día`);
  },
  // Google contesta 403 si no conoce el identificador o el sitio (SISTEMA-216).
  google: async ({ entorno, pedir, ambiente }) => {
    const sitio = SITIOS[ambiente].catalogo;
    const consulta = new URLSearchParams({
      client_id: entorno.GOOGLE_CLIENT_ID.trim(),
      ux_mode: "popup",
      ui_mode: "card",
      as: "control",
      channel_id: "0".repeat(64),
      origin: sitio,
    });
    const r = await pedir(
      `https://accounts.google.com/gsi/select?${consulta}`,
      {
        headers: {
          referer: `${sitio}/`,
          // Con un navegador a medias contesta 403 aunque el sitio esté bien.
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140 Safari/537.36",
        },
      },
    );
    // Una demora o un cambio de Google no frenan una publicación.
    return [400, 401, 403].includes(r.status)
      ? falla(`Google no acepta ${sitio}: sumarlo en Orígenes autorizados`)
      : bien(r.status === 200 ? "" : "sin comprobar: Google no contestó");
  },
  mapa: async ({ entorno, pedir }) => {
    const [mapa, calles] = await Promise.all([
      pedir(
        `${entorno.NOMINATIM_URL?.trim() || "https://nominatim.openstreetmap.org"}/status`,
      ),
      pedir(
        `${entorno.GEOREF_URL?.trim() || "https://apis.datos.gob.ar/georef/api"}/provincias?max=1`,
      ),
    ]);
    const caidos = [
      mapa.status !== 200 && "mapa",
      calles.status !== 200 && "calles",
    ].filter(Boolean);
    return caidos.length
      ? falla(`no responde: ${caidos.join(", ")}`)
      : bien("");
  },
};

async function evaluar(contexto) {
  const { entorno } = contexto;
  return Promise.all(
    FUNCIONES.filter(({ enElWorker }) => !enElWorker).map(
      async ({ id, nombre, necesita, falta: como }) => {
        const vacias = necesita.filter((v) => !entorno[v]?.trim());
        let resultado;
        if (vacias.length)
          // Una cuenta de afuera que nunca se cargó falta; lo demás está roto.
          resultado = como
            ? falta(`sin cargar: ${vacias.join(", ")}`)
            : falla(`sin cargar: ${vacias.join(", ")}`);
        else
          try {
            resultado = (await COMPROBAR[id]?.(contexto)) ?? bien("");
          } catch (error) {
            // El mensaje podría traer una dirección con su clave: sólo el código.
            resultado =
              error?.meta?.code === "42P01"
                ? falta("esta versión todavía no la tiene")
                : falla(
                    `no se pudo comprobar (${error?.meta?.code ?? error?.code ?? error?.name ?? "error"})`,
                  );
          }
        return {
          id,
          nombre,
          ...resultado,
          ...(resultado.estado === "FALTA" && como ? { como } : {}),
        };
      },
    ),
  );
}

/** Adentro del contenedor: con la base, la red y los archivos de verdad. */
async function principal(ambiente) {
  const { PrismaClient } = require("@prisma/client");
  const net = require("node:net");
  const https = require("node:https");
  const base = new PrismaClient();
  const resultados = await evaluar({
    ambiente,
    entorno: process.env,
    ahora: Date.now(),
    leerArchivo: (ruta) => require("node:fs").readFileSync(ruta, "utf8"),
    sql: (consulta) => base.$queryRawUnsafe(consulta),
    externo: async (direccion, consulta) => {
      const url = new URL(direccion);
      url.searchParams.set("connection_limit", "1");
      const cliente = new PrismaClient({ datasourceUrl: url.toString() });
      try {
        return await cliente.$queryRawUnsafe(consulta);
      } finally {
        await cliente.$disconnect();
      }
    },
    pedir: (url, opciones = {}) =>
      fetch(url, {
        ...opciones,
        headers: { "user-agent": "Mozilla/5.0", ...opciones.headers },
        signal: AbortSignal.timeout(25_000),
      }),
    conectar: (host, puerto) =>
      new Promise((listo) => {
        const s = net.connect({ host, port: puerto, timeout: 8000 });
        const fin = (ok) => (s.destroy(), listo(ok));
        s.on("connect", () => fin(true));
        s.on("error", () => fin(false));
        s.on("timeout", () => fin(false));
      }),
    // Con los cifrados de arca-production-transport.ts: con los de Node, ARCA falla.
    arca: async (cual) => {
      const sitios =
        cual === "produccion"
          ? [
              ["acceso", "https://wsaa.afip.gov.ar/ws/services/LoginCms?wsdl"],
              [
                "facturas",
                "https://servicios1.afip.gov.ar/wsfev1/service.asmx?wsdl",
              ],
            ]
          : [
              [
                "acceso",
                "https://wsaahomo.afip.gov.ar/ws/services/LoginCms?wsdl",
              ],
              [
                "facturas",
                "https://wswhomo.afip.gov.ar/wsfev1/service.asmx?wsdl",
              ],
            ];
      const responde = await Promise.all(
        sitios.map(
          ([, url]) =>
            new Promise((listo) => {
              const r = https.get(
                url,
                { ciphers: "ECDHE+AESGCM:ECDHE+CHACHA20", timeout: 15_000 },
                (respuesta) => {
                  respuesta.resume();
                  listo(respuesta.statusCode === 200);
                },
              );
              r.on("error", () => listo(false));
              r.on("timeout", () => (r.destroy(), listo(false)));
            }),
        ),
      );
      return sitios.filter((_, i) => !responde[i]).map(([nombre]) => nombre);
    },
  });
  await base.$disconnect();
  console.log(`SONDA ${JSON.stringify(resultados)}`);
  process.exit(0);
}

module.exports = { FUNCIONES, SITIOS, evaluar, principal };
