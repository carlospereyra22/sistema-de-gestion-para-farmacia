// Prueba del catálogo público (SISTEMA-194): cada página, sin entrar y con un
// cliente adentro, en varios anchos y mirando cuadro por cuadro lo que aparece
// y se va. Necesita el entorno andando: node scripts/fluidez/entorno.mjs
//
//   node scripts/probar-titileos-catalogo.mjs [--modo anchos|titileos|vuelta]
//        [--slug prueba-central] [--anchos 1440,1024,768,390,360]
//        [--paginas "productos,carrito"] [--sin-entrar] [--demora 350]
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { abrirNavegador, dormir } from "./fluidez/navegador.mjs";

const raiz = resolve(import.meta.dirname, "..");
const salida = join(raiz, ".cache/titileos/capturas-catalogo");
mkdirSync(salida, { recursive: true });
const opcion = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : d;
};
// «vuelta»: en la segunda página, con la lista a media altura, va al carrito y
// vuelve con Atrás y con «Seguir comprando». Tiene que quedar todo igual y en un
// solo cambio. Y lo escrito en el carrito sigue al volver de otra página.
const modo = opcion("modo", "anchos");
const slug = opcion("slug", "prueba-central");
const usuario = opcion("usuario", "portal@fluidez.local");
const CLAVE = "clave-de-la-prueba-de-fluidez-1234";
const demora = modo !== "anchos" ? Number(opcion("demora", 350)) : 0;
const anchos = opcion(
  "anchos",
  modo !== "anchos" ? "1440,390" : "1440,1024,768,390,360",
)
  .split(",")
  .map(Number);
const conSesion = !process.argv.includes("--sin-entrar");
const PUBLICAS = [
  "",
  "buscar?q=ibuprofeno",
  "productos",
  "ofertas",
  "juegos",
  "carrito",
];
const paginas =
  opcion("paginas", "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (p === "inicio" ? "" : p)) ?? [];
const lista = paginas.length
  ? paginas
  : conSesion
    ? [...PUBLICAS, "pedidos", "cuenta"]
    : [...PUBLICAS, "ingresar", "registrarme", "olvide"];

const VACIO =
  /^(no hay|no se encontr|no tenés|sin (resultados|datos|productos|pedidos|stock)|todavía no|aún no|ning[uú]n|0 [a-zá]+|tu carrito está vacío)/i;
const BASE = `http://127.0.0.1:4181/${slug}`;
const nav = await abrirNavegador({ puerto: Number(opcion("puerto", 9260)) });
let fallas = 0;
const control = (q) => fetch(`http://127.0.0.1:4181/__control?${q}`);

/** Recarga la página y mira desde su primer dibujo. */
async function recargando(pagina) {
  const errores = nav.red.errores.length;
  const avisos = nav.consola.length;
  const t = Date.now();
  await nav.ir(`${BASE}/${pagina}`);
  await dormir(700);
  while (
    Date.now() - t < 9000 &&
    (await nav.evaluar("window.__quieto?.() ?? 0")) < 900
  )
    await dormir(60);
  return {
    ...(await nav.evaluar("window.__terminar()")),
    ms: Date.now() - t,
    errores: nav.red.errores.slice(errores),
    consola: nav.consola.slice(avisos),
  };
}

/** Cambia de página sin recargar, como al tocar un enlace. */
const ir = (pagina) =>
  nav.evaluar(
    `history.pushState({key:Math.random().toString(36).slice(2)},"",${JSON.stringify(`/${slug}${pagina ? `/${pagina}` : ""}`)});dispatchEvent(new PopStateEvent("popstate"))`,
  );
const nombre = (pagina) => pagina || "inicio";

/**
 * `porEnlace`: al pasar de una página a otra el ancho del contenido puede ser
 * otro (eso no es un salto). `primeraVez`: lo que está en las dos páginas deja
 * de verse mientras llegan los datos de la nueva; al volver ya no puede pasar.
 */
function anotar(donde, r, { porEnlace = false, primeraVez = false } = {}) {
  const vacios = r.fugaces.filter((f) => VACIO.test(f.texto));
  const otros = r.fugaces.filter((f) => !VACIO.test(f.texto) && f.duro < 1200);
  const saltos = r.saltos.filter(
    (s) =>
      s.valor > 0.03 &&
      // El cambio de página en sí: otro ancho, otro largo y el pie en otro lado.
      !(porEnlace && s.ms < 150 && /^(main|footer)\./.test(String(s.que?.[0]))),
  );
  const parpadeos = primeraVez ? [] : r.parpadeos.filter((p) => p.sinVerse > 0);
  const prendidos = modo === "vuelta" ? (r.prendidos ?? []) : [];
  if (
    !vacios.length &&
    !prendidos.length &&
    !otros.length &&
    !saltos.length &&
    !parpadeos.length &&
    !r.errores.length &&
    !r.consola.length
  )
    return;
  fallas +=
    vacios.length + parpadeos.length + r.errores.length + prendidos.length;
  console.log(`\n${donde} (${r.ms} ms)`);
  for (const v of vacios)
    console.log(`  VACÍO FUGAZ «${v.texto}» a los ${v.desde} ms, ${v.duro} ms`);
  for (const p of prendidos.slice(0, 5))
    console.log(`  SE PRENDE «${p.texto}» después de ${p.duro} ms apagado`);
  for (const p of parpadeos.slice(0, 5))
    console.log(`  PARPADEA «${p.texto}» ${p.sinVerse} ms sin verse`);
  for (const v of otros.slice(0, 5))
    console.log(`  fugaz «${v.texto}» ${v.desde}+${v.duro} ms`);
  for (const s of saltos.slice(0, 3))
    console.log(
      `  salto ${s.valor.toFixed(3)} a los ${s.ms} ms: ${(s.que ?? []).slice(0, 2).join(" | ")}`,
    );
  for (const e of new Set(r.errores)) console.log("  API", e);
  for (const e of new Set(r.consola)) console.log("  consola", e);
}

/** Lo que se ve de una lista: página, filtros, altura y primeros productos. */
const PUESTO = `JSON.stringify({
  direccion: location.pathname + location.search,
  altura: Math.round(scrollY / 4) * 4,
  pagina: document.querySelector('main [aria-current=page]')?.innerText ?? "",
  prendidos: [...document.querySelectorAll('main [aria-checked=true]')].map(e=>(e.getAttribute('aria-label')||e.innerText).trim()).join(),
  productos: [...document.querySelectorAll('main li h3, main li p')].slice(0, 3).map(e=>e.innerText).join(),
})`;
const enlaceQueTermina = (fin) =>
  nav.evaluar(
    `(()=>{const e=[...document.querySelectorAll('a')].find(a=>a.checkVisibility()&&new URL(a.href).pathname===${JSON.stringify(`/${slug}${fin}`)});e?.click();return !!e})()`,
  );
const tocar = (selector) =>
  nav.evaluar(
    `(()=>{const e=[...document.querySelectorAll(${JSON.stringify(selector)})].find(e=>e.checkVisibility());e?.click();return !!e})()`,
  );
const mirar = () =>
  nav.evaluar(
    `window.__estados=[];(function f(){const s=${PUESTO};if(window.__estados.at(-1)!==s)window.__estados.push(s);window.__cuadro=requestAnimationFrame(f)})();1`,
  );
/** Lo que se vio, un renglón por cambio. La dirección cambia un cuadro antes
 * que la pantalla: eso no se ve y no cuenta como un paso más. */
const mirado = async () => {
  const estados = JSON.parse(
    await nav.evaluar(
      "cancelAnimationFrame(window.__cuadro),JSON.stringify(window.__estados)",
    ),
  );
  const visto = (estado) => estado.replace(/"direccion":"[^"]*",/, "");
  return estados.filter(
    (estado, i) => i === 0 || visto(estado) !== visto(estados[i - 1]),
  );
};

async function idaYVuelta(ancho) {
  for (const pagina of lista.filter((p) => p !== "carrito")) {
    for (const como of ["Atrás", "Seguir comprando"]) {
      await ir(pagina);
      await dormir(900);
      await nav.quieto();
      if (!(await tocar('main button[aria-label="Página 2"]'))) {
        console.log(`${nombre(pagina)} a ${ancho} px: tiene una sola página`);
        break;
      }
      await dormir(1400);
      await nav.evaluar("scrollTo({top:900,behavior:'instant'})");
      await dormir(300);
      const antes = await nav.evaluar(PUESTO);
      if (!(await enlaceQueTermina("/carrito"))) {
        fallas++;
        console.log(`\n${nombre(pagina)} a ${ancho} px: sin enlace al carrito`);
        break;
      }
      await dormir(900);
      const arriba = await nav.evaluar("scrollY");
      await mirar();
      if (como === "Atrás") await nav.evaluar("history.back()");
      else await tocar('main a[aria-label="Seguir comprando"]');
      await dormir(1300);
      const estados = await mirado();
      // El carrito, y de ahí directo a lo que se había dejado.
      if (arriba === 0 && estados.length <= 2 && estados.at(-1) === antes)
        continue;
      fallas++;
      console.log(
        `\n${nombre(pagina)} a ${ancho} px, con ${como}: NO QUEDÓ IGUAL (el carrito abrió a ${arriba} px)\n  antes ${antes}`,
      );
      for (const e of estados.slice(0, 6)) console.log("  ", e);
    }
  }
  // Lo escrito en el carrito.
  await ir("carrito");
  await dormir(900);
  await nav.captura(join(salida, `vuelta-carrito-${ancho}.jpg`));
  await nav.evaluar(
    `(()=>{const e=document.querySelector('main textarea');if(!e)return;Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,'Tocar timbre 2');e.dispatchEvent(new Event('input',{bubbles:true}))})()`,
  );
  const elegido = `JSON.stringify([...document.querySelectorAll('main textarea, main input, main [aria-pressed=true], main [aria-checked=true]')].filter(e=>e.checkVisibility()).map(e=>e.value||e.innerText.trim()))`;
  await dormir(200);
  const antes = await nav.evaluar(elegido);
  await ir("productos");
  await dormir(700);
  await ir("carrito");
  await dormir(700);
  const ahora = await nav.evaluar(elegido);
  if (antes !== ahora || !antes.includes("Tocar timbre 2")) {
    fallas++;
    console.log(
      `\ncarrito a ${ancho} px: NO QUEDÓ IGUAL\n  antes ${antes}\n  ahora ${ahora}`,
    );
  }
}

async function ingresar() {
  await nav.ir(`${BASE}/ingresar`);
  await nav.esperar("document.querySelector('input[type=password]')", 10000);
  await nav.evaluar(`(()=>{
    const poner=(e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));};
    const clave=document.querySelector('input[type=password]');
    const usuario=[...clave.form.querySelectorAll('input')].find((i)=>i!==clave);
    poner(usuario,${JSON.stringify(usuario)}); poner(clave,${JSON.stringify(CLAVE)});
    clave.form.requestSubmit();
  })()`);
  if (
    !(await nav.esperar(
      "!document.querySelector('input[type=password]')",
      9000,
    ))
  )
    throw new Error("No se pudo entrar al catálogo");
  await nav.quieto();
}

try {
  await control("");
  await nav.medidas(1440, 900);
  if (conSesion) await ingresar();
  // Dos productos en el carrito, para ver sus páginas llenas.
  await nav.ir(BASE);
  await nav.quieto();
  for (const i of [0, 1]) {
    await nav.evaluar(
      `[...document.querySelectorAll('main button, article button')].filter(b=>/^(agregar|comprar)/i.test((b.getAttribute('aria-label')||b.innerText).trim())&&!b.disabled)[${i}]?.click()`,
    );
    await dormir(400);
  }
  // La demora va en este navegador: no frena a otro recorrido.
  if (demora)
    await nav.enviar("Page.addScriptToEvaluateOnNewDocument", {
      source: `{const real=window.fetch;window.fetch=async(p,o)=>{
        if(String(p?.url??p).includes("/api/v1/")) await new Promise(r=>setTimeout(r,${demora}));
        return real(p,o);
      }}`,
    });
  if (modo === "titileos")
    await nav.enviar("Page.addScriptToEvaluateOnNewDocument", {
      source: "addEventListener('DOMContentLoaded',()=>window.__grabar?.())",
    });
  for (const ancho of anchos) {
    await nav.medidas(ancho, ancho < 800 ? 800 : 900, ancho < 800);
    if (modo === "vuelta") {
      await idaYVuelta(ancho);
      continue;
    }
    if (modo === "titileos") {
      // Primera visita, con la página recargada, y después por enlaces.
      for (const pagina of lista)
        anotar(
          `${nombre(pagina)} a ${ancho} px (recargando)`,
          await recargando(pagina),
        );
      for (const primeraVez of [true, false])
        for (const pagina of lista)
          anotar(
            `${nombre(pagina)} a ${ancho} px${primeraVez ? "" : " (al volver)"}`,
            await nav.grabando(() => ir(pagina), { minimo: 600 }),
            { porEnlace: true, primeraVez },
          );
      continue;
    }
    for (const pagina of lista) {
      await ir(pagina);
      await dormir(500);
      await nav.quieto();
      const d = await nav.evaluar("window.__desbordes()");
      if (d.length) {
        fallas++;
        console.log(`\n${nombre(pagina)} a ${ancho} px`);
        for (const p of d.slice(0, 6)) console.log("  ", JSON.stringify(p));
      }
      await nav.captura(
        join(
          salida,
          `${conSesion ? "cliente" : "visita"}-${nombre(pagina).replace(/[^\p{L}\p{N}]+/gu, "-")}-${ancho}.jpg`,
        ),
      );
    }
  }
} catch (error) {
  fallas++;
  console.error(error);
} finally {
  await control("").catch(() => undefined);
  await nav.cerrar();
}
console.log(fallas ? `\nFALLA: ${fallas} para revisar.` : "\nOK.");
process.exit(fallas ? 1 : 0);
