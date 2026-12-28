// Entorno descartable para mirar la gestión y el catálogo de verdad
// (SISTEMA-194): base temporal en Docker con historial en cada pantalla, la API
// compilada y las dos webs compiladas, cada una con la API en su mismo origen.
// Queda andando hasta cortarlo (Ctrl+C) y al salir borra todo lo que levantó.
//
//   pnpm --filter @gestion/api build
//   node scripts/fluidez/entorno.mjs [--productos 600] [--sin-compilar] [--todo] [--factura-real]
//
// --todo prende en las dos empresas los módulos que habilita la plataforma
// (puntos, juegos, IA, Mercado Pago, catálogo y preventa) y, en la pañalera, la
// pantalla única de Pedidos.
//
// ARCA está simulada: nada sale hacia la de verdad. Se maneja en
// http://127.0.0.1:3012 (autorizar, crear puntos, caída…): ver arca-simulada.cjs.
// Factura en modo prueba, como la PC y preproducción; con --factura-real, como
// producción.
//
// Gestión http://127.0.0.1:4180 · Catálogo http://127.0.0.1:4181/prueba-central
// Usuarios (clave: la constante CLAVE de este archivo):
//   duenio@fluidez.local      farmacia con datos y varias páginas en cada listado
//   panalera@fluidez.local    pañalera recién creada, sin nada cargado
//   veterinaria@fluidez.local veterinaria con mascotas e historia clínica
//   optica@fluidez.local      óptica recién creada, sin nada cargado
//   comercio@fluidez.local    comercio general recién creado, sin nada cargado
//   plataforma@fluidez.local  panel de plataforma
//   portal@fluidez.local      cliente del catálogo
//
// Demoras y cortes a pedido, para ver qué pasa mientras la red tarda:
//   curl "http://127.0.0.1:4180/__control?demora=400&fallar=503&ruta=/catalog/"
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  createReadStream,
  existsSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { createServer, request } from "node:http";
import { createRequire } from "node:module";
import { createConnection } from "node:net";
import { extname, join, resolve } from "node:path";

export const CLAVE = "clave-de-la-prueba-de-fluidez-1234";
export const PUERTO_WEB = 4180;
export const PUERTO_CATALOGO = 4181;
const PUERTO_BASE = 5441;
const PUERTO_API = 3011;
const PUERTO_ARCA = 3012;
const CONTENEDOR = "titileos-db";
const raiz = resolve(import.meta.dirname, "../..");
const apiDir = join(raiz, "apps/api");
const salida = join(raiz, ".cache/titileos");
const URL_BASE = `postgresql://postgres:fluidez@127.0.0.1:${PUERTO_BASE}/gestion_dev?schema=public`;
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const pedirDeApi = createRequire(join(apiDir, "package.json"));

const i = process.argv.indexOf("--productos");
const PRODUCTOS = i >= 0 ? Number(process.argv[i + 1]) : 600;

function correr(comando, args, opciones = {}) {
  const r = spawnSync(comando, args, {
    stdio: "pipe",
    encoding: "utf8",
    windowsHide: true,
    ...opciones,
  });
  if (r.status !== 0)
    throw new Error(
      `${comando} ${args[0]}\n${r.stdout}\n${r.stderr}`.slice(-3000),
    );
  return r.stdout;
}
const puertoAbierto = (puerto) =>
  new Promise((r) => {
    const s = createConnection(puerto, "127.0.0.1");
    s.on("connect", () => (s.destroy(), r(true)));
    s.on("error", () => r(false));
  });
async function esperarPuerto(puerto) {
  for (let n = 0; n < 180; n++) {
    if (await puertoAbierto(puerto)) return;
    await dormir(500);
  }
  throw new Error(`No respondió el puerto ${puerto}`);
}

async function prepararBase() {
  spawnSync("wsl.exe", ["docker", "rm", "-f", "-v", CONTENEDOR]);
  correr("wsl.exe", [
    ..."docker run -d --rm --memory=700m --name".split(" "),
    CONTENEDOR,
    ..."-e POSTGRES_PASSWORD=fluidez -e POSTGRES_DB=gestion_dev -p".split(" "),
    `127.0.0.1:${PUERTO_BASE}:5432`,
    "postgres:18",
  ]);
  await esperarPuerto(PUERTO_BASE);
  for (let n = 0; n < 60; n++) {
    const listo = spawnSync("wsl.exe", [
      "docker",
      "exec",
      CONTENEDOR,
      "pg_isready",
      "-U",
      "postgres",
    ]);
    if (listo.status === 0) break;
    await dormir(500);
  }
  await dormir(1500);
  const env = { ...process.env, DATABASE_URL: URL_BASE };
  correr(
    process.execPath,
    [pedirDeApi.resolve("prisma/build/index.js"), "migrate", "deploy"],
    { cwd: apiDir, env },
  );
  correr(
    process.execPath,
    [pedirDeApi.resolve("ts-node/dist/bin.js"), "prisma/seed.ts"],
    {
      cwd: apiDir,
      env: {
        ...env,
        SEED_OWNER_EMAIL: "duenio@fluidez.local",
        SEED_OWNER_PASSWORD: CLAVE,
      },
    },
  );
  const leer = (n) => readFileSync(join(import.meta.dirname, n), "utf8");
  correr(
    "wsl.exe",
    [
      ..."docker exec -i".split(" "),
      CONTENEDOR,
      ..."psql -q -U postgres -d gestion_dev".split(" "),
      ...[
        "-v",
        `productos=${PRODUCTOS}`,
        "-v",
        `lotes=${Math.ceil(PRODUCTOS / 2)}`,
      ],
      ...["-v", "clientes=60", "-v", "unificados=false"],
    ],
    {
      input: ["sembrar.sql", "datos-visuales.sql", "historial.sql"]
        .map(leer)
        .join("\n"),
    },
  );
  // Una pañalera nueva, creada como lo hace el panel, y las otras cuentas.
  correr(
    process.execPath,
    [join(import.meta.dirname, "crear-cuentas.cjs"), apiDir, CLAVE],
    { cwd: apiDir, env },
  );
  if (process.argv.includes("--todo"))
    correr(
      "wsl.exe",
      `docker exec -i ${CONTENEDOR} psql -q -U postgres -d gestion_dev`.split(
        " ",
      ),
      { input: readFileSync(join(import.meta.dirname, "todo.sql"), "utf8") },
    );
}

const procesos = [];
const control = { demora: 0, fallar: 0, ruta: "", cortar: false };
const TIPOS = {
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
};
function servir(carpeta, puerto) {
  return new Promise((listo) => {
    const servidor = createServer((req, res) => {
      const direccion = new URL(req.url, "http://x");
      if (direccion.pathname === "/__control") {
        const p = direccion.searchParams;
        control.demora = Number(p.get("demora") ?? 0);
        control.fallar = Number(p.get("fallar") ?? 0);
        control.ruta = p.get("ruta") ?? "";
        control.cortar = p.has("cortar");
        res.writeHead(200, { "access-control-allow-origin": "*" });
        return res.end(JSON.stringify(control));
      }
      if (req.url.startsWith("/api/")) {
        const toca = req.url.includes(control.ruta);
        if (toca && control.cortar) return req.socket.destroy();
        if (toca && control.fallar) {
          res.writeHead(control.fallar, { "content-type": "application/json" });
          return res.end('{"message":"Falla de prueba"}');
        }
        const p = request(
          {
            host: "127.0.0.1",
            port: PUERTO_API,
            path: req.url,
            method: req.method,
            // Como nginx: sin esto la API no deja cargar un certificado.
            headers: { ...req.headers, "x-forwarded-proto": "https" },
          },
          (r) => {
            const responder = () => (
              res.writeHead(r.statusCode, r.headers),
              r.pipe(res)
            );
            if (toca && control.demora) setTimeout(responder, control.demora);
            else responder();
          },
        );
        p.on("error", () => (res.writeHead(502), res.end()));
        return req.pipe(p);
      }
      let archivo = join(carpeta, decodeURIComponent(direccion.pathname));
      if (
        !archivo.startsWith(carpeta) ||
        !existsSync(archivo) ||
        statSync(archivo).isDirectory()
      )
        archivo = join(carpeta, "index.html");
      res.writeHead(200, {
        "content-type": TIPOS[extname(archivo)] ?? "application/octet-stream",
      });
      createReadStream(archivo).pipe(res);
    });
    servidor.listen(puerto, "127.0.0.1", () => listo(servidor));
  });
}

export function compilar(app, carpeta, env) {
  correr(
    process.execPath,
    [
      join(raiz, "apps", app, "node_modules/vite/bin/vite.js"),
      "build",
      "--outDir",
      carpeta,
      "--emptyOutDir",
    ],
    { cwd: join(raiz, "apps", app), env: { ...process.env, ...env } },
  );
  // Sin service worker: se mira la app, no la copia guardada.
  for (const f of ["sw.js", "sw.js.map"])
    rmSync(join(carpeta, f), { force: true });
}

let terminado = false;
function terminar(codigo = 0) {
  if (terminado) return;
  terminado = true;
  for (const p of procesos)
    try {
      execFileSync("taskkill", ["/PID", String(p.pid), "/T", "/F"], {
        stdio: "ignore",
      });
    } catch {}
  spawnSync("wsl.exe", ["docker", "rm", "-f", "-v", CONTENEDOR], {
    stdio: "ignore",
  });
  process.exit(codigo);
}

for (const puerto of [
  PUERTO_BASE,
  PUERTO_API,
  PUERTO_ARCA,
  PUERTO_WEB,
  PUERTO_CATALOGO,
])
  if (await puertoAbierto(puerto)) {
    console.error("Puerto de prueba ocupado", puerto);
    process.exit(1);
  }
process.on("SIGINT", () => terminar());
process.on("SIGTERM", () => terminar());
try {
  // WSL se apaga solo si no queda ninguna sesión abierta.
  procesos.push(
    spawn("wsl.exe", ["-e", "sleep", "infinity"], {
      stdio: "ignore",
      windowsHide: true,
    }),
  );
  const web = join(salida, "web");
  const catalogo = join(salida, "catalogo");
  if (!process.argv.includes("--sin-compilar")) {
    console.log("Compilando las dos webs…");
    compilar("web", web, {
      VITE_API_URL: `http://127.0.0.1:${PUERTO_WEB}/api/v1`,
      VITE_CATALOGO_URL: `http://127.0.0.1:${PUERTO_CATALOGO}`,
    });
    compilar("catalogo", catalogo, {
      VITE_API_URL: `http://127.0.0.1:${PUERTO_CATALOGO}/api/v1`,
    });
  }
  console.log("Preparando la base…");
  await prepararBase();
  const main = join(apiDir, "dist/src/main.js");
  if (!existsSync(main))
    throw new Error("Falta compilar la API: pnpm --filter @gestion/api build");
  const arca = join(import.meta.dirname, "arca-simulada.cjs");
  const real = process.argv.includes("--factura-real");
  procesos.push(
    spawn(process.execPath, ["--require", arca, main], {
      cwd: apiDir,
      stdio: "ignore",
      windowsHide: true,
      env: {
        ...process.env,
        NODE_ENV: "production",
        HOST: "127.0.0.1",
        PORT: String(PUERTO_API),
        DATABASE_URL: URL_BASE,
        JWT_ACCESS_SECRET:
          "prueba-de-fluidez-con-una-clave-bastante-larga-1234",
        // Sólo de esta base de prueba: sin ella no se puede dar de alta el
        // código de la plataforma ni cargar un certificado.
        FISCAL_VAULT_KEY: "0123456789abcdef".repeat(4),
        ARCA_SIMULADA_PUERTO: String(PUERTO_ARCA),
        FISCAL_LOCAL_TESTING: String(!real),
        FISCAL_PRODUCTION_ISSUANCE: real ? "enabled" : "",
        FISCAL_RECOVERY_VERIFIED: real ? "yes" : "",
        CORS_ORIGIN: `http://127.0.0.1:${PUERTO_WEB}`,
        CATALOGO_ORIGIN: `http://127.0.0.1:${PUERTO_CATALOGO}`,
      },
    }),
  );
  await esperarPuerto(PUERTO_API);
  await servir(web, PUERTO_WEB);
  await servir(catalogo, PUERTO_CATALOGO);
  console.log("LISTO");
} catch (error) {
  console.error(error);
  terminar(1);
}
