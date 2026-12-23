// Prueba de titileos (SISTEMA-194, pedido del usuario: "aparecen de la nada
// las palabras No hay productos… cuidar eso en todos los módulos").
//
// Entra a cada pantalla con la red demorada y mira cuadro por cuadro qué se
// dibuja: un cartel que aparece y se va, algo que estaba y parpadea, y lo que
// salta de lugar. Después toca pestañas, filtros, páginas y botones.
// Necesita el entorno andando: node scripts/fluidez/entorno.mjs
//
//   node scripts/probar-titileos.mjs [--usuario panalera] [--pantallas "Productos,Caja"]
//        [--modo entrar|adentro|anchos] [--demora 350] [--capturas]
//        [--ancho 390] (recorre por dentro con ese ancho, como un celular)
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { abrirNavegador, dormir, entrar } from "./fluidez/navegador.mjs";

const raiz = resolve(import.meta.dirname, "..");
const salida = join(raiz, ".cache/titileos");
const opcion = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : d;
};
const CLAVE = "clave-de-la-prueba-de-fluidez-1234";
const usuario = opcion("usuario", "duenio");
const modo = opcion("modo", "entrar");
const demora = Number(opcion("demora", 350));
const puerto = Number(opcion("puerto", 9250));
const ancho = Number(opcion("ancho", 0));
const pedidas = opcion("pantallas", "")
  ?.split(",")
  .map((s) => s.trim())
  .filter(Boolean);
// Los anchos no usan la demora: así pueden correr junto con otro recorrido.
const control = async (q) =>
  modo === "anchos" ? undefined : fetch(`http://127.0.0.1:4180/__control?${q}`);
// Un cartel de vacío que se va solo es siempre una falla. «Cargando…» sólo si
// se ve menos de lo que se llega a leer.
const VACIO =
  /^(no hay|no se encontr|no tenés|sin (resultados|datos|productos|ventas|movimientos|pedidos|stock|clientes)|todavía no|aún no|ningun|0 [a-zá]+)/i;

const nav = await abrirNavegador({ puerto });
const informe = [];
let fallas = 0;
function anotar(donde, r) {
  const vacios = r.fugaces.filter((f) => VACIO.test(f.texto));
  const otros = r.fugaces.filter((f) => !VACIO.test(f.texto) && f.duro < 1200);
  const saltos = r.saltos.filter((s) => s.valor > 0.03);
  const parpadeos = r.parpadeos.filter((p) => p.sinVerse > 0);
  if (
    vacios.length ||
    saltos.length ||
    parpadeos.length ||
    otros.length ||
    r.errores.length ||
    r.consola.length
  ) {
    fallas += vacios.length + parpadeos.length + r.errores.length;
    console.log(`\n${donde} (${r.ms} ms)`);
    for (const v of vacios)
      console.log(
        `  VACÍO FUGAZ «${v.texto}» a los ${v.desde} ms, ${v.duro} ms`,
      );
    for (const v of parpadeos.slice(0, 6))
      console.log(`  PARPADEA «${v.texto}» ${v.sinVerse} ms sin verse`);
    if (parpadeos.length > 6) console.log(`  … y ${parpadeos.length - 6} más`);
    for (const v of otros.slice(0, 6))
      console.log(`  fugaz «${v.texto}» ${v.desde}+${v.duro} ms`);
    if (otros.length > 6) console.log(`  … y ${otros.length - 6} más`);
    for (const s of saltos.slice(0, 4))
      console.log(`  salto ${s.valor} a los ${s.ms} ms: ${s.que.join(" | ")}`);
    for (const e of new Set(r.errores))
      console.log("  API", e.replace(/https?:\/\/[^/]+\/api\/v1/, ""));
    for (const e of new Set(r.consola)) console.log("  consola", e);
  }
  informe.push({ donde, ...r, final: undefined });
}

// El nombre puede traer lo pendiente: «Catálogo online, 3 pedidos nuevos».
const LLAMADO = (pantalla) =>
  `(b.getAttribute('aria-label')??'').split(",")[0]===${JSON.stringify(pantalla)}`;
const MENU = `[...document.querySelectorAll('nav[aria-label="Operación"] button, nav[aria-label="Administración"] button, nav[aria-label="Secciones de la plataforma"] button, nav[aria-label="Herramientas"] button')]`;
async function abrir(pantalla) {
  if (["Tesorería", "Contabilidad"].includes(pantalla)) {
    await nav.evaluar(
      `${MENU}.find(b=>b.getAttribute('aria-label')==='Finanzas').click()`,
    );
    await nav.esperar("document.querySelector('[role=menuitem]')", 3000);
    return nav.evaluar(
      `[...document.querySelectorAll('[role=menuitem]')].find(b=>b.innerText.includes(${JSON.stringify(pantalla)})).click()`,
    );
  }
  await nav.esperar(`${MENU}.some(b=>${LLAMADO(pantalla)})`, 8000);
  return nav.evaluar(`${MENU}.find(b=>${LLAMADO(pantalla)}).click()`);
}

/** Botones y pestañas de la pantalla (o del diálogo abierto), uno de cada clase. */
const CONTROLES = `(() => {
  const dialogo=[...document.querySelectorAll("dialog[open], [aria-modal=true]")].at(-1);
  const zona=dialogo ?? document.querySelector(".workspace-content") ?? document.querySelector("main") ?? document.body;
  const nombres=new Map();
  return [...zona.querySelectorAll('button, [role=tab], [role=switch], summary')].map((e)=>{
    if(e.disabled||!e.checkVisibility({opacityProperty:true,visibilityProperty:true})) return null;
    const nombre=(e.getAttribute("aria-label")||e.innerText||e.title||"").replace(/\\s+/g," ").trim().slice(0,60);
    if(!nombre) return null;
    // Uno por clase: los de cada renglón se repiten con otro nombre u otro número.
    const enFila=!!e.closest("tbody, li, [role=listitem], article");
    const clase=(enFila?"fila:"+(e.innerText||nombre).split(" ").slice(0,2).join(" ")+e.className.slice(0,40):nombre.replace(/[0-9]+/g,"#"));
    const n=(nombres.get(clase)??0)+1; nombres.set(clase,n);
    return n>1?null:{nombre,clase};
  }).filter(Boolean);
})()`;
const tocar = (clase) =>
  nav.evaluar(`(() => {
  const dialogo=[...document.querySelectorAll("dialog[open], [aria-modal=true]")].at(-1);
  const zona=dialogo ?? document.querySelector(".workspace-content") ?? document.querySelector("main") ?? document.body;
  const e=[...zona.querySelectorAll('button, [role=tab], [role=switch], summary')].find((e)=>{
    if(e.disabled||!e.checkVisibility({opacityProperty:true,visibilityProperty:true})) return false;
    const nombre=(e.getAttribute("aria-label")||e.innerText||e.title||"").replace(/\\s+/g," ").trim().slice(0,60);
    const enFila=!!e.closest("tbody, li, [role=listitem], article");
    return (enFila?"fila:"+(e.innerText||nombre).split(" ").slice(0,2).join(" ")+e.className.slice(0,40):nombre.replace(/[0-9]+/g,"#"))===${JSON.stringify(clase)};
  });
  if(!e) return null;
  // Al centro sólo si algo lo tapa (la barra de arriba, un pie fijo).
  e.scrollIntoView({block:"nearest"});
  const visto=()=>{const r=e.getBoundingClientRect();const q=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return q&&(e.contains(q)||q.contains(e));};
  if(!visto()) e.scrollIntoView({block:"center"});
  const r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2};
})()`);
const DIALOGOS = `document.querySelectorAll("dialog[open], [aria-modal=true]").length`;
const NO_TOCAR =
  /cerrar sesión|imprimir|descargar|exportar|abrir (el )?catálogo|whatsapp|subir|adjuntar|examinar|importar archivo|pantalla completa|versión celular/i;

const CIERRA = /^(cerrar|cancelar|volver|salir|descartar)/i;
/** En «¿Salir sin guardar?», descarta. Dice si había algo que descartar. */
const descartar = () =>
  nav.evaluar(
    `(()=>{const b=[...([...document.querySelectorAll("dialog[open], [aria-modal=true]")].at(-1)?.querySelectorAll("button")??[])].find(b=>b.checkVisibility()&&/^(descartar|salir sin)/i.test(b.innerText.trim()));b?.click();return !!b;})()`,
  );

/** Vuelve a dejar la pantalla como estaba: entra de nuevo y repite los toques. */
async function rehacer(pantalla, pasos, recargar) {
  if (recargar || !(await nav.evaluar(`${MENU}.length > 3`)))
    await entrarDeNuevo();
  await abrir(menu.find((otra) => otra !== pantalla) ?? pantalla);
  await dormir(150);
  await abrir(pantalla);
  await dormir(200);
  await nav.quieto();
  for (const paso of pasos) {
    const punto = await tocar(paso);
    if (!punto) return;
    await nav.clic(punto.x, punto.y);
    await dormir(200);
    await nav.quieto();
  }
}

/** Lo ya tocado de cada pantalla, para no repetirlo en otra pestaña. */
const tocados = new Set();
let toques = 0;
const sinEncontrar = [];
/**
 * Toca cada control. Si aparece una ventana la recorre y la cierra; si aparecen
 * controles nuevos (otra pestaña, un panel) sigue por ahí con `pasos`.
 */
async function explorar(pantalla, camino, profundidad, pasos = []) {
  const enVentana = profundidad < profundidadInicial;
  const sinTocar = async () =>
    (await nav.evaluar(CONTROLES)).filter(
      ({ clase }) => enVentana || !tocados.has(`${pantalla}|${clase}`),
    );
  const controles = await sinTocar();
  // En una ventana, lo que la cierra va al final: si no, se pierde el resto.
  const cierra = ({ nombre }) => CIERRA.test(nombre);
  if (enVentana) controles.sort((a, b) => cierra(a) - cierra(b));
  if (!enVentana)
    for (const { clase } of controles) tocados.add(`${pantalla}|${clase}`);
  for (const { nombre, clase } of controles) {
    if (NO_TOCAR.test(nombre)) continue;
    let punto = await tocar(clase);
    // La pestaña elegida puede quedar recordada: ahí hace falta recargar.
    for (const recargar of enVentana ? [] : [false, true]) {
      if (punto) break;
      await rehacer(pantalla, pasos, recargar);
      punto = await tocar(clase);
    }
    if (!punto) {
      sinEncontrar.push(`${camino} › ${nombre}`);
      continue;
    }
    const antes = await nav.evaluar(DIALOGOS);
    toques++;
    const donde = `${camino} › ${nombre}`;
    const r = await nav
      .grabando(() => nav.clic(punto.x, punto.y), { minimo: 350, tope: 3500 })
      .catch((e) => ({ error: e.message }));
    if (r.error) {
      console.log(`\n${donde}\n  ROTO ${r.error.slice(0, 300)}`);
      fallas++;
      return false;
    }
    const desbordes = await nav.evaluar("window.__desbordes()");
    anotar(donde, { ...r, desbordes });
    const nuevos = desbordes.filter(
      (d) =>
        !desbordesVistos.has(d.tipo + d.que) &&
        desbordesVistos.add(d.tipo + d.que),
    );
    if (nuevos.length)
      console.log(`  [${donde}] desborda`, JSON.stringify(nuevos.slice(0, 3)));
    const caida = await nav.evaluar(
      `/Algo salió mal|No se pudo mostrar|Ocurrió un error/i.test(document.body.innerText)`,
    );
    if (caida) (console.log(`  ${donde}: PANTALLA CAÍDA`), fallas++);
    const despues = await nav.evaluar(DIALOGOS);
    if (despues > antes) {
      if (process.argv.includes("--capturas"))
        await nav.captura(
          join(
            salida,
            ancho ? `capturas-${ancho}` : "capturas",
            `${donde.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 110)}.jpg`,
          ),
        );
      if (profundidad > 0) await explorar(pantalla, donde, profundidad - 1);
      for (let n = 0; n < 4 && (await nav.evaluar(DIALOGOS)) > antes; n++) {
        // Con algo escrito pregunta antes de salir: se descarta.
        if (!(await descartar())) await nav.tecla("Escape", "Escape", 27);
        await dormir(250);
      }
      if ((await nav.evaluar(DIALOGOS)) > antes) {
        // No se cierra con Esc: se busca su botón de cerrar.
        await nav.evaluar(
          `[...[...document.querySelectorAll("dialog[open], [aria-modal=true]")].at(-1).querySelectorAll("button")].find(b=>/cerrar|cancelar|volver/i.test(b.getAttribute("aria-label")||b.innerText))?.click()`,
        );
        await dormir(300);
      }
      if ((await nav.evaluar(DIALOGOS)) > antes) {
        await descartar();
        await dormir(300);
      }
      if ((await nav.evaluar(DIALOGOS)) > antes) {
        console.log(
          `  ${donde}: el diálogo no se cierra con Esc ni con Cerrar`,
        );
        return false;
      }
    } else if (despues < antes) return true;
    const sigue = await nav.evaluar(
      `${MENU}.find(b=>b.getAttribute("aria-current")==="page")?.getAttribute("aria-label")?.split(",")[0]`,
    );
    if (
      profundidadInicial === profundidad &&
      sigue &&
      sigue !== pantalla &&
      !["Tesorería", "Contabilidad"].includes(pantalla)
    ) {
      await abrir(pantalla);
      await nav.quieto();
    } else if (!enVentana && despues === antes && pasos.length < 3) {
      const nuevos = await sinTocar();
      if (
        nuevos.length &&
        !(await explorar(pantalla, donde, profundidad, [...pasos, clase]))
      )
        return false;
    }
  }
  return true;
}
let menu = [];
const desbordesVistos = new Set();
const profundidadInicial = Number(opcion("profundidad", 1));

try {
  await control("");
  if (modo !== "anchos") await control(`demora=${demora}`);
  await entrar(nav, `${usuario}@fluidez.local`, CLAVE);
  await nav.esperar(`${MENU}.length > 3`, 15000);
  menu = (
    await nav.evaluar(
      `${MENU}.map(b=>b.getAttribute('aria-label')?.split(",")[0]).filter(Boolean)`,
    )
  ).flatMap((p) => (p === "Finanzas" ? ["Tesorería", "Contabilidad"] : p));
  const pantallas = pedidas.length ? pedidas : menu;
  console.log("Menú:", menu.join(", "));
  if (ancho) {
    mkdirSync(join(salida, `capturas-${ancho}`), { recursive: true });
    await nav.medidas(ancho, 800, ancho < 800);
  }
  if (modo === "entrar") {
    // Sin esperar las precargas: es lo que ve quien entra apurado.
    for (const vuelta of [1, 2])
      for (const pantalla of pantallas)
        anotar(
          `${pantalla} (${vuelta}ª vez)`,
          await nav.grabando(() => abrir(pantalla), { minimo: 500 }),
        );
  } else if (modo === "adentro") {
    for (const pantalla of pantallas) {
      await abrir(pantalla);
      await dormir(300);
      await nav.quieto();
      if (!(await explorar(pantalla, pantalla, profundidadInicial))) {
        await entrarDeNuevo();
      }
    }
  } else {
    const anchos = opcion("anchos", "1920,1440,1280,1024,768,414,360")
      .split(",")
      .map(Number);
    const medir = async (donde) => {
      for (const ancho of anchos) {
        await nav.medidas(ancho, ancho < 800 ? 860 : 900, ancho < 800);
        await dormir(250);
        const d = await nav.evaluar("window.__desbordes()");
        informe.push({ donde, ancho, desbordes: d });
        if (d.length) {
          fallas++;
          console.log(`\n${donde} a ${ancho} px`);
          for (const p of d.slice(0, 8)) console.log("  ", JSON.stringify(p));
        }
        if (process.argv.includes("--capturas"))
          await nav.captura(
            join(
              salida,
              "anchos",
              `${usuario}-${donde.replace(/[^\p{L}\p{N}]+/gu, "-")}-${ancho}.jpg`,
            ),
          );
      }
    };
    // Cada pestaña de la pantalla también se mira en todos los anchos.
    const NOMBRE = `(b)=>(b.getAttribute('aria-label')||b.innerText).replace(/[0-9]+/g,'').replace(/\\s+/g,' ').trim()`;
    const PESTANAS = `[...document.querySelectorAll('.workspace-content [role=tab], main [role=tab], .workspace-content nav[aria-label]:not([aria-label*="agina" i]) button')].filter(b=>!b.disabled&&b.checkVisibility()&&!/^[‹›0-9]*$/.test((${NOMBRE})(b)))`;
    const elegir = (nombre) =>
      nav.evaluar(
        `(()=>{const n=${NOMBRE};const b=${PESTANAS}.find(b=>n(b)===${JSON.stringify(nombre)});b?.click();return !!b})()`,
      );
    for (const pantalla of pantallas) {
      // También las de adentro de otra (Configuración del catálogo, Redondeo).
      const vistas = new Set();
      const recorrer = async (camino) => {
        await nav.medidas(1600, 900);
        await abrir(menu.find((otra) => otra !== pantalla) ?? pantalla);
        await dormir(150);
        await abrir(pantalla);
        await dormir(400);
        await nav.quieto();
        for (const paso of camino) {
          if (!(await elegir(paso))) return;
          await dormir(300);
          await nav.quieto();
        }
        const nuevas = [
          ...new Set(await nav.evaluar(`${PESTANAS}.map(${NOMBRE})`)),
        ].filter((nombre) => !vistas.has(nombre));
        for (const nombre of nuevas) vistas.add(nombre);
        await medir([pantalla, ...camino].join(" › "));
        // La primera de cada grupo ya está a la vista.
        if (camino.length < 3)
          for (const otra of nuevas.slice(camino.length ? 0 : 1))
            await recorrer([...camino, otra]);
      };
      await recorrer([]);
    }
  }
} catch (error) {
  fallas++;
  console.error(error);
} finally {
  await control("")?.catch(() => undefined);
  mkdirSync(salida, { recursive: true });
  writeFileSync(
    join(salida, `${modo}-${usuario}.json`),
    JSON.stringify(informe, null, 1),
  );
  await nav.cerrar();
}
async function entrarDeNuevo() {
  await nav.ir("http://127.0.0.1:4180/");
  await nav.esperar(`${MENU}.length > 3`, 15000);
  await nav.quieto();
}
if (toques) console.log(`\n${toques} toques.`);
if (sinEncontrar.length)
  console.log(`No se encontraron después: ${sinEncontrar.join(" · ")}`);
console.log(fallas ? `\nFALLA: ${fallas} para revisar.` : "\nOK: nada titila.");
process.exit(fallas ? 1 : 0);
