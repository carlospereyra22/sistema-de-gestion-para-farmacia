// Edge sin ventana manejado por CDP, con un grabador de titileos adentro de la
// página (SISTEMA-194). Lo usan probar-titileos.mjs y las revisiones a mano.
import { execFileSync, spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";

const raiz = resolve(import.meta.dirname, "../..");
const CLAVE_DE_PLATAFORMA = join(raiz, ".cache/titileos/clave-plataforma.txt");
const SIN_RESPUESTA = "El navegador no contestó";
export const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/** Corre adentro de la página. Compara los textos visibles en cada cuadro. */
function instalarGrabador() {
  window.print = () => {};
  window.open = () => null;
  const visible = (nodo) => {
    const e = nodo.parentElement;
    if (
      !e?.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    )
      return false;
    const c = e.getBoundingClientRect();
    // Los avisos para lectores de pantalla (1 × 1) no se ven.
    return c.width > 2 && c.height > 2 && c.bottom > 0 && c.top < innerHeight;
  };
  const textos = () => {
    const mapa = new Map();
    const raiz =
      [...document.querySelectorAll("dialog[open], [aria-modal=true]")].at(
        -1,
      ) ?? document.body;
    const paseo = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    for (let n = paseo.nextNode(); n; n = paseo.nextNode()) {
      const t = n.data.replace(/\s+/g, " ").trim();
      if (t.length > 2 && !mapa.has(t) && visible(n)) mapa.set(t, true);
    }
    return mapa;
  };
  const describir = (n) => {
    const e = n?.nodeType === 1 ? n : n?.parentElement;
    if (!e) return "?";
    return `${e.tagName.toLowerCase()}${e.getAttribute("aria-label") ? `[${e.getAttribute("aria-label")}]` : ""}.${String(e.className?.baseVal ?? e.className).slice(0, 60)}`;
  };
  window.__grabar = () => {
    const inicio = performance.now();
    const estado = {
      cambios: [],
      saltos: [],
      efectos: new Set(),
      cuadros: 0,
      sigue: true,
    };
    let previo = textos();
    estado.primero = previo;
    const observador = new PerformanceObserver((lista) => {
      for (const e of lista.getEntries())
        if (e.startTime >= inicio)
          estado.saltos.push({
            valor: +e.value.toFixed(3),
            ms: Math.round(e.startTime - inicio),
            que: e.sources
              .slice(0, 3)
              .map(
                (s) =>
                  `${describir(s.node)} ${Math.round(s.previousRect.top)}→${Math.round(s.currentRect.top)}`,
              ),
          });
    });
    observador.observe({ type: "layout-shift" });
    // Los controles apagados que después se prenden: cambian de color solos.
    const apagados = new Map();
    const mirarApagados = () => {
      const ms = Math.round(performance.now() - inicio);
      for (const e of document.querySelectorAll(
        "main button:disabled, main input:disabled, main select:disabled, main textarea:disabled",
      )) {
        if (!e.checkVisibility({ opacityProperty: true })) continue;
        const antes = apagados.get(e);
        apagados.set(e, { desde: antes?.desde ?? ms, hasta: ms });
      }
    };
    const cuadro = () => {
      if (!estado.sigue) return;
      estado.cuadros++;
      mirarApagados();
      const ahora = textos();
      const mas = [...ahora.keys()].filter((t) => !previo.has(t));
      const menos = [...previo.keys()].filter((t) => !ahora.has(t));
      if (mas.length || menos.length)
        estado.cambios.push({
          ms: Math.round(performance.now() - inicio),
          mas,
          menos,
        });
      previo = ahora;
      for (const a of document.getAnimations())
        if (
          a.effect?.target?.closest?.("main, dialog, [aria-modal=true]") &&
          a.playState === "running"
        )
          estado.efectos.add(a.animationName ?? a.transitionProperty);
      requestAnimationFrame(cuadro);
    };
    requestAnimationFrame(cuadro);
    window.__quieto = () =>
      performance.now() - inicio - (estado.cambios.at(-1)?.ms ?? 0);
    window.__terminar = () => {
      estado.sigue = false;
      observador.disconnect();
      const fugaces = [];
      const parpadeos = [];
      const desde = new Map();
      const falta = new Map();
      for (const { ms, mas, menos } of estado.cambios) {
        for (const t of mas) {
          if (falta.has(t))
            parpadeos.push({
              texto: t.slice(0, 90),
              sinVerse: ms - falta.get(t),
            });
          falta.delete(t);
          desde.set(t, ms);
        }
        for (const t of menos) {
          if (desde.has(t) && !estado.primero.has(t))
            fugaces.push({
              texto: t.slice(0, 90),
              desde: desde.get(t),
              duro: ms - desde.get(t),
            });
          else falta.set(t, ms);
          desde.delete(t);
        }
      }
      const final = [...previo.keys()];
      const prendidos = [...apagados]
        .filter(
          ([e, { desde, hasta }]) =>
            e.isConnected &&
            !e.matches(":disabled") &&
            hasta - desde > 60 &&
            e.checkVisibility({ opacityProperty: true }),
        )
        .map(([e, { desde, hasta }]) => ({
          texto: (
            e.getAttribute("aria-label") ||
            e.innerText ||
            e.getAttribute("placeholder") ||
            describir(e)
          )
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 60),
          desde,
          duro: hasta - desde,
        }));
      return {
        cuadros: estado.cuadros,
        // Botones y campos que estaban apagados y se prendieron solos.
        prendidos,
        // Lo que apareció y se fue antes de terminar.
        fugaces: fugaces.filter((f) => !previo.has(f.texto)),
        // Lo que estaba, se fue y volvió.
        parpadeos: parpadeos.filter((p) => previo.has(p.texto)),
        saltos: estado.saltos.filter((s) => s.valor > 0.01),
        efectos: [...estado.efectos],
        // Lo que siguió cambiando después de pasar de pantalla.
        cambios: estado.cambios.slice(0, 12).map(({ ms, mas, menos }) => ({
          ms,
          mas: mas.slice(0, 6).map((t) => t.slice(0, 60)),
          menos: menos.slice(0, 6).map((t) => t.slice(0, 60)),
        })),
        ultimoCambio: estado.cambios.at(-1)?.ms ?? 0,
        final: final.slice(0, 400),
      };
    };
  };
  /** Lo que no entra en el ancho de la pantalla, o queda cortado sin aviso. */
  window.__desbordes = () => {
    const ancho = document.documentElement.clientWidth;
    const problemas = [];
    if (document.documentElement.scrollWidth > ancho + 1)
      problemas.push({
        tipo: "página",
        sobra: document.documentElement.scrollWidth - ancho,
      });
    const conDesplazamiento = (e) => {
      for (let p = e.parentElement; p; p = p.parentElement) {
        const c = getComputedStyle(p);
        if (
          /(auto|scroll)/.test(c.overflowX) &&
          p.scrollWidth > p.clientWidth + 1
        )
          return "desplaza";
        if (/(hidden|clip)/.test(c.overflowX)) {
          const r = p.getBoundingClientRect();
          if (r.right <= ancho + 1 && r.left >= -1) return "recorta";
        }
      }
      return "";
    };
    const raiz =
      [...document.querySelectorAll("dialog[open], [aria-modal=true]")].at(
        -1,
      ) ?? document.body;
    // Lo que entra pero queda feo: un texto apretado en una columna finita y un
    // botón corto partido en dos renglones.
    const textos = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    const rango = document.createRange();
    const escritos = [];
    // Lo que se dibuja encima a propósito (menú, globito, encabezado pegado) y
    // hasta dónde se ve lo que recorta un contenedor.
    const estilos = new Map();
    const donde = (e) => {
      if (!e || !raiz.contains(e))
        return { encima: null, caja: [-1e6, -1e6, 1e6, 1e6] };
      if (estilos.has(e)) return estilos.get(e);
      const arriba = donde(e.parentElement);
      const c = getComputedStyle(e);
      const d = {
        encima: /absolute|fixed|sticky/.test(c.position) ? e : arriba.encima,
        caja: arriba.caja,
      };
      if (c.overflowX !== "visible" || c.overflowY !== "visible") {
        const r = e.getBoundingClientRect();
        d.caja = [
          Math.max(d.caja[0], r.left),
          Math.max(d.caja[1], r.top),
          Math.min(d.caja[2], r.right),
          Math.min(d.caja[3], r.bottom),
        ];
      }
      estilos.set(e, d);
      return d;
    };
    for (let n = textos.nextNode(); n; n = textos.nextNode()) {
      const texto = n.data.replace(/\s+/g, " ").trim();
      const e = n.parentElement;
      if (texto.length < 5 || !e || /^(SCRIPT|STYLE|TEXTAREA)$/.test(e.tagName))
        continue;
      if (
        !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      )
        continue;
      rango.selectNodeContents(n);
      const cajas = [...rango.getClientRects()].filter((c) => c.width > 1);
      const { encima, caja } = donde(e);
      // Una etiqueta inclinada de un gráfico ocupa un recuadro más grande que
      // lo escrito: no se puede saber si pisa a la de al lado.
      const inclinado = Math.abs(e.getCTM?.()?.b ?? 0) > 0.01;
      for (const c of inclinado ? [] : cajas) {
        const izq = Math.max(c.left, caja[0]);
        const arr = Math.max(c.top, caja[1]);
        const der = Math.min(c.right, caja[2]);
        const aba = Math.min(c.bottom, caja[3]);
        if (der - izq > 2 && aba - arr > 4)
          escritos.push({ e, texto, encima, izq, arr, der, aba });
      }
      const renglones = new Set(cajas.map((c) => Math.round(c.top))).size;
      const enBoton = e.closest("button, [role=tab]");
      const angosto = Math.max(0, ...cajas.map((c) => c.width));
      if (renglones >= 4 && angosto < 110)
        problemas.push({
          tipo: "aplastado",
          que: describir(e),
          texto: texto.slice(0, 40),
          ancho: Math.round(angosto),
          renglones,
        });
      else if (
        enBoton &&
        renglones >= 2 &&
        texto.length <= 24 &&
        // A propósito: el nombre de un producto, una tarjeta que se toca y las
        // pestañas de igual ancho.
        !enBoton.matches(
          "[class*=line-clamp], [class*=items-start], [class*=leading-4], [class*=flex-col]",
        )
      )
        problemas.push({
          tipo: "botón partido",
          que: describir(enBoton),
          texto: texto.slice(0, 40),
        });
    }
    // Dos textos uno arriba del otro: no se lee ninguno.
    escritos.sort((a, b) => a.arr - b.arr);
    escritos.forEach((a, i) => {
      for (let j = i + 1; j < escritos.length; j++) {
        const b = escritos[j];
        const alto = Math.min(a.aba, b.aba) - b.arr;
        if (alto < 5) {
          if (b.arr >= a.aba) break;
          continue;
        }
        const largo = Math.min(a.der, b.der) - Math.max(a.izq, b.izq);
        if (largo < 5 || a.encima !== b.encima || a.e === b.e) continue;
        problemas.push({
          tipo: "encimado",
          que: describir(b.e),
          texto: `${a.texto.slice(0, 30)} / ${b.texto.slice(0, 30)}`,
          sobra: Math.round(largo),
        });
      }
    });
    for (const e of raiz.querySelectorAll(
      "button, a, input, select, textarea, h1, h2, h3, h4, p, label, td, th, img, [role=button], [role=tab]",
    )) {
      if (
        !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      )
        continue;
      const r = e.getBoundingClientRect();
      if (r.width < 3 || r.height < 3) continue;
      if (r.right > ancho + 1 || r.left < -1) {
        // Una cinta corrida entra y sale de la pantalla a propósito.
        if (e.closest("[class*=cinta-marcas], [class*=cinta-avisos]")) continue;
        const c = conDesplazamiento(e);
        if (c === "desplaza") continue;
        problemas.push({
          tipo: c || "afuera",
          que: describir(e),
          texto: (e.innerText ?? "").slice(0, 40),
          izq: Math.round(r.left),
          der: Math.round(r.right),
        });
        continue;
      }
      // Un control cortado por un contenedor que no desplaza.
      if (/^(BUTTON|A|INPUT|SELECT)$/.test(e.tagName))
        for (
          let p = e.parentElement;
          p && p !== document.body;
          p = p.parentElement
        ) {
          const c = getComputedStyle(p);
          if (/(auto|scroll)/.test(c.overflowX)) break;
          if (/(hidden|clip)/.test(c.overflowX)) {
            const caja = p.getBoundingClientRect();
            if (r.right > caja.right + 2 || r.left < caja.left - 2) {
              problemas.push({
                tipo: "cortado",
                que: describir(e),
                texto: (e.innerText ?? "").slice(0, 40),
                sobra: Math.round(
                  Math.max(r.right - caja.right, caja.left - r.left),
                ),
              });
              break;
            }
          }
        }
      // Texto que se sale de su propio botón o etiqueta.
      if (
        /^(BUTTON|A|TD|TH|H1|H2|H3)$/.test(e.tagName) &&
        e.scrollWidth > e.clientWidth + 2 &&
        e.clientWidth > 0
      ) {
        const c = getComputedStyle(e);
        // Un globito con número (posición absoluta) asoma a propósito.
        const asoma = [...e.querySelectorAll("*")].some(
          (h) =>
            getComputedStyle(h).position === "absolute" &&
            h.getBoundingClientRect().right > r.right,
        );
        if (c.overflowX === "visible" && c.display !== "inline" && !asoma)
          problemas.push({
            tipo: "texto",
            que: describir(e),
            texto: (e.innerText ?? "").slice(0, 40),
            sobra: e.scrollWidth - e.clientWidth,
          });
      }
    }
    const vistos = new Set();
    return problemas
      .filter((p) => {
        const clave = p.tipo + p.que;
        return !vistos.has(clave) && vistos.add(clave);
      })
      .slice(0, 25);
  };
}

const sigueAbierto = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
};

/**
 * Un robot cortado por la mitad no llega a borrar su perfil, y cada uno pesa
 * unos 300 MB (37 en un día fueron 11 GB): el siguiente borra los de procesos
 * que ya no están.
 */
export function borrarPerfilesSueltos(carpeta) {
  if (!existsSync(carpeta)) return;
  for (const nombre of readdirSync(carpeta)) {
    const pid = Number(/^perfil-\d+-(\d+)$/.exec(nombre)?.[1]);
    if (!pid || sigueAbierto(pid)) continue;
    try {
      rmSync(join(carpeta, nombre), { recursive: true, force: true });
    } catch {
      // Todavía lo usa el navegador: queda para la próxima.
    }
  }
}

export async function abrirNavegador({
  puerto = 9250,
  ancho = 1600,
  alto = 900,
} = {}) {
  const ejecutable = [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  ].find((c) => existsSync(c));
  if (!ejecutable) throw new Error("No encontré Edge ni Chrome.");
  const carpeta = join(raiz, ".cache/titileos");
  borrarPerfilesSueltos(carpeta);
  const perfil = join(carpeta, `perfil-${puerto}-${process.pid}`);
  const proceso = spawn(
    ejecutable,
    [
      "--headless=new",
      `--remote-debugging-port=${puerto}`,
      `--user-data-dir=${perfil}`,
      "--no-first-run",
      "--mute-audio",
      `--window-size=${ancho},${alto}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  let objetivo;
  for (let i = 0; i < 60 && !objetivo; i++) {
    objetivo = await fetch(`http://127.0.0.1:${puerto}/json`)
      .then((r) => r.json())
      .then((l) => l.find((t) => t.type === "page"))
      .catch(() => undefined);
    if (!objetivo) await dormir(300);
  }
  const ws = new WebSocket(objetivo.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let siguiente = 0;
  const pendientes = new Map();
  const red = { enCurso: new Map(), ultimo: Date.now(), errores: [] };
  const consola = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) {
      const p = pendientes.get(d.id);
      pendientes.delete(d.id);
      return d.error
        ? p?.reject(new Error(d.error.message))
        : p?.resolve(d.result);
    }
    const p = d.params;
    if (
      d.method === "Network.requestWillBeSent" &&
      p.request.url.includes("/api/v1/")
    ) {
      red.enCurso.set(p.requestId, p.request.method + " " + p.request.url);
      red.ultimo = Date.now();
    }
    if (d.method === "Network.responseReceived" && p.response.status >= 400)
      red.errores.push(
        `${p.response.status} ${red.enCurso.get(p.requestId) ?? p.response.url}`,
      );
    if (
      d.method === "Network.loadingFinished" ||
      d.method === "Network.loadingFailed"
    ) {
      if (red.enCurso.delete(p.requestId)) red.ultimo = Date.now();
    }
    // Al recargar, los pedidos de la página anterior se cancelan sin avisar: si
    // no, `quieto` los esperaba para siempre.
    if (d.method === "Page.frameNavigated" && !p.frame.parentId)
      red.enCurso.clear();
    if (d.method === "Runtime.exceptionThrown")
      consola.push(
        "EXCEPCIÓN " +
          (
            p.exceptionDetails.exception?.description ?? p.exceptionDetails.text
          ).slice(0, 400),
      );
    if (
      d.method === "Runtime.consoleAPICalled" &&
      ["error", "warning"].includes(p.type)
    )
      consola.push(
        p.type +
          " " +
          p.args
            .map((a) => a.value ?? a.description ?? "")
            .join(" ")
            .slice(0, 400),
      );
    if (d.method === "Page.javascriptDialogOpening")
      void enviar("Page.handleJavaScriptDialog", { accept: true });
  };
  const enviar = (method, params = {}) => {
    const id = ++siguiente;
    ws.send(JSON.stringify({ id, method, params }));
    return new Promise((ok, mal) => {
      // Si la página se recarga justo en ese momento la respuesta no llega
      // nunca: sin este límite el recorrido quedaba esperando para siempre.
      const limite = setTimeout(() => {
        pendientes.delete(id);
        mal(new Error(`${SIN_RESPUESTA} (${method})`));
      }, 60_000);
      pendientes.set(id, {
        resolve: (v) => (clearTimeout(limite), ok(v)),
        reject: (e) => (clearTimeout(limite), mal(e)),
      });
    });
  };
  const evaluar = async (expresion) => {
    const pedir = () =>
      enviar("Runtime.evaluate", {
        expression: expresion,
        awaitPromise: true,
        returnByValue: true,
      });
    const r = await pedir().catch((e) => {
      if (e.message?.startsWith(SIN_RESPUESTA)) return pedir();
      throw e;
    });
    if (r.exceptionDetails)
      throw new Error(
        r.exceptionDetails.exception?.description ?? "error en la página",
      );
    return r.result.value;
  };
  for (const d of ["Page", "Network", "Runtime"]) await enviar(`${d}.enable`);
  await enviar("Page.addScriptToEvaluateOnNewDocument", {
    source: `(${instalarGrabador.toString()})();`,
  });
  const nav = {
    red,
    consola,
    enviar,
    evaluar,
    async ir(url) {
      await enviar("Page.navigate", { url });
      await dormir(200);
    },
    async medidas(w, h, movil = false) {
      await enviar("Emulation.setDeviceMetricsOverride", {
        width: w,
        height: h,
        deviceScaleFactor: 1,
        mobile: movil,
      });
      await enviar("Emulation.setTouchEmulationEnabled", { enabled: movil });
      await dormir(120);
    },
    async quieto(calma = 250, tope = 6000) {
      const t = Date.now();
      while (
        Date.now() - t < tope &&
        (red.enCurso.size || Date.now() - red.ultimo < calma)
      )
        await dormir(40);
    },
    async esperar(expresion, tope = 10000) {
      const t = Date.now();
      while (Date.now() - t < tope) {
        if (await evaluar(`!!(${expresion})`).catch(() => false)) return true;
        await dormir(80);
      }
      return false;
    },
    async captura(archivo, completa = false) {
      const { data } = await enviar("Page.captureScreenshot", {
        format: "jpeg",
        quality: 72,
        captureBeyondViewport: completa,
      });
      mkdirSync(dirname(archivo), { recursive: true });
      writeFileSync(archivo, Buffer.from(data, "base64"));
    },
    /** Un clic de verdad (mouse), para que cuenten foco, hover y arrastre. */
    async clic(x, y) {
      for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
        await enviar("Input.dispatchMouseEvent", {
          type,
          x,
          y,
          button: "left",
          clickCount: 1,
        });
    },
    async tecla(key, code = key, vk = 0) {
      for (const type of ["keyDown", "keyUp"])
        await enviar("Input.dispatchKeyEvent", {
          type,
          key,
          code,
          windowsVirtualKeyCode: vk,
        });
    },
    /** Graba mientras corre `accion` y hasta que lo que se ve queda quieto
     * (la red no sirve de medida: las precargas de fondo la usan siempre). */
    async grabando(accion, { minimo = 500, calma = 900, tope = 5000 } = {}) {
      const errores = red.errores.length;
      const avisos = consola.length;
      const t = Date.now();
      await evaluar("window.__grabar()");
      await accion();
      await dormir(minimo);
      while (
        Date.now() - t < tope &&
        (await evaluar("window.__quieto?.() ?? 0")) < calma
      )
        await dormir(60);
      const r = await evaluar("window.__terminar()");
      return {
        ...r,
        ms: Date.now() - t,
        errores: red.errores.slice(errores),
        consola: consola.slice(avisos),
      };
    },
    async cerrar() {
      ws.close();
      try {
        execFileSync("taskkill", ["/PID", String(proceso.pid), "/T", "/F"], {
          stdio: "ignore",
        });
      } catch {}
      await dormir(400);
      rmSync(perfil, {
        recursive: true,
        force: true,
        maxRetries: 20,
        retryDelay: 250,
      });
    },
  };
  return nav;
}

const PONER = `const poner=(e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));};`;
/** Código de 6 dígitos de una clave de autenticación (RFC 6238). */
function codigoDe(clave) {
  const bits = [...clave.replace(/[^A-Z2-7]/gi, "").toUpperCase()]
    .map((c) =>
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
        .indexOf(c)
        .toString(2)
        .padStart(5, "0"),
    )
    .join("");
  const bytes = Buffer.from(
    (bits.match(/.{8}/g) ?? []).map((b) => Number.parseInt(b, 2)),
  );
  const vuelta = Buffer.alloc(8);
  vuelta.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const firma = createHmac("sha1", bytes).update(vuelta).digest();
  const desde = firma[19] & 15;
  return String((firma.readUInt32BE(desde) & 0x7fffffff) % 1_000_000).padStart(
    6,
    "0",
  );
}

/**
 * La cuenta de plataforma pide un segundo paso. La primera vez se da de alta
 * como lo haría una persona y la clave, que sólo sirve en la base de prueba,
 * queda en .cache para los ingresos siguientes.
 */
export async function pasarCodigo(nav) {
  const PIDE = "document.querySelector('input[autocomplete=one-time-code]')";
  await nav.esperar(
    `${PIDE} || [...document.querySelectorAll('button')].some(b=>b.innerText.trim()==='Empezar') || document.querySelector('nav button')`,
    20000,
  );
  if (await nav.evaluar("!!document.querySelector('nav button')")) return;
  if (!(await nav.evaluar(`!!${PIDE}`))) {
    await nav.evaluar(
      "[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Empezar').click()",
    );
    await nav.esperar(PIDE, 10000);
    const clave = await nav.evaluar(
      "document.querySelector('p.font-mono').innerText.trim()",
    );
    mkdirSync(dirname(CLAVE_DE_PLATAFORMA), { recursive: true });
    writeFileSync(CLAVE_DE_PLATAFORMA, clave);
  }
  // Cada código vale una sola vez: si otro recorrido usó el de esta media
  // vuelta de reloj, se espera al siguiente.
  for (let intento = 0; intento < 3; intento++) {
    const codigo = codigoDe(readFileSync(CLAVE_DE_PLATAFORMA, "utf8"));
    await nav.evaluar(
      `(()=>{${PONER}const e=${PIDE};poner(e,'${codigo}');e.form.requestSubmit();})()`,
    );
    if (await nav.esperar(`!${PIDE}`, 4000)) return;
    await dormir(30_500 - (Date.now() % 30_000));
  }
}

export async function entrar(
  nav,
  usuario,
  clave,
  base = "http://127.0.0.1:4180/",
) {
  await nav.ir(base);
  if (
    !(await nav.esperar(
      "document.querySelector('input[autocomplete=username]')",
      20000,
    ))
  )
    throw new Error("No apareció el ingreso");
  await nav.evaluar(
    `(()=>{${PONER}poner(document.querySelector('input[autocomplete=username]'),${JSON.stringify(usuario)});const c=document.querySelector('input[type=password]');poner(c,${JSON.stringify(clave)});c.form.requestSubmit();})()`,
  );
  if (usuario.startsWith("plataforma@")) await pasarCodigo(nav);
  if (
    !(await nav.esperar(
      "!document.querySelector('input[type=password]') && document.querySelector('nav button, nav a')",
      20000,
    ))
  )
    throw new Error(
      "No se pudo entrar: " +
        (await nav.evaluar("document.body.innerText.slice(0,300)")),
    );
}
