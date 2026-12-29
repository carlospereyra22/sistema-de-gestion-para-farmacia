import { enGama, hexAOklch, leerColor, oklchCss, type Oklch } from "./color";
import type { Paleta } from "./paleta";

/**
 * Cómo se aplica la paleta (SISTEMA-124). Todos los colores del sistema salen de
 * variables CSS (`--color-teal-600`, `--color-marca-535`...), por el modo
 * oscuro. La familia de marca (verde azulado) se re-tiñe con el principal:
 * el tono de los botones (teal-700) pasa a ser **exactamente el principal** y
 * el resto de la escala se acomoda alrededor (los fondos suaves siguen
 * claros, los textos oscuros siguen oscuros, en el mismo orden). En modo
 * oscuro los textos y los tintes conservan su luminosidad y los rellenos
 * (`--background-color-*`: botones, llaves) se acercan al principal. Los colores
 * de estado (verde de cobrado, ámbar, rojo) no cambian.
 */

/** teal-700, el color de los botones y del menú activo: el ancla del principal. */
export const ANCLA_DE_MARCA = { l: 0.511, c: 0.096 } as const;

const entre = (valor: number, minimo: number, maximo: number) =>
  Math.min(maximo, Math.max(minimo, valor));

/**
 * Un color de la familia de marca, teñido con el principal. En claro, la
 * luminosidad se estira para que el ancla caiga justo en la del principal:
 * lo más oscuro que el ancla se escala hacia abajo y lo más claro se reparte
 * entre el principal y el blanco.
 */
export function teñirDeMarca(
  color: Oklch,
  principal: Oklch,
  oscuro: boolean,
  anclaDeLaFamilia: { l: number; c: number } = ANCLA_DE_MARCA,
): Oklch {
  // En oscuro, un fondo suave con mucha saturación mancha: ahí se modera.
  const tinteOscuro = oscuro && color.l < 0.5;
  const escala = entre(
    principal.c / anclaDeLaFamilia.c,
    0.1,
    tinteOscuro ? 1.4 : 2.2,
  );
  let l = color.l;
  if (!oscuro) {
    const lp = entre(principal.l, 0.18, 0.8);
    const ancla = anclaDeLaFamilia.l;
    l =
      color.l <= ancla
        ? color.l * (lp / ancla)
        : lp + ((color.l - ancla) * (1 - lp)) / (1 - ancla);
  }
  return {
    ...enGama({ l, c: color.c * escala, h: principal.h }),
    ...(color.a === undefined ? {} : { a: color.a }),
  };
}

/**
 * Los rellenos con letra blanca en modo oscuro (SISTEMA-223): la escala entera
 * se corre hasta el principal, dentro de lo que se despega del fondo oscuro y
 * deja leer la letra. Con un azul marino, el botón es azul y no celeste.
 */
export function teñirRelleno(color: Oklch, principal: Oklch): Oklch {
  const corrimiento = entre(principal.l, 0.46, 0.55) - RELLENO_DE_BOTON;
  const escala = entre(principal.c / ANCLA_DE_MARCA.c, 0.1, 2.2);
  return enGama({
    l: color.l + corrimiento,
    c: color.c * escala,
    h: principal.h,
  });
}
/** Luminosidad de `bg-teal-700` en modo oscuro (tema-oscuro.css). */
const RELLENO_DE_BOTON = 0.53;

/** Prefijos de las variables de la familia de marca. */
export const FAMILIAS_DE_MARCA = [
  "--color-teal-",
  "--color-marca-",
  "--text-color-teal-",
  "--background-color-teal-",
  "--background-color-marca-",
] as const;

const esRelleno = (nombre: string) => nombre.startsWith("--background-color-");

/** Las ofertas del catálogo: toman el Acento de la paleta. */
export const FAMILIA_DE_OFERTA = "--color-oferta-";

/** rose-600, el color de las ofertas de siempre: el ancla del Acento. */
const ANCLA_DE_OFERTA = { l: 0.586, c: 0.253 } as const;

const esDeOferta = (nombre: string) => nombre.startsWith(FAMILIA_DE_OFERTA);

export const esDeMarca = (nombre: string) =>
  FAMILIAS_DE_MARCA.some((prefijo) => nombre.startsWith(prefijo)) ||
  esDeOferta(nombre);

/**
 * Las variables re-teñidas y las propias de la paleta (degradé, acento,
 * gráficos). `base` son los valores actuales de la familia de marca.
 */
export function variablesDeLaPaleta(
  base: Iterable<readonly [string, string]>,
  paleta: Paleta,
  oscuro: boolean,
): Record<string, string> {
  const principal = hexAOklch(paleta.principal);
  const acento = hexAOklch(paleta.acento);
  const salida: Record<string, string> = {};
  for (const [nombre, valor] of base) {
    if (!esDeMarca(nombre)) continue;
    const color = leerColor(valor);
    if (!color) continue;
    salida[nombre] = oklchCss(
      esDeOferta(nombre)
        ? teñirDeMarca(
            color,
            // El final del degradé de ofertas, un tono más allá del acento.
            nombre === "--color-oferta-fin"
              ? { ...acento, h: (acento.h + 35) % 360 }
              : acento,
            oscuro,
            ANCLA_DE_OFERTA,
          )
        : oscuro && esRelleno(nombre)
          ? teñirRelleno(color, principal)
          : teñirDeMarca(color, principal, oscuro),
    );
  }
  // El degradé en modo oscuro va más apagado: queda detrás de texto blanco.
  const degrade = (hex: string) => {
    if (!oscuro) return hex;
    const c = hexAOklch(hex);
    return oklchCss(
      enGama({ l: entre(c.l, 0.36, 0.46), c: c.c * 0.9, h: c.h }),
    );
  };
  salida["--color-degrade-1"] = degrade(paleta.degrade1);
  salida["--color-degrade-2"] = degrade(paleta.degrade2);
  salida["--color-degrade-3"] = degrade(paleta.degrade3);
  salida["--color-acento"] = paleta.acento;
  salida["--color-grafico-1"] = paleta.grafico1;
  salida["--color-grafico-2"] = paleta.grafico2;
  salida["--color-grafico-3"] = paleta.grafico3;
  salida["--color-grafico-4"] = paleta.grafico4;
  salida["--color-grafico-5"] = paleta.grafico5;
  return salida;
}

/**
 * Selector del bloque que pisa las variables. El modo oscuro define las suyas
 * en `:root.dark` (especificidad 0,2,0); `html:root` (0,1,1) perdía contra eso
 * y en modo oscuro no se veía la paleta (SISTEMA-125). `:root:root:root`
 * (0,3,0) le gana en los dos modos y en cualquier `@media`.
 */
export const SELECTOR_DE_LA_PALETA = ":root:root:root";

/** El bloque CSS que pisa las variables (más específico que `:root.dark`). */
export const cssDeLaPaleta = (variables: Record<string, string>) =>
  `${SELECTOR_DE_LA_PALETA}{${Object.entries(variables)
    .map(([nombre, valor]) => `${nombre}:${valor}`)
    .join(";")}}`;

const ID_ESTILO = "paleta-drogueria";
const observadores = new WeakMap<Document, MutationObserver>();

/** Nombres de las variables de marca definidas en las hojas de estilo. */
function variablesDeMarca(doc: Document): Set<string> {
  const nombres = new Set<string>();
  const recorrer = (reglas: CSSRuleList) => {
    for (const regla of Array.from(reglas)) {
      if ("style" in regla && regla.style instanceof CSSStyleDeclaration)
        for (const propiedad of Array.from(regla.style))
          if (esDeMarca(propiedad)) nombres.add(propiedad);
      if ("cssRules" in regla && regla.cssRules)
        recorrer(regla.cssRules as CSSRuleList);
    }
  };
  for (const hoja of Array.from(doc.styleSheets)) {
    if (hoja.ownerNode instanceof Element && hoja.ownerNode.id === ID_ESTILO)
      continue;
    try {
      recorrer(hoja.cssRules);
    } catch {
      // Una hoja de otro origen no se puede leer: no trae colores de marca.
    }
  }
  return nombres;
}

function pintar(doc: Document, paleta: Paleta) {
  doc.getElementById(ID_ESTILO)?.remove();
  const raiz = doc.documentElement;
  const actuales = doc.defaultView?.getComputedStyle(raiz);
  if (!actuales) return;
  const base = [...variablesDeMarca(doc)].map(
    (nombre) => [nombre, actuales.getPropertyValue(nombre)] as const,
  );
  const estilo = doc.createElement("style");
  estilo.id = ID_ESTILO;
  estilo.textContent = cssDeLaPaleta(
    variablesDeLaPaleta(base, paleta, raiz.classList.contains("dark")),
  );
  doc.head.appendChild(estilo);
}

/**
 * Aplica la paleta a la página (o la saca con `null`). Se vuelve a calcular
 * sola al pasar a modo oscuro o claro.
 */
export function aplicarPaleta(doc: Document, paleta: Paleta | null) {
  observadores.get(doc)?.disconnect();
  observadores.delete(doc);
  doc.getElementById(ID_ESTILO)?.remove();
  if (!paleta) return;
  pintar(doc, paleta);
  const Observador = doc.defaultView?.MutationObserver;
  if (!Observador) return;
  let tema = doc.documentElement.classList.contains("dark");
  const observador = new Observador(() => {
    const ahora = doc.documentElement.classList.contains("dark");
    if (ahora === tema) return;
    tema = ahora;
    pintar(doc, paleta);
  });
  observador.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  observadores.set(doc, observador);
}
