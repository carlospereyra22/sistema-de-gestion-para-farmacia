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
//        [--comparar] [--sin-compilar]
// Resultado: .cache/fluidez/<fecha>.json y la tabla en la consola.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { createServer, request } from "node:http";
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { extname, join, resolve } from "node:path";
import { createConnection } from "node:net";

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
async function prepararBase(productos, clientes) {
  correr("wsl.exe", ["docker", "rm", "-f", CONTENEDOR]);
  correr("wsl.exe", [
    "docker",
    "run",
    "-d",
    "--rm",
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
    ],
    { input: readFileSync(join(raiz, "scripts/fluidez/sembrar.sql"), "utf8") },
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
          res.writeHead(r.statusCode, r.headers);
          r.pipe(res);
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
      todos.set(p.requestId, { inicio: Date.now(), url: p.request.url });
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
  await accion();
  await hastaQuieto(red);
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
  return {
    paso: nombre,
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
    `(() => { const e = [...document.querySelectorAll(${JSON.stringify(selector)})].find((x) => x.offsetParent); if (!e) return false; e.focus(); return true; })()`,
  );
  if (!hay) return false;
  for (const letra of texto) {
    const t = Date.now();
    await nav.enviar("Input.insertText", { text: letra });
    await nav.evaluar(DIBUJADO);
    nav.respuestaMs = Math.max(nav.respuestaMs, Date.now() - t);
    await dormir(150);
  }
  return true;
}

async function recorrer(etiqueta) {
  const perfil = join(salida, `perfil-${Date.now()}`);
  const nav = await abrirNavegador(perfil);
  const resultados = [];
  try {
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
          document.querySelector('input[type=password]').form.requestSubmit();
        })()`);
        for (
          let i = 0;
          i < 240 &&
          !(await nav
            .evaluar(
              "!document.querySelector('input[type=password]') && !!document.querySelector('nav[aria-label=\"Operación\"]')",
            )
            .catch(() => false));
          i++
        )
          await dormir(250);
      }),
    );
    // Lo que se baja de fondo después de entrar también cuenta, pero aparte:
    // las copias de la PC empiezan a los 3 y 10 s (SISTEMA-180).
    paraFondo = true;
    resultados.push(
      await medirPaso(nav, "Después de entrar (de fondo)", () => dormir(20000)),
    );
    paraFondo = false;
    const pantallas = await nav.evaluar(
      `[...document.querySelectorAll('nav[aria-label="Operación"] button, nav[aria-label="Administración"] button')].map((b) => b.getAttribute('aria-label')).filter(Boolean)`,
    );
    await recorrerPantallas(nav, pantallas, "", resultados);
    // Cada pedido de las pantallas, solo y de a uno (SISTEMA-180): separa un
    // pedido lento del servidor de uno que esperó detrás de otro.
    pedidosSolos.set(etiqueta, await medirDeAUno(nav.red));
    // Sin internet (pedido del usuario): se corta la red y se repite todo con
    // la copia de la PC, que es donde el navegador trabaja solo.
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
      }),
    );
    if (pantalla === "Productos" || pantalla === "Ventas") {
      resultados.push(
        await medirPaso(nav, `${prefijo}${pantalla}: escribir "ibu"`, () =>
          escribir(
            nav,
            pantalla === "Productos"
              ? 'input[placeholder^="Buscar por nombre"]'
              : 'main input[placeholder*="uscar"]',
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
const despierto = spawn("wsl.exe", ["-e", "sleep", "infinity"], {
  stdio: "ignore",
  windowsHide: true,
});
let servidor;
let api;
const todo = [];
let fallo = false;
try {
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
    api = await levantarApi();
    const resultados = await recorrer(etiqueta);
    imprimir(resultados);
    console.log("\nPedidos del servidor solos (los 12 más lentos):");
    for (const p of (pedidosSolos.get(etiqueta) ?? []).slice(0, 12))
      console.log(
        `  ${String(p.ms).padStart(6)} ms ${String(p.kb).padStart(6)} KB  ${p.estado}  ${p.url}`,
      );
    todo.push(...resultados);
    cortar(api);
    procesos.splice(procesos.indexOf(api), 1);
    correr("wsl.exe", ["docker", "rm", "-f", CONTENEDOR]);
  }
  const grandes = todo.filter((r) => r.corrida.startsWith(String(PRODUCTOS)));
  const malos = grandes.filter(estaMal);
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
  fallo = malos.length > 0;
  console.log(
    fallo
      ? `\nFALLA: ${malos.length} pasos se congelan o tardan de más.`
      : "\nOK: ninguna pantalla se congela ni tarda de más.",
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
  for (const p of procesos) cortar(p);
  servidor?.close();
  spawnSync("wsl.exe", ["docker", "rm", "-f", CONTENEDOR], { stdio: "ignore" });
  cortar(despierto);
}
process.exit(fallo ? 1 : 0);
