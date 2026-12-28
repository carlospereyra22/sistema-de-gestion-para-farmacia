// Sube las dos webs de test a Netlify (SISTEMA-215). La clave abre toda la cuenta, también
// producción: por eso los sitios son una lista cerrada y la carpeta tiene que apuntar a /preprod/.
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const API = "https://api.netlify.com/api/v1";
const SIN_CLAVE = 3;
const SITIOS = [
  {
    nombre: "preprod-sistema-de-gestion",
    carpeta: "SUBIR-A-NETLIFY-PREPROD",
    reenvio: /^\/api\/v1\/\* https:\/\/[^/\s]+\/preprod\/api\/v1\/:splat 200!$/,
    prueba: "/api/v1/health",
  },
  {
    nombre: "preprod-catalogo-sistema-de-gestion",
    carpeta: "SUBIR-A-NETLIFY-CATALOGO-PREPROD",
    reenvio:
      /^\/api\/v1\/catalogo\/\* https:\/\/[^/\s]+\/preprod\/api\/v1\/catalogo\/:splat 200!$/,
    prueba: "/api/v1/catalogo/negocio-que-no-existe",
  },
];

const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));

function leerClave(archivo) {
  if (!fs.existsSync(archivo)) return null;
  return fs.readFileSync(archivo, "utf8").replace(/[\s\uFEFF]/g, "") || null;
}

function leerCarpeta(raiz) {
  const archivos = new Map();
  for (const item of fs.readdirSync(raiz, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (item.isDirectory()) continue;
    const completo = path.join(item.parentPath, item.name);
    if (!item.isFile()) throw new Error(`Enlace inesperado: ${completo}`);
    if (/^\.env|\.(key|pem|dump)$/i.test(item.name))
      throw new Error(`Archivo privado en la web: ${item.name}`);
    const ruta = "/" + path.relative(raiz, completo).split(path.sep).join("/");
    const huella = crypto
      .createHash("sha1")
      .update(fs.readFileSync(completo))
      .digest("hex");
    archivos.set(ruta, { completo, huella });
  }
  return archivos;
}

/** La carpeta tiene que ser la de este sitio y reenviar sólo a la API de test. */
function comprobarCarpeta(raiz, sitio) {
  const reglas = path.join(raiz, "_redirects");
  if (!fs.existsSync(path.join(raiz, "index.html")) || !fs.existsSync(reglas))
    throw new Error(`Falta la carpeta preparada ${sitio.carpeta}.`);
  const externas = fs
    .readFileSync(reglas, "utf8")
    .split(/\r?\n/)
    .map((linea) => linea.trim())
    .filter((linea) => /https?:/.test(linea));
  if (externas.length !== 1 || !sitio.reenvio.test(externas[0]))
    throw new Error(
      `${sitio.carpeta} no apunta a la API de test: no se sube a ${sitio.nombre}.`,
    );
}

function crearCliente({ clave, pedir = fetch, pausa = esperar }) {
  return async function llamar(metodo, ruta, { json, archivo } = {}) {
    for (let intento = 1; ; intento += 1) {
      let respuesta;
      let motivo;
      try {
        respuesta = await pedir(API + ruta, {
          method: metodo,
          headers: {
            Authorization: `Bearer ${clave}`,
            ...(json && { "Content-Type": "application/json" }),
            ...(archivo && { "Content-Type": "application/octet-stream" }),
          },
          body: json ? JSON.stringify(json) : archivo,
          signal: AbortSignal.timeout(180_000),
        });
        if (respuesta.ok) return await respuesta.json();
        motivo = `respondió ${respuesta.status}`;
      } catch (error) {
        motivo = `no respondió (${error.name})`;
      }
      if (respuesta?.status === 401 || respuesta?.status === 403)
        throw new Error(
          "Netlify rechazó la clave: puede estar vencida o borrada.",
        );
      const pasajero =
        !respuesta || respuesta.status === 429 || respuesta.status >= 500;
      if (!pasajero || intento === 4) throw new Error(`Netlify ${motivo}.`);
      await pausa(intento * 2000);
    }
  };
}

async function subirArchivos(llamar, publicacion, archivos) {
  const porHuella = new Map();
  for (const [ruta, dato] of archivos)
    if (!porHuella.has(dato.huella))
      porHuella.set(dato.huella, { ruta, ...dato });
  const cola = publicacion.required.map((huella) => porHuella.get(huella));
  if (cola.includes(undefined))
    throw new Error("Netlify pidió un archivo que no está en la carpeta.");
  const total = cola.length;
  const trabajar = async () => {
    for (let dato = cola.shift(); dato; dato = cola.shift()) {
      const ruta = dato.ruta.split("/").map(encodeURIComponent).join("/");
      await llamar("PUT", `/deploys/${publicacion.id}/files${ruta}`, {
        archivo: fs.readFileSync(dato.completo),
      });
    }
  };
  await Promise.all([trabajar(), trabajar(), trabajar(), trabajar()]);
  return total;
}

/** Que el sitio muestre la versión subida y que llegue a la API de test. */
async function comprobarSitio(
  direccion,
  raiz,
  sitio,
  { pedir = fetch, pausa = esperar } = {},
) {
  const esperados =
    fs
      .readFileSync(path.join(raiz, "index.html"), "utf8")
      .match(/\/assets\/[\w.-]+/g) ?? [];
  if (!esperados.length)
    throw new Error(`El index.html de ${sitio.carpeta} no tiene archivos.`);
  let motivo = "";
  for (let intento = 1; intento <= 10; intento += 1) {
    if (intento > 1) await pausa(3000);
    try {
      const opciones = () => ({ signal: AbortSignal.timeout(20_000) });
      const pagina = await (await pedir(direccion + "/", opciones())).text();
      if (!esperados.every((ruta) => pagina.includes(ruta))) {
        motivo = "sigue mostrando la versión anterior";
        continue;
      }
      const api = await pedir(direccion + sitio.prueba, opciones());
      const tipo = api.headers.get("content-type") ?? "";
      if (api.status < 500 && tipo.includes("application/json")) return;
      motivo = `no llega a la API de test (${api.status})`;
    } catch (error) {
      motivo = `no responde (${error.name})`;
    }
  }
  throw new Error(`${sitio.nombre} ${motivo}.`);
}

async function subirSitio(sitio, raiz, opciones) {
  const { titulo, borrador = false, pausa = esperar } = opciones;
  comprobarCarpeta(raiz, sitio);
  const archivos = leerCarpeta(raiz);
  const llamar = crearCliente(opciones);
  const destino = await llamar("GET", `/sites/${sitio.nombre}.netlify.app`);
  if (destino.name !== sitio.nombre)
    throw new Error(`Netlify devolvió otro sitio en lugar de ${sitio.nombre}.`);
  let publicacion = await llamar(
    "POST",
    `/sites/${destino.id}/deploys?title=${encodeURIComponent(titulo)}`,
    {
      json: {
        draft: borrador,
        files: Object.fromEntries(
          [...archivos].map(([ruta, { huella }]) => [ruta, huella]),
        ),
      },
    },
  );
  const nuevos = await subirArchivos(llamar, publicacion, archivos);
  for (let vuelta = 0; publicacion.state !== "ready"; vuelta += 1) {
    if (publicacion.state === "error" || vuelta === 60)
      throw new Error(
        `Netlify no terminó de publicar ${sitio.nombre} (${publicacion.state}).`,
      );
    await pausa(2000);
    publicacion = await llamar("GET", `/deploys/${publicacion.id}`);
  }
  const direccion = borrador
    ? publicacion.deploy_ssl_url
    : `https://${sitio.nombre}.netlify.app`;
  await comprobarSitio(direccion, raiz, sitio, opciones);
  return { direccion, nuevos, total: archivos.size };
}

async function principal(argumentos) {
  const valor = (nombre) =>
    argumentos
      .find((argumento) => argumento.startsWith(`--${nombre}=`))
      ?.slice(nombre.length + 3);
  const clave = leerClave(
    process.env.GESTION_NETLIFY_TOKEN_FILE ||
      path.join(os.homedir(), ".ssh", "netlify-token.txt"),
  );
  if (!clave) return SIN_CLAVE;
  const proyecto = path.resolve(__dirname, "..", "..");
  let fallas = 0;
  for (const sitio of SITIOS) {
    try {
      const { direccion, nuevos, total } = await subirSitio(
        sitio,
        path.join(proyecto, sitio.carpeta),
        {
          clave,
          titulo: valor("titulo") ?? "Subida a test",
          borrador: argumentos.includes("--borrador"),
        },
      );
      console.log(`NETLIFY OK: ${direccion} (${nuevos} de ${total} nuevos)`);
    } catch (error) {
      fallas += 1;
      console.log(`NETLIFY FALLO: ${sitio.nombre}: ${error.message}`);
    }
  }
  return fallas ? 1 : 0;
}

if (require.main === module)
  principal(process.argv.slice(2)).then((codigo) => {
    process.exitCode = codigo;
  });

module.exports = {
  SITIOS,
  comprobarCarpeta,
  comprobarSitio,
  leerClave,
  leerCarpeta,
  subirSitio,
};
