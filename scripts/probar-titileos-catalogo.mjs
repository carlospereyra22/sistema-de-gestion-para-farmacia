// Prueba del catálogo público (SISTEMA-194): cada página, sin entrar y con un
// cliente adentro, en varios anchos y mirando cuadro por cuadro lo que aparece
// y se va. Necesita el entorno andando: node scripts/fluidez/entorno.mjs
//
//   node scripts/probar-titileos-catalogo.mjs [--modo anchos|titileos]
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
const modo = opcion("modo", "anchos");
const slug = opcion("slug", "prueba-central");
const usuario = opcion("usuario", "portal@fluidez.local");
const CLAVE = "clave-de-la-prueba-de-fluidez-1234";
const demora = modo === "titileos" ? Number(opcion("demora", 350)) : 0;
const anchos = opcion(
  "anchos",
  modo === "titileos" ? "1440,390" : "1440,1024,768,390,360",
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
    `history.pushState({},"",${JSON.stringify(`/${slug}${pagina ? `/${pagina}` : ""}`)});dispatchEvent(new PopStateEvent("popstate"))`,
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
      s.valor > 0.03 && !(porEnlace && String(s.que?.[0]).startsWith("main.")),
  );
  const parpadeos = primeraVez ? [] : r.parpadeos.filter((p) => p.sinVerse > 0);
  if (
    !vacios.length &&
    !otros.length &&
    !saltos.length &&
    !parpadeos.length &&
    !r.errores.length &&
    !r.consola.length
  )
    return;
  fallas += vacios.length + parpadeos.length + r.errores.length;
  console.log(`\n${donde} (${r.ms} ms)`);
  for (const v of vacios)
    console.log(`  VACÍO FUGAZ «${v.texto}» a los ${v.desde} ms, ${v.duro} ms`);
  for (const p of parpadeos.slice(0, 5))
    console.log(`  PARPADEA «${p.texto}» ${p.sinVerse} ms sin verse`);
  for (const v of otros.slice(0, 5))
    console.log(`  fugaz «${v.texto}» ${v.desde}+${v.duro} ms`);
  for (const s of saltos.slice(0, 3))
    console.log(
      `  salto ${s.valor.toFixed(3)} a los ${s.cuando ?? s.desde ?? "?"} ms: ${(s.que ?? []).slice(0, 2).join(" | ")}`,
    );
  for (const e of new Set(r.errores)) console.log("  API", e);
  for (const e of new Set(r.consola)) console.log("  consola", e);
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
  await nav.ir(`${BASE}/productos`);
  await nav.quieto();
  for (const i of [0, 1]) {
    await nav.evaluar(
      `[...document.querySelectorAll('main button, article button')].filter(b=>/^agregar/i.test((b.getAttribute('aria-label')||b.innerText).trim())&&!b.disabled)[${i}]?.click()`,
    );
    await dormir(400);
  }
  if (demora) await control(`demora=${demora}`);
  if (modo === "titileos")
    await nav.enviar("Page.addScriptToEvaluateOnNewDocument", {
      source: "addEventListener('DOMContentLoaded',()=>window.__grabar?.())",
    });
  for (const ancho of anchos) {
    await nav.medidas(ancho, ancho < 800 ? 800 : 900, ancho < 800);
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
