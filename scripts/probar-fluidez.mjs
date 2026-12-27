// Prueba de fluidez (SISTEMA-180): la gestión tiene que responder igual con 10
// productos que con 60.000 (pedido del usuario: "esto no puede pasar otra vez").
//
// Arma todo sola y lo apaga al terminar:
//   1. Una base PostgreSQL temporal en Docker (WSL), con migraciones, el seed
//      (usuario inventado) y scripts/fluidez/sembrar.sql.
//   2. La API compilada (apps/api/dist) contra esa base.
//   3. La web compilada en .cache/fluidez/web, servida con la API en el mismo
//      origen.
//   4. Edge sin ventana: entra, recorre cada pantalla del menú y escribe en los
//      buscadores de Productos y Ventas. Por pantalla anota cuánto tarda en
//      quedar lista, los congelamientos (tareas largas del navegador), los MB
//      bajados y la memoria.
// Falla si una pantalla se congela más de TOPE_CONGELAMIENTO_MS o tarda más de
// TOPE_PANTALLA_MS. Con --comparar corre primero con 10 productos y después
// con los grandes, y marca lo que empeora con el volumen.
//
// Requisitos: Docker andando en WSL (Iniciar Gestion - Docker.cmd lo deja
// listo) y la API compilada: pnpm --filter @gestion/api build
// Uso, desde la raíz:
//   node scripts/probar-fluidez.mjs [--productos 60000] [--clientes 3000]
//        [--comparar] [--sin-compilar] [--reingreso] [--vueltas 25] [--latencia-inicial 250] [--reinicio]
//        [--visual --finanzas-inicial] [--inventario-inicial] [--diagnosticar-copia] [--memoria-base 768]
//   node scripts/probar-fluidez.mjs --solo-ficha  (IndexedDB real sin API ni Docker)
// Resultado: .cache/fluidez/<fecha>.json y la tabla en la consola.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { freemem } from "node:os";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { createServer, request } from "node:http";
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { extname, join, resolve } from "node:path";
import { createConnection } from "node:net";

const visual = process.argv.includes("--visual");
const unificados = process.argv.includes("--unificados");
const raiz = resolve(import.meta.dirname, "..");
const apiDir = join(raiz, "apps/api");
const webDir = join(raiz, "apps/web");
const salida = join(raiz, ".cache/fluidez");
const webCompilada = join(salida, "web");
mkdirSync(salida, { recursive: true });

const argumento = (nombre, porDefecto) => {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? Number(process.argv[i + 1]) : porDefecto;
};
const PRODUCTOS = argumento("productos", 60000);
const CLIENTES = argumento("clientes", 3000);
// Sólo el PostgreSQL descartable. Nunca se altera la configuración de WSL.
const memoriaBase = argumento("memoria-base", 0);
if (!Number.isSafeInteger(memoriaBase) || memoriaBase < 0)
  throw new Error("Indicá la memoria de la base de prueba en MiB enteros.");
const COMPARAR = process.argv.includes("--comparar");
const SIN_COMPILAR = process.argv.includes("--sin-compilar");
// --perfil "Organización": graba qué funciones ocupan el navegador en ese paso
// (la web se compila sin minificar para ver los nombres). Con --perfil "*" se
// graban todos y se muestran los que se congelan.
const PERFIL = process.argv.includes("--perfil")
  ? process.argv[process.argv.indexOf("--perfil") + 1]
  : "";
const TOPE_CONGELAMIENTO_MS = 200;
const TOPE_PANTALLA_MS = 3000;

const PUERTO_BASE = 5440;
const PUERTO_API = 3010;
const PUERTO_WEB = 4180;
// Pedidos de segundo plano: la ficha y las copias de catálogo y stock.
const DE_FONDO =
  /\/catalog\/ficha\/|\/catalog\/products\/(partes|versiones)|\/inventory\/stock\/(partes|versiones)/;
/** Mientras mide "Después de entrar" cuenta también lo de fondo. */
let paraFondo = false;
const PUERTO_EDGE = 9240;
const CONTENEDOR = `fluidez-${process.pid}`;
const USUARIO = "duenio@fluidez.local";
const CLAVE = "clave-de-la-prueba-de-fluidez-1234";
const BASE_URL = `postgresql://postgres:fluidez@127.0.0.1:${PUERTO_BASE}/gestion_dev?schema=public`;

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const pedirDeApi = createRequire(join(apiDir, "package.json"));
const procesos = [];

function puertoAbierto(puerto) {
  return new Promise((r) => {
    const s = createConnection(puerto, "127.0.0.1");
    s.on("connect", () => (s.destroy(), r(true)));
    s.on("error", () => r(false));
  });
}
async function esperarPuerto(puerto, segundos = 60) {
  for (let i = 0; i < segundos * 2; i++) {
    if (await puertoAbierto(puerto)) return;
    await dormir(500);
  }
  throw new Error(`No respondió el puerto ${puerto}`);
}
function correr(comando, args, opciones = {}) {
  const r = spawnSync(comando, args, {
    stdio: "pipe",
    encoding: "utf8",
    windowsHide: true,
    ...opciones,
  });
  if (r.status !== 0)
    throw new Error(
      `${comando} ${args.join(" ")}\n${r.stdout}\n${r.stderr}`.slice(0, 3000),
    );
  return r.stdout;
}
function cortar(proc) {
  try {
    execFileSync("taskkill", ["/PID", String(proc.pid), "/T", "/F"], {
      stdio: "ignore",
    });
  } catch {}
}

// --- 1. Base temporal ---------------------------------------------------------
function estadoFinanzas() {
  // xmin cambia incluso si una actualización vuelve a escribir el mismo valor.
  const tablas = [
    "FinanzasConfig",
    "CategoriaMonotributo",
    "CuentaContable",
    "CuentaTesoreria",
    "MovimientoTesoreria",
    "AsientoContable",
  ];
  const sql = tablas
    .map(
      (t) =>
        `SELECT '${t}',count(*),coalesce(max(xmin::text::bigint),0) FROM "${t}"`,
    )
    .join(" UNION ALL ");
  return correr("wsl.exe", [
    "docker",
    "exec",
    CONTENEDOR,
    "psql",
    "-At",
    "-U",
    "postgres",
    "-d",
    "gestion_dev",
    "-c",
    sql,
  ]).trim();
}
let finanzasOriginal;
async function prepararBase(productos, clientes) {
  correr("wsl.exe", ["docker", "rm", "-f", "-v", CONTENEDOR]);
  correr("wsl.exe", [
    "docker",
    "run",
    "-d",
    "--rm",
    ...(memoriaBase
      ? ["--memory=" + memoriaBase + "m", "--memory-swap=" + memoriaBase + "m"]
      : []),
    "--name",
    CONTENEDOR,
    "-e",
    "POSTGRES_PASSWORD=fluidez",
    "-e",
    "POSTGRES_DB=gestion_dev",
    "-p",
    `127.0.0.1:${PUERTO_BASE}:5432`,
    "postgres:18",
  ]);
  await esperarPuerto(PUERTO_BASE);
  for (let i = 0; i < 60; i++) {
    if (
      spawnSync("wsl.exe", [
        "docker",
        "exec",
        CONTENEDOR,
        "pg_isready",
        "-U",
        "postgres",
      ]).status === 0
    )
      break;
    await dormir(500);
  }
  await dormir(1500);
  const env = { ...process.env, DATABASE_URL: BASE_URL };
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
        SEED_OWNER_EMAIL: USUARIO,
        SEED_OWNER_PASSWORD: CLAVE,
        SEED_ADMIN_EMAIL: "admin@fluidez.local",
        SEED_ADMIN_PASSWORD: CLAVE,
      },
    },
  );
  correr(
    "wsl.exe",
    [
      "docker",
      "exec",
      "-i",
      CONTENEDOR,
      "psql",
      "-q",
      "-U",
      "postgres",
      "-d",
      "gestion_dev",
      "-v",
      `productos=${productos}`,
      "-v",
      `lotes=${Math.min(20000, Math.ceil(productos / 3))}`,
      "-v",
      `clientes=${clientes}`,
      "-v",
      `unificados=${unificados}`,
    ],
    {
      input:
        readFileSync(join(raiz, "scripts/fluidez/sembrar.sql"), "utf8") +
        (visual
          ? "\n" +
            readFileSync(
              join(raiz, "scripts/fluidez/datos-visuales.sql"),
              "utf8",
            )
          : ""),
    },
  );
}

// --- 2 y 3. API y web -----------------------------------------------------------
async function levantarApi() {
  const main = join(apiDir, "dist/src/main.js");
  if (!existsSync(main))
    throw new Error("Falta compilar la API: pnpm --filter @gestion/api build");
  const api = spawn(process.execPath, [main], {
    cwd: apiDir,
    stdio: "ignore",
    windowsHide: true,
    env: {
      ...process.env,
      NODE_ENV: "production",
      HOST: "127.0.0.1",
      PORT: String(PUERTO_API),
      DATABASE_URL: BASE_URL,
      JWT_ACCESS_SECRET: "prueba-de-fluidez-con-una-clave-bastante-larga-1234",
      CORS_ORIGIN: `http://127.0.0.1:${PUERTO_WEB}`,
    },
  });
  procesos.push(api);
  await esperarPuerto(PUERTO_API, 90);
  return api;
}
function compilarWeb() {
  const marca = join(webCompilada, ".perfil");
  if (
    SIN_COMPILAR &&
    existsSync(marca) &&
    readFileSync(marca, "utf8") === (PERFIL ? "si" : "no")
  )
    return;
  console.log("Compilando la web…");
  try {
    correr(
      process.execPath,
      [
        join(webDir, "node_modules/vite/bin/vite.js"),
        "build",
        "--outDir",
        webCompilada,
        "--emptyOutDir",
        ...(PERFIL ? ["--minify", "false"] : []),
      ],
      {
        cwd: webDir,
        env: {
          ...process.env,
          VITE_API_URL: `http://127.0.0.1:${PUERTO_WEB}/api/v1`,
        },
      },
    );
  } catch (error) {
    // Sin minificar, el service worker rechaza archivos de más de 2 MiB; la
    // app queda escrita igual y la prueba no usa el service worker.
    if (!PERFIL || !existsSync(join(webCompilada, "index.html"))) throw error;
  }
  // Sin service worker: la prueba mide la app, no la caché.
  for (const archivo of ["sw.js", "sw.js.map"])
    rmSync(join(webCompilada, archivo), { force: true });
  // Una compilación vieja de la otra forma (minificada o no) no sirve.
  writeFileSync(join(webCompilada, ".perfil"), PERFIL ? "si" : "no");
}
const TIPOS = {
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
};
let retrasarResumen = false;
function servirWeb() {
  const servidor = createServer((req, res) => {
    if (req.url.startsWith("/api/")) {
      const p = request(
        {
          host: "127.0.0.1",
          port: PUERTO_API,
          path: req.url,
          method: req.method,
          headers: req.headers,
        },
        (r) => {
          const responder = () => {
            res.writeHead(r.statusCode, r.headers);
            r.pipe(res);
          };
          if (retrasarResumen && req.url.endsWith("/reports/summary"))
            setTimeout(responder, 900);
          else responder();
        },
      );
      p.on("error", () => (res.writeHead(502), res.end()));
      return req.pipe(p);
    }
    let archivo = join(webCompilada, decodeURIComponent(req.url.split("?")[0]));
    if (
      !archivo.startsWith(webCompilada) ||
      !existsSync(archivo) ||
      statSync(archivo).isDirectory()
    )
      archivo = join(webCompilada, "index.html");
    res.writeHead(200, {
      "content-type": TIPOS[extname(archivo)] ?? "application/octet-stream",
    });
    createReadStream(archivo).pipe(res);
  });
  return new Promise((r) =>
    servidor.listen(PUERTO_WEB, "127.0.0.1", () => r(servidor)),
  );
}

// --- 4. Navegador -------------------------------------------------------------
async function abrirNavegador(perfil) {
  const candidatos = [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  ];
  const ejecutable = candidatos.find((c) => existsSync(c));
  if (!ejecutable) throw new Error("No encontré Edge ni Chrome.");
  const navegador = spawn(
    ejecutable,
    [
      "--headless=new",
      `--remote-debugging-port=${PUERTO_EDGE}`,
      `--user-data-dir=${perfil}`,
      "--no-first-run",
      "--window-size=1600,1000",
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  procesos.push(navegador);
  let objetivo;
  for (let i = 0; i < 60 && !objetivo; i++) {
    try {
      objetivo = (
        await (await fetch(`http://127.0.0.1:${PUERTO_EDGE}/json`)).json()
      ).find((t) => t.type === "page");
    } catch {}
    if (!objetivo) await dormir(500);
  }
  const ws = new WebSocket(objetivo.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let siguiente = 0;
  const pendientes = new Map();
  const red = {
    enCurso: new Set(),
    bytes: 0,
    ultimo: Date.now(),
    pedidos: 0,
    lentos: [],
    // Los GET de las pantallas y el permiso, para medirlos de a uno al final.
    vistos: new Set(),
    autorizacion: "",
  };
  const inicios = new Map();
  // Todos los pedidos a la API (de la pantalla y de fondo), para ver qué
  // corría de fondo mientras una pantalla esperaba.
  const todos = new Map();
  red.historial = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pendientes.has(d.id)) {
      pendientes.get(d.id)[d.error ? "reject" : "resolve"](d.error ?? d.result);
      pendientes.delete(d.id);
      return;
    }
    const p = d.params;
    if (
      d.method === "Network.requestWillBeSent" &&
      p.request.url.includes("/api/v1/")
    )
      todos.set(p.requestId, {
        inicio: Date.now(),
        url: p.request.url,
        metodo: p.request.method,
      });
    if (
      (d.method === "Network.loadingFinished" ||
        d.method === "Network.loadingFailed") &&
      todos.has(p.requestId)
    ) {
      const pedido = todos.get(p.requestId);
      todos.delete(p.requestId);

      red.historial.push({
        ...pedido,
        fin: Date.now(),
        pantalla: red.enCurso.has(p.requestId),
      });
    }
    if (
      d.method === "Network.requestWillBeSent" &&
      p.request.url.includes("/api/v1/") &&
      // La ficha y las copias de la PC bajan en segundo plano (SISTEMA-180):
      // no son de la pantalla y se miden aparte en "Después de entrar".
      (paraFondo || !DE_FONDO.test(p.request.url))
    ) {
      red.enCurso.add(p.requestId);
      inicios.set(p.requestId, { t: Date.now(), url: p.request.url });
      if (p.request.method === "GET" && !paraFondo)
        red.vistos.add(p.request.url);
      const permiso = p.request.headers?.Authorization;
      if (permiso && !permiso.includes("sin-conexion"))
        red.autorizacion = permiso;
      red.pedidos++;
      red.ultimo = Date.now();
    }
    if (
      (d.method === "Network.loadingFinished" ||
        d.method === "Network.loadingFailed") &&
      red.enCurso.has(p.requestId)
    ) {
      red.enCurso.delete(p.requestId);
      red.ultimo = Date.now();
      const inicio = inicios.get(p.requestId);
      if (inicio)
        red.lentos.push({
          ms: Date.now() - inicio.t,
          url: new URL(inicio.url).pathname
            .replace(/^.*\/api\/v1/, "")
            .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ":id"),
        });
    }
    // Sólo los pedidos de la pantalla (o los de fondo, en su paso).
    if (d.method === "Network.loadingFinished" && inicios.has(p.requestId))
      red.bytes += p.encodedDataLength ?? 0;
    if (
      d.method === "Network.loadingFinished" ||
      d.method === "Network.loadingFailed"
    )
      inicios.delete(p.requestId);
  };
  const enviar = (method, params = {}) => {
    const id = ++siguiente;
    ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) =>
      pendientes.set(id, { resolve: res, reject: rej }),
    );
  };
  const evaluar = async (expresion) => {
    const r = await enviar("Runtime.evaluate", {
      expression: expresion,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails)
      throw new Error(
        r.exceptionDetails.exception?.description ?? "error en la página",
      );
    return r.result.value;
  };
  await enviar("Page.enable");
  await enviar("Network.enable");
  await enviar("Performance.enable");
  await enviar("Runtime.enable");
  await enviar("Page.addScriptToEvaluateOnNewDocument", {
    source: `window.__largas = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__largas.push(Math.round(e.duration)); }).observe({ type: "longtask", buffered: true });`,
  });
  return { ws, enviar, evaluar, red };
}

async function hastaQuieto(red, quieto = 1500, tope = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < tope) {
    if (red.enCurso.size === 0 && Date.now() - red.ultimo >= quieto) break;
    await dormir(100);
  }
}

async function medirPaso(nav, nombre, accion) {
  const { evaluar, enviar, red } = nav;
  const antes = await evaluar("window.__largas.length").catch(() => 0);
  red.bytes = 0;
  red.pedidos = 0;
  red.lentos = [];
  nav.respuestaMs = 0;
  const perfilar = PERFIL === "*" || (PERFIL && nombre === PERFIL);
  if (perfilar) {
    await enviar("Profiler.enable");
    await enviar("Profiler.setSamplingInterval", { interval: 200 });
    await enviar("Profiler.start");
  }
  const t0 = Date.now();
  const desdeHistorial = red.historial.length;
  // Medir también la PC que conduce la prueba. Una pausa del proceso
  // de Node cuenta en el tiempo de respuesta aunque Edge siga dibujando.
  const demora = monitorEventLoopDelay({ resolution: 50 });
  let libre = freemem();
  const medir = setInterval(() => {
    libre = Math.min(libre, freemem());
  }, 500);
  demora.enable();
  try {
    await accion();
    // La calma de la pantalla anterior no cuenta como tiempo de este paso.
    red.ultimo = Date.now();
    await hastaQuieto(red);
  } finally {
    clearInterval(medir);
    demora.disable();
  }
  const tFin = Date.now();
  const perfil = perfilar ? (await enviar("Profiler.stop")).profile : undefined;
  const ms = Math.max(0, Date.now() - t0 - 1500);
  const largas = await evaluar(`window.__largas.slice(${antes})`).catch(
    () => [],
  );
  if (
    perfil &&
    (PERFIL !== "*" || Math.max(0, ...largas) > TOPE_CONGELAMIENTO_MS)
  )
    mostrarPerfil(perfil, nombre);
  const { metrics } = await enviar("Performance.getMetrics");
  const consultas = red.historial
    .slice(desdeHistorial)
    .filter((h) => h.metodo === "GET" && h.inicio >= t0)
    .map((h) => h.url);
  return {
    paso: nombre,
    consultasRepetidas: consultas.length - new Set(consultas).size,
    libreMinimoMiB: Math.round(libre / 1048576),
    intervaloMaximoNodeMs: Math.round(demora.max / 1e6),
    ms,
    respuestaMs: nav.respuestaMs,
    pedidos: red.pedidos,
    mb: +(red.bytes / 1048576).toFixed(1),
    memoriaMb: Math.round(
      metrics.find((m) => m.name === "JSHeapUsedSize").value / 1048576,
    ),
    congelamientos: largas.length,
    mayorMs: Math.max(0, ...largas),
    pedidosLentos: red.lentos.sort((a, b) => b.ms - a.ms).slice(0, 8),
    // Lo que no era de la pantalla y corrió durante el paso.
    otrosAlMismoTiempo: red.historial
      .filter(
        (h, i) =>
          (i >= desdeHistorial || h.fin >= t0) &&
          h.inicio <= tFin &&
          h.fin >= t0 &&
          !h.pantalla,
      )
      .map((h) => ({
        ms: h.fin - h.inicio,
        desde: h.inicio - t0,
        url: new URL(h.url).pathname
          .replace(/^.*\/api\/v1/, "")
          .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ":id"),
      }))
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 6),
  };
}

/** Tiempo propio de cada función del perfil, de mayor a menor. */
function mostrarPerfil(perfil, paso) {
  const porNodo = new Map(perfil.nodes.map((n) => [n.id, n]));
  const padre = new Map();
  for (const n of perfil.nodes)
    for (const h of n.children ?? []) padre.set(h, n.id);
  const nombre = (n) =>
    `${n.callFrame.functionName || "(anónima)"} ${n.callFrame.url.split("/").pop()}:${n.callFrame.lineNumber + 1}`;
  const propio = new Map();
  const total = new Map();
  perfil.samples.forEach((id, i) => {
    const ms = (perfil.timeDeltas[i] ?? 0) / 1000;
    const clave = nombre(porNodo.get(id));
    propio.set(clave, (propio.get(clave) ?? 0) + ms);
    // Total: cada función de la pila una sola vez por muestra.
    const vistas = new Set();
    for (let n = id; n !== undefined; n = padre.get(n)) {
      const nodo = porNodo.get(n);
      if (!nodo.callFrame.url.includes("/assets/")) continue;
      const c = nombre(nodo);
      if (vistas.has(c)) continue;
      vistas.add(c);
      total.set(c, (total.get(c) ?? 0) + ms);
    }
  });
  for (const [titulo, mapa] of [
    ["tiempo propio", propio],
    ["tiempo total, funciones de la app", total],
  ]) {
    console.log(`\nPerfil de "${paso}" (${titulo}):`);
    for (const [clave, ms] of [...mapa]
      .sort((a, b) => b[1] - a[1])
      .filter(([c]) => !c.startsWith("(idle)"))
      .slice(0, 15))
      console.log(`  ${ms.toFixed(0).padStart(6)} ms  ${clave}`);
  }
}

// Se cumple cuando el navegador terminó el trabajo pendiente y dibujó.
const DIBUJADO =
  "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))))";
const TOPE_RESPUESTA_MS = 300;

async function escribir(nav, selector, texto) {
  const hay = await nav.evaluar(
    `(() => { const e = [...document.querySelectorAll(${JSON.stringify(selector)})].find((x) => x.offsetParent); if (!e) return false; e.focus(); e.select(); return document.activeElement===e; })()`,
  );
  if (!hay) throw new Error("No se encontró el buscador visible " + selector);
  for (const letra of texto) {
    const t = Date.now();
    await nav.enviar("Input.insertText", { text: letra });
    await nav.evaluar(DIBUJADO);
    nav.respuestaMs = Math.max(nav.respuestaMs, Date.now() - t);
    await dormir(150);
  }
  const consulta = JSON.stringify(selector);
  const zona = selector.includes("productos")
    ? ".product-catalog-body"
    : ".sale-catalog-column";
  await esperarCondicion(
    nav,
    `[...document.querySelectorAll(${consulta})].some(e=>e.offsetParent && e.value===${JSON.stringify(texto)}) && document.querySelector('${zona}')?.innerText.toLowerCase().includes("ibuprofeno")`,
    "Faltó Ibuprofeno al buscar en " + selector,
    10000,
  );
}

async function esperarCondicion(nav, expresion, mensaje, tope) {
  const inicio = Date.now();
  while (Date.now() - inicio < tope) {
    if (await nav.evaluar(expresion)) return;
    await dormir(100);
  }
  throw new Error(mensaje);
}

async function esperarCopia(nav) {
  const inicio = Date.now();
  // El indicador se confirma después de publicar índices y ficha.
  const avance = await nav.evaluar(
    "document.querySelector('[data-avance-copia]')?.getAttribute('data-avance-copia')",
  );
  console.log("Avance de la copia antes del corte", avance);
  if (!avance || Number(avance) < 0)
    throw new Error("Faltó el indicador o una de las copias quedó pendiente");
  await esperarCondicion(
    nav,
    "!!window.__hitos.copiaMs",
    "La copia de catálogo, stock y fichas no terminó en 180 s.",
    180000,
  ).catch(async (error) => {
    if (!process.argv.includes("--diagnosticar-copia")) throw error;
    fallo = true;
    console.error(
      "MAL",
      error.message,
      "Avance",
      await nav.evaluar(
        "document.querySelector('[data-avance-copia]')?.getAttribute('data-avance-copia')",
      ),
    );
    // El ensayo ya falló. Obtener además el tiempo total y el diagnóstico sin red.
    await esperarCondicion(
      nav,
      "!!window.__hitos.copiaMs",
      "No se pudo completar el diagnóstico de la copia",
      180000,
    );
  });
  // Verificar también los dos índices en disco.
  await esperarCondicion(
    nav,
    `new Promise(resolve=>{
    const solicitud=indexedDB.open("gestion-sin-conexion");
    solicitud.onerror=()=>resolve(false);
    solicitud.onsuccess=()=>{
      const db=solicitud.result;
      if(!db.objectStoreNames.contains("datos")){db.close();resolve(false);return;}
      const pedido=db.transaction("datos").objectStore("datos").getAllKeys();
      pedido.onsuccess=()=>resolve(["catalogo","stock"].every(tipo=>pedido.result.some(k=>k.includes("|"+tipo+"|")&&k.endsWith("|indice"))));
      pedido.onerror=()=>resolve(false);
      db.close();
    };
  })`,
    "No se publicaron las copias de catálogo y stock en 180 s.",
    180000,
  );
  console.log(
    "Espera adicional hasta tener catálogo y stock sin conexión:",
    Date.now() - inicio,
    "ms",
  );
}

// Con unos 550 productos se puede pasar a la segunda página de Ibuprofeno.
// Comprobar juntos los comprobantes y el saldo, incluso antes de la red.
const estadoDeudas = `(() => {
  const panel=document.querySelector('input[aria-label="Buscar facturas"]')?.closest("section");
  const filas=[...(panel?.querySelectorAll("tbody tr")??[])].filter(f=>f.offsetParent && f.querySelector("button"));
  const saldo=panel?.querySelector("header strong")?.innerText.replace(/[^0-9,]/g,"");
  return {
    completas: filas.length===2 && filas[0].innerText.includes("Deuda Alfa") && filas[1].innerText.includes("Deuda Beta") && saldo==="5461,33",
    filtrada: filas.length===1 && filas[0].innerText.includes("Deuda Beta") && saldo==="3961,33",
    pagosHabilitados: filas.filter(f=>[...f.querySelectorAll("button")].some(b=>!b.disabled && b.innerText.includes("Registrar pago"))).length,
    actualizando: !!panel?.querySelector('[aria-busy="true"]')
  };
})()`;

async function comprobarCuentasPorPagar(nav, demorar) {
  const abrir = (nombre) =>
    nav.evaluar(
      `document.querySelector('nav button[aria-label="${nombre}"]').click()`,
    );
  const inicioPedidos = nav.red.historial.length;
  await demorar(900);
  try {
    for (const paso of ["Primera entrada", "Reingreso"]) {
      const inicio = Date.now();
      await abrir("Cuentas por pagar");
      await nav.evaluar(DIBUJADO);
      const actual = await nav.evaluar(estadoDeudas);
      const ms = Date.now() - inicio;
      await esperarCondicion(
        nav,
        `(${estadoDeudas}).completas`,
        "Faltaron las dos deudas o el saldo correcto",
        10000,
      );
      console.log(
        paso,
        "Cuentas por pagar",
        ms,
        "ms",
        actual.completas ? "con filas y saldo" : "sin datos",
        "comprobadas en",
        Date.now() - inicio,
        "ms",
      );
      if (actual.pagosHabilitados)
        throw new Error("Se pudo pagar antes de confirmar el saldo");
      if (!actual.completas || ms >= 900)
        throw new Error("Cuentas por pagar sin datos antes de la respuesta");
      if (paso === "Reingreso") {
        const estable = await nav.evaluar(`new Promise(resolve=>{
          const inicio=performance.now();
          function revisar(){
            const estado=${estadoDeudas};
            if(!estado.completas || performance.now()-inicio>8000) return resolve(false);
            if(!estado.actualizando) return resolve(estado.pagosHabilitados===2);
            requestAnimationFrame(revisar);
          }
          revisar();
        })`);
        if (!estable)
          throw new Error(
            "El saldo o las deudas desaparecieron durante la actualización",
          );
        const consultas = nav.red.historial
          .slice(inicioPedidos)
          .filter(
            (p) => p.metodo === "GET" && p.url.includes("/supplier-payables?"),
          );
        if (consultas.length !== 1)
          throw new Error(
            "Consultas de deudas al volver rápido: " + consultas.length,
          );
        const campo = `document.querySelector('input[aria-label="Buscar facturas"]')`;
        await nav.evaluar(campo + ".focus()");
        await nav.enviar("Input.insertText", { text: "Beta" });
        await esperarCondicion(
          nav,
          `(${estadoDeudas}).filtrada`,
          "No coinciden el saldo y la búsqueda de Beta",
          10000,
        );
        await nav.evaluar(campo + ".select()");
        await nav.enviar("Input.dispatchKeyEvent", {
          type: "keyDown",
          key: "Backspace",
          code: "Backspace",
          windowsVirtualKeyCode: 8,
        });
        await nav.enviar("Input.dispatchKeyEvent", {
          type: "keyUp",
          key: "Backspace",
          code: "Backspace",
          windowsVirtualKeyCode: 8,
        });
        await nav.evaluar(DIBUJADO);
        if (!(await nav.evaluar(estadoDeudas)).completas)
          throw new Error(
            "Faltaron el listado y el saldo al limpiar la búsqueda",
          );
      }
      await abrir("Inicio");
      await nav.evaluar(DIBUJADO);
    }
  } finally {
    await demorar(0);
  }
}

// Productos tiene dos viajes de red. La lista y los cinco contadores
// deben verse desde el principio, también mientras se actualizan.
async function comprobarProductos(nav, demorar, productos) {
  const abrir = (nombre) =>
    nav.evaluar(
      `document.querySelector('nav button[aria-label="${nombre}"]').click()`,
    );
  const medir = `(() => {
    const tabla = document.querySelector('table[aria-label="Productos"]');
    const cuerpo = tabla?.tBodies[0];
    const filas = [...(cuerpo?.rows ?? [])].filter(f=>f.offsetParent && f.cells.length>=9 && f.cells[1].innerText.trim());
    const metricas = [...document.querySelectorAll('.catalog-summary-metric .tabular-nums')].map(m=>m.innerText);
    return {
      fotos: filas.filter(f=>f.cells[0].querySelector("img")?.naturalWidth>0).length,
      filas: filas.length, opacidad: cuerpo ? getComputedStyle(cuerpo).opacity : null,
      contadores: metricas.filter(m=>/\\d/.test(m)).length,
      consultando: tabla?.getAttribute('aria-busy')==="true"
    };
  })()`;
  await demorar(900);
  try {
    const esperadas = Math.min(productos, 10);
    const inicioPedidos = nav.red.historial.length;
    let fallo = false;
    for (const paso of ["Primera entrada", "Reingreso"]) {
      const desde = Date.now();
      await abrir("Productos");
      await nav.evaluar(DIBUJADO);
      const inicial = await nav.evaluar(medir);
      const ms = Date.now() - desde;
      await esperarCondicion(
        nav,
        `(${medir}).filas === ${esperadas}`,
        "Faltan productos",
        10000,
      );
      console.log(
        paso,
        "Productos",
        ms,
        "ms",
        JSON.stringify(inicial),
        "filas comprobadas en",
        Date.now() - desde,
        "ms",
      );
      fallo ||=
        ms >= 900 ||
        inicial.filas !== esperadas ||
        inicial.fotos !== Math.min(3, esperadas) ||
        inicial.opacidad !== "1" ||
        inicial.contadores !== 5;
      if (paso === "Reingreso") {
        const estable = await nav.evaluar(`new Promise(resolve=>{
          const inicio=performance.now();
          function revisar(){
            const actual=${medir};
            if(actual.fotos!==${Math.min(3, esperadas)} || actual.filas!==${esperadas} || actual.opacidad!=="1" || actual.contadores!==5 || performance.now()-inicio>8000) return resolve(false);
            if(!actual.consultando) return resolve(true);
            requestAnimationFrame(revisar);
          }
          revisar();
        })`);
        fallo ||= !estable;
      }
      await abrir("Inicio");
      await nav.evaluar(DIBUJADO);
    }
    const lecturas = nav.red.historial
      .slice(inicioPedidos)
      .filter(
        (h) =>
          h.metodo === "GET" && h.url.includes("/catalog/products/buscar?"),
      ).length;
    if (fallo || lecturas !== 1)
      throw new Error(
        "Productos sin filas estables o con búsquedas duplicadas. Consultas: " +
          lecturas,
      );
  } finally {
    await demorar(0);
  }
}

// Confirmar contenido real en el primer dibujo y durante la revalidación.
// La prueba usa el listado de gestión, incluidos los borradores.
async function comprobarOfertas(nav, demorar) {
  const abrir = (nombre) =>
    nav.evaluar(
      `document.querySelector('nav button[aria-label="${nombre}"]').click()`,
    );
  const filas = `[...document.querySelectorAll(".workspace-content tbody tr")].filter(f => f.offsetParent && f.querySelector("button")).map(f => f.innerText)`;
  const completas = `["Segunda unidad en Perfumería", "3x2 en Higiene", "Semana de la piel en Dermocosmética"].every(nombre => (${filas}).some(t => t.includes(nombre)))`;
  const desdePedido = nav.red.historial.length;
  await demorar(900);
  try {
    for (const paso of ["Primera entrada", "Reingreso"]) {
      const desde = Date.now();
      await abrir("Ofertas");
      await nav.evaluar(DIBUJADO);
      const primera = await nav.evaluar(completas);
      const ms = Date.now() - desde;
      await esperarCondicion(
        nav,
        completas,
        "Faltaron las tres ofertas de prueba",
        10000,
      );
      console.log(
        paso,
        "Ofertas",
        ms,
        "ms al primer dibujo",
        primera ? "con tres filas" : "sin datos",
        "y",
        Date.now() - desde,
        "ms hasta comprobar las filas",
      );
      if (!primera || ms >= 900)
        throw new Error("Ofertas sin datos antes de responder la red");
      if (paso === "Reingreso") {
        const estables = await nav.evaluar(`new Promise(resolve => {
          const inicio=performance.now();
          const verificar=()=>{
            if (!(${completas})) return resolve(false);
            if (performance.now()-inicio>=1200) return resolve(true);
            requestAnimationFrame(verificar);
          };
          verificar();
        })`);
        if (!estables)
          throw new Error("Las ofertas desaparecieron al actualizar");
        await hastaQuieto(nav.red, 150, 5000);
        const pedidos = nav.red.historial
          .slice(desdePedido)
          .filter((h) => h.metodo === "GET" && h.url.endsWith("/offers"));
        if (pedidos.length !== 1)
          throw new Error(
            "Se esperaba una sola actualización compartida de Ofertas",
          );
        const campo = `document.querySelector('input[aria-label="Buscar ofertas"]')`;
        await nav.evaluar(campo + ".focus()");
        await nav.enviar("Input.insertText", { text: "Higiene" });
        await nav.evaluar(DIBUJADO);
        if (!(await nav.evaluar(completas)))
          throw new Error("Se vació la tabla al escribir en Ofertas");
        await esperarCondicion(
          nav,
          `(${filas}).length === 1 && (${filas})[0].includes("3x2 en Higiene")`,
          "La búsqueda no encontró la oferta de Higiene",
          10000,
        );
        await nav.evaluar(
          `[...document.querySelectorAll(".workspace-content button")].find(b=>b.innerText.trim()==="Limpiar").click()`,
        );
        await nav.evaluar(DIBUJADO);
        if (!(await nav.evaluar(completas)))
          throw new Error("Faltaron ofertas al limpiar los filtros");
        console.log(
          "Ofertas estables al actualizar, buscar y limpiar. Una sola lectura al volver rápido.",
        );
      }
      await abrir("Inicio");
      await nav.evaluar(DIBUJADO);
    }
  } finally {
    await demorar(0);
  }
}

// El primer dibujo debe poder leerse antes de que conteste la red.
async function comprobarReingreso(nav) {
  const ir = async (nombre) => {
    await nav.evaluar(
      `[...document.querySelectorAll("nav button")].find(b=>b.getAttribute("aria-label")===${JSON.stringify(nombre)}).click()`,
    );
    await nav.evaluar(DIBUJADO);
  };
  const filas = `[...document.querySelectorAll(".workspace-content tbody tr")].filter(f=>f.offsetParent&&f.querySelectorAll("td").length>=3).map(f=>f.innerText)`;
  const campo = `document.querySelector('input[aria-label="Buscar en inventario"]')`;
  const siguiente = `document.querySelector('nav[aria-label="Páginas de inventario"] button[aria-label="Página siguiente"]')`;
  await ir("Inventario");
  await nav.evaluar(campo + ".focus()");
  await nav.enviar("Input.insertText", { text: "ibu" });
  await esperarCondicion(
    nav,
    `${filas}.length===10 && ${filas}.every(t=>t.includes("Ibuprofeno")) && ${siguiente} && !${siguiente}.disabled`,
    "Faltó la primera página filtrada. Usá --productos 553 o más.",
    10000,
  );
  const primera = await nav.evaluar(filas + "[0]");
  await nav.evaluar(siguiente + ".click()");
  await esperarCondicion(
    nav,
    `${filas}.length===10 && ${filas}[0]!==${JSON.stringify(primera)} && ${filas}.every(t=>t.includes("Ibuprofeno"))`,
    "Faltó la segunda página filtrada",
    10000,
  );
  const guardadas = await nav.evaluar(filas);
  await ir("Inicio");
  const demorar = (latency) =>
    nav.enviar("Network.emulateNetworkConditions", {
      offline: false,
      latency,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
  await demorar(900);
  try {
    for (const pantalla of [
      "Inventario",
      "Listas de precios",
      "Productos",
      "Ventas",
    ]) {
      const inicio = Date.now();
      await ir(pantalla);
      const actuales = await nav.evaluar(filas);
      const ms = Date.now() - inicio;
      if (!actuales.length || ms >= 900)
        throw new Error("Sin filas antes de la respuesta en " + pantalla);
      if (
        pantalla === "Inventario" &&
        ((await nav.evaluar(campo + ".value")) !== "ibu" ||
          JSON.stringify(actuales) !== JSON.stringify(guardadas))
      )
        throw new Error(
          "No se recuperó exactamente la segunda página de Inventario",
        );
      console.log(
        "Reingreso",
        pantalla,
        actuales.length,
        "filas en",
        ms,
        "ms antes de responder la red",
      );
    }
  } finally {
    await demorar(0);
  }
  await ir("Inventario");
  await nav.evaluar(campo + ".select()");
  await nav.enviar("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Backspace",
    code: "Backspace",
    windowsVirtualKeyCode: 8,
  });
  await nav.enviar("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Backspace",
    code: "Backspace",
    windowsVirtualKeyCode: 8,
  });
  await esperarCondicion(
    nav,
    `!${campo}.value && ${filas}.some(t=>!t.includes("Ibuprofeno"))`,
    "No se pudieron limpiar los filtros",
    10000,
  );
  await ir("Inicio");
}

// Sin los 20 s de espera del recorrido habitual. Medir hasta ver datos
// reales de la primera página, con la latencia del ingreso todavía activa.
async function probarInventarioInicial(nav, productos) {
  const inicio = Date.now();
  await nav.evaluar(
    "document.querySelector('nav button[aria-label=\"Inventario\"]').click()",
  );
  await nav.evaluar(DIBUJADO);
  const respuestaMs = Date.now() - inicio;
  const filas = `[...document.querySelectorAll(".workspace-content tbody tr")].filter(f=>f.offsetParent && f.querySelectorAll("td").length>=3)`;
  await esperarCondicion(
    nav,
    `document.querySelector('nav button[aria-label="Inventario"][aria-current="page"]') && ${filas}.length === ${Math.min(productos, 10)}`,
    "Faltó la primera página de Inventario al ingresar",
    10000,
  );
  const filasMs = Date.now() - inicio;
  const viajes = nav.red.historial
    .filter(
      (h) =>
        h.fin >= inicio &&
        (/\/inventory\/pagina\?/.test(h.url) ||
          /\/catalog\/products\/buscar\?.*orden=inventario/.test(h.url)),
    )
    .map((h) => ({
      ruta: new URL(h.url).pathname.split("/").at(-1),
      ms: h.fin - h.inicio,
    }));
  const medicion = { respuestaMs, filasMs, viajes };
  console.log("Inventario al ingresar", medicion);
  if (respuestaMs > TOPE_RESPUESTA_MS || filasMs > TOPE_PANTALLA_MS) {
    fallo = true;
    console.error("MAL Inventario al ingresar", medicion);
  }
  await nav.evaluar(
    "document.querySelector('nav button[aria-label=\"Inicio\"]').click()",
  );
  await nav.evaluar(DIBUJADO);
  return medicion;
}

async function probarReinicio(nav) {
  retrasarResumen = true;
  try {
    await nav.enviar("Page.navigate", {
      url: `http://127.0.0.1:${PUERTO_WEB}/`,
    });
    await dormir(150);
    await esperarCondicion(
      nav,
      `!!document.querySelector('[data-resumen="previo"]')`,
      "No se mostró el resumen reciente al reiniciar",
      10000,
    );
    const previo = await nav.evaluar("Math.round(performance.now())");
    await esperarCondicion(
      nav,
      `!!document.querySelector('[data-resumen="confirmado"]')`,
      "No se actualizó el resumen al reiniciar",
      10000,
    );
    const confirmado = await nav.evaluar("Math.round(performance.now())");
    console.log("Reinicio con resumen demorado 900 ms", { previo, confirmado });
    await hastaQuieto(nav.red);
    return { previo, confirmado };
  } finally {
    retrasarResumen = false;
  }
}

async function probarTurno(nav, vueltas) {
  const mediciones = [];
  for (let i = 1; i <= vueltas; i++) {
    const inicio = nav.red.historial.length;
    let peor = 0;
    for (const pantalla of [
      "Ventas",
      "Inventario",
      "Listas de precios",
      "Productos",
    ]) {
      const desde = Date.now();
      await nav.evaluar(
        `document.querySelector('nav button[aria-label="${pantalla}"]').click()`,
      );
      await nav.evaluar(DIBUJADO);
      await esperarCondicion(
        nav,
        `[...document.querySelectorAll(".workspace-content tbody tr")].some(f=>f.offsetParent && f.querySelectorAll("td").length>=3) && document.querySelector('nav button[aria-label="${pantalla}"][aria-current]')!==null`,
        "Sin filas en " + pantalla,
        10000,
      );
      peor = Math.max(peor, Date.now() - desde);
      await hastaQuieto(nav.red, 200, 3000);
    }
    if (i === 1 || i % 5 === 0 || i === vueltas) {
      await nav.enviar("HeapProfiler.collectGarbage");
      const { usedSize } = await nav.enviar("Runtime.getHeapUsage");
      const consultas = nav.red.historial
        .slice(inicio)
        .filter((h) => h.metodo === "GET")
        .map((h) => h.url);
      mediciones.push({
        vuelta: i,
        memoriaMb: Math.round(usedSize / 1048576),
        peorMs: peor,
        pedidos: consultas.length,
        repetidos: consultas.length - new Set(consultas).size,
      });
    }
  }
  console.log("Turno", JSON.stringify(mediciones));
  return mediciones;
}

async function recorrer(etiqueta, productos) {
  const perfil = join(salida, `perfil-${Date.now()}`);
  const nav = await abrirNavegador(perfil);
  const resultados = [];
  let inventarioInicial;
  let aperturaFinanzas;
  const latencia = argumento("latencia-inicial", 0);
  const demorar = (latency) =>
    nav.enviar("Network.emulateNetworkConditions", {
      offline: false,
      latency,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
  try {
    if (latencia) await demorar(latencia);
    resultados.push(
      await medirPaso(nav, "Entrar", async () => {
        await nav.enviar("Page.navigate", {
          url: `http://127.0.0.1:${PUERTO_WEB}/`,
        });
        for (
          let i = 0;
          i < 120 &&
          !(await nav
            .evaluar("!!document.querySelector('input[autocomplete=username]')")
            .catch(() => false));
          i++
        )
          await dormir(250);
        await nav.evaluar(`(() => {
          const poner = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
          poner(document.querySelector('input[autocomplete=username]'), ${JSON.stringify(USUARIO)});
          poner(document.querySelector('input[type=password]'), ${JSON.stringify(CLAVE)});
          const hitos = window.__hitos = {};
          window.__envioClave = Date.now();
          const inicio = performance.now();
          const anotar = (clave) => {
            if(hitos[clave]!==undefined) return;
            hitos[clave]=Math.ceil(performance.now()-inicio);
          };
          const observar = new MutationObserver(()=>{
            if(!hitos.menuMs){
              const boton=document.querySelector('nav button[aria-label="Ventas"]:not(:disabled)');
              if(boton?.offsetWidth && !document.querySelector('input[type=password]')) anotar("menuMs");
            }
            if(!hitos.resumenMs && document.querySelector('[data-resumen="confirmado"]')) anotar("resumenMs");
            if(document.querySelector('[data-avance-copia="100"]')) anotar("copiaMs");
            if(hitos.menuMs && hitos.resumenMs && hitos.copiaMs) observar.disconnect();
          });
          observar.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["data-resumen","data-avance-copia"]});
          document.querySelector('input[type=password]').form.requestSubmit();
        })()`);
        await esperarCondicion(
          nav,
          "window.__hitos.menuMs && window.__hitos.resumenMs",
          "No apareció el menú habilitado o el resumen de Inicio",
          60000,
        );
        await nav.evaluar(DIBUJADO);
        console.log(
          "Entrada desde enviar la clave",
          await nav.evaluar("window.__hitos"),
        );
        if (process.argv.includes("--inventario-inicial")) {
          inventarioInicial = await probarInventarioInicial(nav, productos);
        }
        if (visual && process.argv.includes("--finanzas-inicial")) {
          const boton =
            "document.querySelector('nav button[aria-label=\"Finanzas\"]')";
          aperturaFinanzas = Date.now();
          await nav.evaluar(boton + ".click()");
          await esperarCondicion(
            nav,
            `["tesoreria","contabilidad"].every(seccion => performance.getEntriesByType("resource").some(e => e.name.endsWith("/finanzas/" + seccion + "/vista-previa")))`,
            "Las vistas de Finanzas no llegaron con el menú abierto",
            15000,
          );
          await nav.evaluar(boton + ".click()");
        }
        if (latencia) await demorar(0);
      }),
    );
    // Lo que se baja de fondo después de entrar también cuenta, pero aparte:
    // las copias arrancan por etapas después de montar la sucursal.
    paraFondo = true;
    resultados.push(
      await medirPaso(nav, "Después de entrar (de fondo)", () => dormir(20000)),
    );
    paraFondo = false;
    const pantallas = await nav.evaluar(
      `[...document.querySelectorAll('nav[aria-label="Operación"] button, nav[aria-label="Administración"] button')].map((b) => b.getAttribute('aria-label')).filter(Boolean)`,
    );
    if (!pantallas.includes("Ventas") || !pantallas.includes("Productos"))
      throw new Error("No se pudo entrar a Ventas y Productos.");
    if (visual) {
      const despues = estadoFinanzas();
      if (despues !== finanzasOriginal)
        throw new Error(
          "El ingreso modificó registros financieros. Antes " +
            finanzasOriginal +
            " Después " +
            despues,
        );
      const envio = await nav.evaluar("window.__envioClave");
      const vistasFinancieras = {};
      for (const seccion of ["tesoreria", "contabilidad"]) {
        const lecturas = nav.red.historial.filter((h) =>
          h.url.includes("/finanzas/" + seccion + "/"),
        );
        if (
          !lecturas.some((h) => h.url.endsWith("/vista-previa")) ||
          lecturas.some((h) =>
            /\/(cuentas|asientos|pendientes|plan)$/.test(h.url),
          )
        )
          throw new Error(
            "Revisar precarga de " +
              seccion +
              ": " +
              lecturas
                .map((h) => new URL(h.url).pathname.split("/").at(-1))
                .join(","),
          );
        const previa = lecturas.find((h) => h.url.endsWith("/vista-previa"));
        vistasFinancieras[seccion] = {
          inicioMs: previa.inicio - envio,
          respuestaMs: previa.fin - envio,
          desdeMenuMs:
            aperturaFinanzas === undefined
              ? undefined
              : previa.fin - aperturaFinanzas,
        };
      }
      resultados[0].vistasFinancieras = vistasFinancieras;
      console.log("Vistas desde el ingreso", vistasFinancieras);
      console.log("Finanzas sin cambios al iniciar", finanzasOriginal);
      const { revisarPantallas } =
        await import("./fluidez/revisar-pantallas.mjs");
      resultados[0].visual = await revisarPantallas({
        nav,
        pantallas,
        demorar,
        dormir,
        dibujado: DIBUJADO,
        unificados,
      });
      fallo ||= resultados[0].visual.some((p) => p.fallas.length);
      return resultados.map((r) => ({ ...r, corrida: etiqueta }));
    }
    if (process.argv.includes("--reingreso")) {
      await comprobarCuentasPorPagar(nav, demorar);
      await comprobarProductos(nav, demorar, productos);
      await comprobarOfertas(nav, demorar);
    }
    await recorrerPantallas(nav, pantallas, "", resultados);
    if (
      process.argv.includes("--reingreso") &&
      !etiqueta.startsWith("10 productos,")
    )
      await comprobarReingreso(nav);
    // Cada pedido de las pantallas, solo y de a uno (SISTEMA-180): separa un
    // pedido lento del servidor de uno que esperó detrás de otro.
    pedidosSolos.set(etiqueta, await medirDeAUno(nav.red));
    // Sin internet (pedido del usuario): se corta la red y se repite todo con
    // la copia de la PC, que es donde el navegador trabaja solo.
    await esperarCopia(nav);
    const inicioLogin = nav.red.historial.find((h) =>
      h.url.includes("/auth/login"),
    )?.inicio;
    const copias = ["stock", "ficha", "products"].map((grupo) => {
      const pedidos = nav.red.historial.filter((h) =>
        h.url.includes("/" + grupo + "/partes"),
      );
      return {
        grupo,
        pedidos: pedidos.length,
        tiempoRedMs: pedidos.reduce((n, h) => n + h.fin - h.inicio, 0),
        ultimoMs: pedidos.at(-1)?.fin - inicioLogin,
      };
    });
    console.log("Partes", JSON.stringify(copias));
    resultados[0].memoriaBaseMiB = memoriaBase || null;
    resultados[0].copias = copias;
    if (inventarioInicial) resultados[0].inventarioInicial = inventarioInicial;
    resultados[0].hitos = await nav.evaluar("window.__hitos");
    console.log("Hitos desde el envío de credenciales", resultados[0].hitos);
    const vueltas = argumento("vueltas", 0);
    if (vueltas && !etiqueta.startsWith("10 productos,"))
      resultados[0].turno = await probarTurno(nav, vueltas);
    if (process.argv.includes("--reinicio"))
      resultados[0].reinicio = await probarReinicio(nav);
    await nav.enviar("Network.emulateNetworkConditions", {
      offline: true,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    await recorrerPantallas(nav, pantallas, "Sin internet · ", resultados);
  } finally {
    nav.ws.close();
    cortar(procesos.pop());
    await dormir(500);
    // Edge a veces tarda en soltar la carpeta: se reintenta un rato.
    rmSync(perfil, {
      recursive: true,
      force: true,
      maxRetries: 20,
      retryDelay: 250,
    });
  }
  return resultados.map((r) => ({ ...r, corrida: etiqueta }));
}

/** Los pedidos de las pantallas de a uno, del más lento al más rápido. */
async function medirDeAUno(red) {
  const tiempos = [];
  for (const url of red.vistos) {
    const inicio = Date.now();
    const respuesta = await fetch(url, {
      headers: { Authorization: red.autorizacion },
    }).catch(() => undefined);
    const cuerpo = respuesta
      ? await respuesta.arrayBuffer()
      : new ArrayBuffer(0);
    tiempos.push({
      ms: Date.now() - inicio,
      kb: Math.round(cuerpo.byteLength / 1024),
      estado: respuesta?.status ?? 0,
      url: new URL(url).pathname
        .replace(/^.*\/api\/v1/, "")
        .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ":id"),
    });
  }
  return tiempos.sort((a, b) => b.ms - a.ms);
}
const pedidosSolos = new Map();

async function recorrerPantallas(nav, pantallas, prefijo, resultados) {
  for (const pantalla of pantallas) {
    resultados.push(
      await medirPaso(nav, prefijo + pantalla, async () => {
        const t = Date.now();
        await nav.evaluar(
          `[...document.querySelectorAll('nav[aria-label="Operación"] button, nav[aria-label="Administración"] button')].find((b) => b.getAttribute('aria-label') === ${JSON.stringify(pantalla)})?.click()`,
        );
        await nav.evaluar(DIBUJADO);
        nav.respuestaMs = Date.now() - t;
        if (pantalla === "Cuentas por pagar") {
          await esperarCondicion(
            nav,
            `(${estadoDeudas}).completas && !(${estadoDeudas}).actualizando`,
            "Faltaron las deudas de prueba en " + prefijo + pantalla,
            10000,
          );
        }
        if (pantalla === "Ofertas") {
          await esperarCondicion(
            nav,
            `[...document.querySelectorAll(".workspace-content tbody tr")].filter(f => f.offsetParent && f.querySelector("button")).length === 3`,
            "Faltaron las ofertas de prueba en " + prefijo + pantalla,
            10000,
          );
        }
        if (pantalla === "Inventario" || pantalla === "Listas de precios") {
          await esperarCondicion(
            nav,
            `[...document.querySelectorAll(".workspace-content tbody tr")].some(f=>f.offsetParent && f.querySelectorAll("td").length>=3)`,
            "Faltaron filas en " + prefijo + pantalla,
            10000,
          );
        }
        if (pantalla === "Finanzas") {
          // Es un menú desplegable y no una vista propia.
          await esperarCondicion(
            nav,
            `document.querySelector('nav button[aria-label="Finanzas"]')?.getAttribute('aria-expanded')==='true'`,
            "No se abrió Finanzas",
            5000,
          );
          await nav.evaluar(
            `document.querySelector('nav button[aria-label="Finanzas"]').click()`,
          );
        } else {
          await esperarCondicion(
            nav,
            `[...document.querySelectorAll('nav button[aria-current="page"]')].some(b=>b.getAttribute("aria-label")===${JSON.stringify(pantalla)})`,
            "No se activó " + prefijo + pantalla,
            5000,
          );
        }
      }),
    );
    if (pantalla === "Productos" || pantalla === "Ventas") {
      resultados.push(
        await medirPaso(nav, `${prefijo}${pantalla}: escribir "ibu"`, () =>
          escribir(
            nav,
            pantalla === "Productos"
              ? 'input[aria-label="Buscar productos"]'
              : 'input[aria-label="Buscar producto"]',
            "ibu",
          ),
        ),
      );
    }
  }
}

// Un paso está mal si congela la pantalla, si tarda en responder al clic o a
// la letra, o si la pantalla tarda de más en quedar lista (entrar va aparte).
const estaMal = (r) =>
  r.mayorMs > TOPE_CONGELAMIENTO_MS ||
  r.respuestaMs > TOPE_RESPUESTA_MS ||
  (r.paso !== "Entrar" &&
    !r.paso.startsWith("Después") &&
    r.ms > TOPE_PANTALLA_MS);

function imprimir(resultados) {
  console.log(
    `\n${"Paso".padEnd(34)} ${"responde".padStart(9)} ${"listo".padStart(7)} ${"pedidos".padStart(7)} ${"MB".padStart(6)} ${"memoria".padStart(7)}  congelamientos`,
  );
  for (const r of resultados) {
    const mal = estaMal(r);
    console.log(
      `${mal ? "MAL " : "    "}${r.paso.padEnd(30)} ${String(r.respuestaMs).padStart(7)}ms ${String(r.ms).padStart(6)}ms ${String(r.pedidos).padStart(7)} ${String(r.mb).padStart(6)} ${String(r.memoriaMb).padStart(5)}MB  ${r.congelamientos ? `${r.congelamientos}, el mayor ${r.mayorMs} ms` : "-"}`,
    );
  }
}

// --- Principal ----------------------------------------------------------------
if (process.argv.includes("--solo-ficha")) {
  for (const puerto of [PUERTO_EDGE, PUERTO_WEB])
    if (await puertoAbierto(puerto))
      throw Error("Puerto de prueba ocupado " + puerto);
  const perfil = join(salida, "perfil-ficha-" + Date.now());
  const pagina = createServer((_, res) => {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end("<html></html>");
  });
  let navegador;
  try {
    // Usar el mismo empaquetador de Vite y la implementación real de la web.
    const web = createRequire(join(webDir, "package.json"));
    const { build } = createRequire(web.resolve("vite/package.json"))(
      "esbuild",
    );
    const bundle = await build({
      entryPoints: [join(raiz, "scripts/fluidez/comprobar-ficha.mjs")],
      define: { "import.meta.env": "{}" },
      bundle: true,
      platform: "browser",
      format: "iife",
      globalName: "Prueba",
      write: false,
    });
    await new Promise((r) => pagina.listen(PUERTO_WEB, "127.0.0.1", r));
    navegador = await abrirNavegador(perfil);
    const url = "http://127.0.0.1:" + PUERTO_WEB + "/";
    await navegador.enviar("Page.navigate", { url });
    await esperarCondicion(
      navegador,
      `location.href===${JSON.stringify(url)} && document.readyState==="complete"`,
      "No se pudo iniciar la prueba",
      10000,
    );
    await navegador.evaluar(bundle.outputFiles[0].text);
    console.log("OK IndexedDB", await navegador.evaluar("Prueba.comprobar()"));
  } finally {
    navegador?.ws.close();
    pagina.close();
    for (const proceso of procesos) cortar(proceso);
    await dormir(500);
    rmSync(perfil, {
      recursive: true,
      force: true,
      maxRetries: 20,
      retryDelay: 250,
    });
  }
  process.exit(0);
}
const despierto = spawn("wsl.exe", ["-e", "sleep", "infinity"], {
  stdio: "ignore",
  windowsHide: true,
});
let servidor;
let api;
const todo = [];
let fallo = false;
try {
  for (const puerto of [PUERTO_BASE, PUERTO_API, PUERTO_WEB, PUERTO_EDGE])
    if (await puertoAbierto(puerto))
      throw new Error("Puerto de prueba ocupado " + puerto);
  compilarWeb();
  servidor = await servirWeb();
  const corridas = COMPARAR
    ? [
        [10, 10],
        [PRODUCTOS, CLIENTES],
      ]
    : [[PRODUCTOS, CLIENTES]];
  for (const [productos, clientes] of corridas) {
    const etiqueta = `${productos} productos, ${clientes} clientes`;
    console.log(`\n=== ${etiqueta} ===`);
    await prepararBase(productos, clientes);
    if (visual) finanzasOriginal = estadoFinanzas();
    api = await levantarApi();
    const resultados = await recorrer(etiqueta, productos);
    imprimir(resultados);
    console.log("\nPedidos del servidor solos (los 12 más lentos):");
    for (const p of (pedidosSolos.get(etiqueta) ?? []).slice(0, 12))
      console.log(
        `  ${String(p.ms).padStart(6)} ms ${String(p.kb).padStart(6)} KB  ${p.estado}  ${p.url}`,
      );
    todo.push(...resultados);
    cortar(api);
    procesos.splice(procesos.indexOf(api), 1);
    correr("wsl.exe", ["docker", "rm", "-f", "-v", CONTENEDOR]);
  }
  const grandes = todo.filter((r) => r.corrida.startsWith(PRODUCTOS + " "));
  const malos = todo.filter(estaMal);
  if (COMPARAR) {
    const chicos = new Map(
      todo.filter((r) => r.corrida.startsWith("10 ")).map((r) => [r.paso, r]),
    );
    console.log(
      "\nLo que empeora con el volumen (más del doble y más de 500 ms):",
    );
    for (const r of grandes) {
      const c = chicos.get(r.paso);
      if (c && r.ms > c.ms * 2 && r.ms - c.ms > 500)
        console.log(`  ${r.paso}: ${c.ms} ms → ${r.ms} ms`);
    }
  }
  fallo ||= malos.length > 0;
  console.log(
    fallo
      ? `\nFALLA: revisar los avisos anteriores. Pasos fuera de límite en la tabla: ${malos.length}.`
      : "\nOK: se cumplieron las comprobaciones del recorrido elegido.",
  );
} catch (error) {
  fallo = true;
  console.error(error);
} finally {
  const archivo = join(
    salida,
    `${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
  );
  writeFileSync(archivo, JSON.stringify(todo, null, 2));
  console.log(`Detalle: ${archivo}`);
  // Quedan las 100 mediciones más nuevas: el nombre empieza con la fecha.
  const mediciones = readdirSync(salida)
    .filter((nombre) => /^\d{4}-\d\d-\d\dT[\d-]+Z\.json$/.test(nombre))
    .sort();
  for (const vieja of mediciones.slice(0, -100))
    rmSync(join(salida, vieja), { force: true });
  for (const p of procesos) cortar(p);
  servidor?.close();
  spawnSync("wsl.exe", ["docker", "rm", "-f", "-v", CONTENEDOR], {
    stdio: "ignore",
  });
  cortar(despierto);
}
process.exit(fallo ? 1 : 0);
