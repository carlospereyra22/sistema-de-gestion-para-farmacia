// Prueba de titileos (SISTEMA-194, pedido del usuario: "aparecen de la nada
// las palabras No hay productos… cuidar eso en todos los módulos").
//
// Entra a cada pantalla con la red demorada y mira cuadro por cuadro qué se
// dibuja: un cartel que aparece y se va, algo que estaba y parpadea, y lo que
// salta de lugar. Después toca pestañas, filtros, páginas y botones.
// Necesita el entorno andando: node scripts/fluidez/entorno.mjs
//
//   node scripts/probar-titileos.mjs [--usuario panalera] [--pantallas "Productos,Caja"]
//        [--modo entrar|adentro|escribir|vuelta|anchos|falla] [--demora 350] [--capturas]
//        [--ancho 390] (recorre por dentro con ese ancho, como un celular)
//
// «vuelta»: en cada pestaña deja algo a medias (otra página, un filtro escrito,
// la lista desplazada), va a otra pantalla y vuelve: todo tiene que seguir igual
// y verse de una sola vez.
// «escribir»: en cada buscador, también los de las ventanas, escribe letra por
// letra: no puede decir «No hay…» mientras busca ni irse y volver lo encontrado.
// «falla»: la API contesta error y ninguna pantalla puede quedar cargando,
// afirmar «No hay…» ni «$ 0,00», porque no lo sabe.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  abrirNavegador,
  dormir,
  entrar,
  pasarCodigo,
} from "./fluidez/navegador.mjs";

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
// La demora va adentro de cada navegador. Con la del entorno, que es una sola,
// el recorrido que terminaba primero se la quitaba al otro y lo que faltaba se
// medía con la red rápida.
const conDemora = ["entrar", "adentro", "escribir", "vuelta"].includes(modo);
// Un cartel de vacío que se va solo es siempre una falla. «Cargando…» sólo si
// se ve menos de lo que se llega a leer.
const VACIO =
  /^(no hay|no se encontr|no tenés|sin (resultados|datos|productos|ventas|movimientos|pedidos|stock|clientes)|todavía no|aún no|ning[uú]n|0 [a-zá]+)/i;

// Lo que eligió la persona y todavía es cero (carrito, seleccionados, cambios
// sin guardar) y los textos de las guías no dependen de la API.
const PROPIOS = [
  "^seleccionados",
  "^cambios pendientes",
  "^sin datos\\s+mercado pago todavía",
  "^no tenés que saber",
];

const nav = await abrirNavegador({ puerto });
const informe = [];
let fallas = 0;
/**
 * `primeraVez`: al pasar de una pantalla a otra que no se había abierto, los
 * textos que tienen en común (una pestaña «Pedidos», la fecha de hoy) dejan de
 * verse mientras llegan sus datos. Al volver ya no puede pasar.
 */
function anotar(donde, r, primeraVez = false) {
  const vacios = r.fugaces.filter((f) => VACIO.test(f.texto));
  const otros = r.fugaces.filter((f) => !VACIO.test(f.texto) && f.duro < 1200);
  const saltos = r.saltos.filter((s) => s.valor > 0.03);
  const parpadeos = primeraVez ? [] : r.parpadeos.filter((p) => p.sinVerse > 0);
  // Al volver a una pantalla, sus botones ya se pueden usar.
  const prendidos = modo === "vuelta" ? (r.prendidos ?? []) : [];
  if (
    vacios.length ||
    prendidos.length ||
    saltos.length ||
    parpadeos.length ||
    otros.length ||
    r.errores.length ||
    r.consola.length
  ) {
    fallas +=
      vacios.length + parpadeos.length + r.errores.length + prendidos.length;
    console.log(`\n${donde} (${r.ms} ms)`);
    for (const v of vacios)
      console.log(
        `  VACÍO FUGAZ «${v.texto}» a los ${v.desde} ms, ${v.duro} ms`,
      );
    for (const v of parpadeos.slice(0, 6))
      console.log(`  PARPADEA «${v.texto}» ${v.sinVerse} ms sin verse`);
    if (parpadeos.length > 6) console.log(`  … y ${parpadeos.length - 6} más`);
    for (const v of prendidos.slice(0, 6))
      console.log(`  SE PRENDE «${v.texto}» después de ${v.duro} ms apagado`);
    if (prendidos.length > 6) console.log(`  … y ${prendidos.length - 6} más`);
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
// Un dato que faltó y llegó escrito a la pantalla. También en los campos, las
// ayudas y las etiquetas que lee un lector de pantalla.
const ROTOS = `(()=>{
  const roto=/\\bNaN\\b|\\bundefined\\b|\\bnull\\b|Invalid Date|\\[object |-?Infinity/;
  const vistos=new Set();
  const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(w.nextNode()){
    const e=w.currentNode.parentElement,t=w.currentNode.textContent.replace(/\\s+/g," ").trim();
    if(roto.test(t)&&!e.closest("script,style")&&e.checkVisibility()) vistos.add(t.slice(0,120));
  }
  for(const e of document.querySelectorAll("input,textarea,[title],[aria-label],[alt]"))
    for(const t of [e.value,e.title,e.getAttribute("aria-label"),e.getAttribute("placeholder"),e.getAttribute("alt")])
      if(typeof t==="string"&&roto.test(t)&&e.checkVisibility()) vistos.add(t.slice(0,120));
  return [...vistos];
})()`;
const rotosVistos = new Set();
async function textosRotos(donde) {
  for (const texto of await nav.evaluar(ROTOS)) {
    if (rotosVistos.has(texto)) continue;
    rotosVistos.add(texto);
    fallas++;
    console.log(`\n${donde}\n  TEXTO ROTO «${texto}»`);
  }
}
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
      .grabando(() => nav.clic(punto.x, punto.y), {
        minimo: modo === "escribir" ? 150 : 350,
        tope: 3500,
      })
      .catch((e) => ({ error: e.message }));
    if (r.error) {
      console.log(`\n${donde}\n  ROTO ${r.error.slice(0, 300)}`);
      fallas++;
      return false;
    }
    const desbordes = await nav.evaluar("window.__desbordes()");
    if (modo === "escribir") await escribirEn(pantalla, donde);
    else anotar(donde, { ...r, desbordes });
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
    await textosRotos(donde);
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
/** Los buscadores ya probados, por pantalla y ventana. */
const escritos = new Set();
/** Escribe de a una letra en cada buscador a la vista y mira qué se dibuja. */
async function escribirEn(pantalla, donde) {
  const BUSCADORES = `(()=>{
    const dialogo=[...document.querySelectorAll("dialog[open], [aria-modal=true]")].at(-1);
    const zona=dialogo ?? document.querySelector(".workspace-content") ?? document.querySelector("main") ?? document.body;
    const titulo=dialogo?(dialogo.getAttribute("aria-label")||dialogo.querySelector("h1,h2,h3")?.innerText||""):"";
    return [...zona.querySelectorAll("input")].filter(e=>/^(text|search|)$/.test(e.type)&&!e.disabled&&!e.readOnly&&e.checkVisibility({opacityProperty:true,visibilityProperty:true})).map(e=>{
      const nombre=(e.getAttribute("aria-label")||e.placeholder||e.closest("label")?.innerText||"").replace(/\\s+/g," ").trim().slice(0,60);
      return {e,nombre,clave:titulo+"|"+nombre,busca:/busc|elegí|filtr|escrib/i.test(nombre+" "+e.placeholder)||e.type==="search"||e.getAttribute("role")==="combobox"};
    }).filter(x=>x.busca);
  })()`;
  for (const { nombre, clave } of await nav.evaluar(
    `${BUSCADORES}.map(({nombre,clave})=>({nombre,clave}))`,
  )) {
    if (escritos.has(`${pantalla}|${clave}`)) continue;
    escritos.add(`${pantalla}|${clave}`);
    const enfocar = `(()=>{const e=${BUSCADORES}.find(x=>x.clave===${JSON.stringify(clave)})?.e;if(!e)return false;e.scrollIntoView({block:"nearest"});e.focus();e.select();return true})()`;
    if (!(await nav.evaluar(enfocar))) continue;
    const palabra = /client|nombre o doc/i.test(clave)
      ? "clie"
      : /proveed|droguer/i.test(clave)
        ? "drog"
        : "ibup";
    // Primero con resultados; al final se borra y vuelve lo de antes.
    for (const [como, hacer] of [
      [
        `escribe «${palabra}»`,
        async () => {
          for (const letra of palabra) {
            await nav.enviar("Input.insertText", { text: letra });
            await dormir(140);
          }
        },
      ],
      [
        "borra",
        async () => {
          await nav.evaluar(enfocar);
          await nav.tecla("Backspace", "Backspace", 8);
        },
      ],
    ]) {
      const r = await nav.grabando(hacer, { minimo: 900, tope: 5000 });
      // Que lo de una letra dé paso a lo de la siguiente es lo que se espera.
      anotar(`${donde} › ${nombre}: ${como}`, {
        ...r,
        fugaces: r.fugaces.filter((f) => VACIO.test(f.texto)),
      });
    }
    toques++;
  }
}
let menu = [];
let otraDeIda = 0;
const desbordesVistos = new Set();
const profundidadInicial = Number(opcion("profundidad", 1));

try {
  if (conDemora)
    await nav.enviar("Page.addScriptToEvaluateOnNewDocument", {
      source: `{const real=window.fetch;window.fetch=async(p,o)=>{
        if(String(p?.url??p).includes("/api/v1/")) await new Promise(r=>setTimeout(r,${demora}));
        return real(p,o);
      }}`,
    });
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
      for (const pantalla of pantallas) {
        anotar(
          `${pantalla} (${vuelta}ª vez)`,
          await nav.grabando(() => abrir(pantalla), { minimo: 500 }),
          vuelta === 1,
        );
        await textosRotos(pantalla);
      }
  } else if (modo === "adentro" || modo === "escribir") {
    for (const pantalla of pantallas) {
      await abrir(pantalla);
      await dormir(300);
      await nav.quieto();
      // Recién abierta puede no tener todavía nada para tocar.
      await nav.esperar(`${CONTROLES}.length > 0`, 8000);
      const antes = toques;
      if (modo === "escribir") await escribirEn(pantalla, pantalla);
      if (!(await explorar(pantalla, pantalla, profundidadInicial))) {
        await entrarDeNuevo();
      }
      // Sin un solo toque no hay nada comprobado: que no salga como «OK».
      if (toques === antes) {
        console.log(
          `\n${pantalla}\n  SIN RECORRER: no encontró nada para tocar`,
        );
        fallas++;
      }
    }
  } else if (modo === "vuelta") {
    for (const pantalla of pantallas)
      await conSusPestanas(pantalla, (donde) => idaYVuelta(pantalla, donde));
  } else if (modo === "falla") {
    // Con la sucursal ya elegida, todo lo que se pide falla en este navegador
    // (antes de eso no hay pantalla que mirar).
    const HACER_FALLAR = `{const real=window.fetch;window.fetch=(pedido,opciones)=>{
        const url=String(pedido?.url??pedido);
        return url.includes("/api/v1/")&&!url.includes("/auth/")&&!/[/]branches$/.test(url)
          ? Promise.resolve(new Response('{"message":"Falla de prueba"}',{status:500,headers:{"content-type":"application/json"}}))
          : real(pedido,opciones);
      }}`;
    // La plataforma pide el código en cada carga y con la API caída no se pasa:
    // falla lo que se abra desde acá, sin recargar.
    const recarga = usuario !== "plataforma";
    if (recarga)
      await nav.enviar("Page.addScriptToEvaluateOnNewDocument", {
        source: HACER_FALLAR,
      });
    else await nav.evaluar(`${HACER_FALLAR};1`);
    // Lo que se afirma: textos sueltos fuera de botones, filtros y etiquetas.
    const AFIRMA = `(()=>{
      const zona=document.querySelector(".workspace-content")??document.querySelector("main")??document.body;
      const vacio=${VACIO};
      const vistos=new Set();
      const w=document.createTreeWalker(zona,NodeFilter.SHOW_TEXT);
      while(w.nextNode()){
        const t=w.currentNode.textContent.replace(/\\s+/g," ").trim();
        const e=w.currentNode.parentElement;
        if(!t||e.closest("button,label,option,select,[role=tab],[role=option],[aria-hidden=true]")) continue;
        // Con todo contestado, un «Cargando…» ya no se va nunca.
        if(!(vacio.test(t)||/^[$]\\s?0,00$|^0$|^cerrada$|^(cargando|consultando|buscando)/i.test(t))) continue;
        if(${JSON.stringify(PROPIOS)}.some(p=>[t,e.parentElement?.innerText??""].some(x=>new RegExp(p,"i").test(x)))) continue;
        if(e.checkVisibility({opacityProperty:true,visibilityProperty:true})) vistos.add(t.slice(0,90));
      }
      if([...zona.querySelectorAll(".animate-pulse,tr[aria-hidden=true]")].some(e=>e.checkVisibility({opacityProperty:true,visibilityProperty:true})))
        vistos.add("(partes en gris que quedan esperando)");
      return [...vistos];
    })()`;
    for (const pantalla of pantallas) {
      if (recarga) await entrarDeNuevo(false);
      // La primera ya había contestado: lo que muestra es cierto.
      else if (pantalla === menu[0]) continue;
      await abrir(pantalla);
      const mirar = async (donde) => {
        await dormir(1500);
        const dice = (await nav.evaluar(AFIRMA)).filter(
          // El carrito recién abierto está en cero de verdad.
          (t) => donde !== "Ventas" || !/^[$]?\s?0(,00)?$/.test(t),
        );
        informe.push({ donde, dice });
        if (process.argv.includes("--capturas"))
          await nav.captura(
            join(
              salida,
              "falla",
              `${usuario}-${donde.replace(/[^\p{L}\p{N}]+/gu, "-")}.jpg`,
            ),
          );
        if (!dice.length) return;
        fallas++;
        console.log(`\n${donde}\n  ${dice.join("\n  ")}`);
      };
      await conSusPestanas(pantalla, mirar);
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
    for (const pantalla of pantallas) await conSusPestanas(pantalla, medir);
  }
} catch (error) {
  fallas++;
  console.error(error);
} finally {
  mkdirSync(salida, { recursive: true });
  writeFileSync(
    join(salida, `${modo}-${usuario}.json`),
    JSON.stringify(informe, null, 1),
  );
  await nav.cerrar();
}
/**
 * La pantalla y cada una de sus pestañas, también las de adentro de otra
 * (Configuración del catálogo, Redondeo): `mirar` recibe el camino.
 */
async function conSusPestanas(pantalla, mirar) {
  const NOMBRE = `(b)=>(b.getAttribute('aria-label')||b.innerText).replace(/[0-9]+/g,'').replace(/\\s+/g,' ').trim()`;
  const PESTANAS = `[...document.querySelectorAll('.workspace-content [role=tab], main [role=tab], .workspace-content nav[aria-label]:not([aria-label*="agina" i]) button')].filter(b=>!b.disabled&&b.checkVisibility()&&!/^[‹›0-9]*$/.test((${NOMBRE})(b)))`;
  const elegir = (nombre) =>
    nav.evaluar(
      `(()=>{const n=${NOMBRE};const b=${PESTANAS}.find(b=>n(b)===${JSON.stringify(nombre)});b?.click();return !!b})()`,
    );
  const vistas = new Set();
  const recorrer = async (camino, conHijas = true) => {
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
    await mirar([pantalla, ...camino].join(" › "));
    await textosRotos([pantalla, ...camino].join(" › "));
    // La primera de cada grupo ya está a la vista.
    if (conHijas && camino.length < 3)
      for (const otra of nuevas.slice(camino.length ? 0 : 1))
        await recorrer([...camino, otra]);
  };
  // --pestana "Configuración › Cobros|Vitrina": sólo ésas, para medir de nuevo.
  const solo = opcion("pestana", "").split("|").filter(Boolean);
  for (const camino of solo)
    await recorrer(
      camino.split("›").map((paso) => paso.trim()),
      false,
    );
  if (!solo.length) await recorrer([]);
}
/** Lo que la persona dejó puesto en la pantalla. */
async function comoEsta() {
  return nav.evaluar(`(()=>{
    const zona=document.querySelector(".workspace-content")??document.querySelector("main")??document.body;
    const ve=(e)=>e.checkVisibility({opacityProperty:true,visibilityProperty:true});
    const nombre=(e)=>(e.getAttribute("aria-label")||e.placeholder||e.closest("label")?.innerText||e.innerText||"").replace(/\\s+/g," ").trim().slice(0,50);
    const desplazado=[document.scrollingElement,...zona.querySelectorAll("*")].filter(e=>e&&e.scrollTop>4&&!e.matches('[role=listbox]')).map(e=>(e.tagName+"."+String(e.className).slice(0,30))+" "+Math.round(e.scrollTop));
    return {
      campos:[...zona.querySelectorAll("input:not([type=file]),textarea,select")].filter(ve).map(e=>nombre(e)+" = "+(/checkbox|radio/.test(e.type)?e.checked:e.value)),
      elegidos:[...zona.querySelectorAll('[aria-selected=true],[aria-pressed=true],[aria-current],[aria-checked=true]')].filter(ve).map(nombre),
      desplazado,
      renglones:[...zona.querySelectorAll("tbody tr,li,article")].filter(ve).slice(0,12).map(e=>e.innerText.replace(/\\s+/g," ").trim().slice(0,70)),
    };
  })()`);
}
/** Deja algo a medias, va a otra pantalla, vuelve y compara. */
async function idaYVuelta(pantalla, donde) {
  const PREPARAR = {
    "tal cual": null,
    "página 2": `(()=>{const b=[...document.querySelectorAll('main button')].find(b=>b.getAttribute('aria-label')==='Página 2'&&!b.disabled&&b.checkVisibility());b?.click();return !!b})()`,
    escrito: `(()=>{
      const zona=document.querySelector(".workspace-content")??document.querySelector("main");
      const es=[...zona.querySelectorAll("input,textarea")].filter(e=>/^(text|search|)$/.test(e.type??"")&&!e.disabled&&!e.readOnly&&e.getAttribute('role')!=='combobox'&&e.checkVisibility()).slice(0,4);
      for(const e of es){
        const P=e.tagName==="TEXTAREA"?HTMLTextAreaElement:HTMLInputElement;
        Object.getOwnPropertyDescriptor(P.prototype,"value").set.call(e,/[0-9]/.test(e.value)&&!/[a-z]/i.test(e.value)?"12":"ca");
        e.dispatchEvent(new Event("input",{bubbles:true}));
      }
      return es.length>0;
    })()`,
  };
  for (const [como, preparar] of Object.entries(PREPARAR)) {
    if (preparar && !(await nav.evaluar(preparar))) continue;
    await dormir(preparar ? 700 : 100);
    await nav.quieto();
    await nav.evaluar(
      `(()=>{const e=[document.scrollingElement,...document.querySelectorAll("main,main *")].find(e=>e&&e.scrollHeight>e.clientHeight+150&&(e===document.scrollingElement||/auto|scroll/.test(getComputedStyle(e).overflowY)));if(e)e.scrollTop=140;})()`,
    );
    await dormir(150);
    const antes = await comoEsta();
    if (await nav.evaluar(`${DIALOGOS}>0`)) return;
    const otras = menu.filter((o) => o !== pantalla);
    await abrir(otras[otraDeIda++ % otras.length]);
    await dormir(450);
    const r = await nav.grabando(() => abrir(pantalla), {
      minimo: 700,
      calma: 500,
    });
    const despues = await comoEsta();
    const lugar = `${donde} (${como})`;
    anotar(lugar, r);
    const dice = [];
    for (const parte of Object.keys(antes)) {
      const a = JSON.stringify(antes[parte]);
      const d = JSON.stringify(despues[parte]);
      if (a === d) continue;
      const falta = antes[parte].filter((x) => !despues[parte].includes(x));
      const sobra = despues[parte].filter((x) => !antes[parte].includes(x));
      dice.push(
        `${parte}: antes ${JSON.stringify(falta.slice(0, 3))} → ahora ${JSON.stringify(sobra.slice(0, 3))}`,
      );
    }
    // El primer cambio es el paso de pantalla; lo demás llegó después.
    const tarde = r.cambios
      .slice(1)
      .filter((c) => c.ms > (r.cambios[0]?.ms ?? 0) + 150)
      .map((c) => `a los ${c.ms} ms: +${c.mas} −${c.menos}`);
    if (tarde.length) dice.push(...tarde.slice(0, 3));
    informe.push({ donde: lugar, antes, despues, cambios: r.cambios });
    if (!dice.length) continue;
    fallas++;
    console.log(`\n${lugar} NO QUEDÓ IGUAL\n  ${dice.join("\n  ")}`);
  }
}
async function entrarDeNuevo(calma = true) {
  await nav.ir("http://127.0.0.1:4180/");
  // La plataforma pide el código de nuevo al recargar: es a propósito.
  if (usuario === "plataforma") await pasarCodigo(nav);
  await nav.esperar(`${MENU}.length > 3`, 15000);
  if (calma) await nav.quieto();
}
if (toques) console.log(`\n${toques} toques.`);
if (sinEncontrar.length)
  console.log(`No se encontraron después: ${sinEncontrar.join(" · ")}`);
console.log(fallas ? `\nFALLA: ${fallas} para revisar.` : "\nOK: nada titila.");
process.exit(fallas ? 1 : 0);
