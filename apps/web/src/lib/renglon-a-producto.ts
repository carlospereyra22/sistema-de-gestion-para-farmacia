import { centavosATexto, importeACentavos } from "./costo-producto";
import { externalGtin } from "./external-product";

/**
 * Lo que sabe un renglón de factura para abrir Nuevo producto (SISTEMA-156):
 * la factura de una droguería trae su código interno, el nombre con el
 * laboratorio al final ("... -SAVANT.") y el costo unitario neto.
 */
export type BorradorDeRenglon = {
  /** Código del renglón tal como vino (EAN, troquel o código de la droguería). */
  barcode: string;
  name: string;
  /** Costo unitario neto en pesos ("10830.00"), si la factura lo trae. */
  cost?: string;
};

export type DatosDeRenglon = {
  /** Sólo un EAN/GTIN válido; el código interno de la droguería no lo es. */
  barcode: string;
  /** Nombre sin el laboratorio del final. */
  name: string;
  /** Laboratorio leído del nombre ("Savant"), o vacío. */
  laboratorio: string;
  esMedicamento: boolean;
  /** Costo para el campo Costo ("10830"), o vacío. */
  costo: string;
  /** Qué buscar en la base de medicamentos ("AMOXICILINA"), o vacío. */
  busqueda: string;
  /** "500 mg", o vacío. */
  concentracion: string;
  /** "Comprimidos", o vacío. */
  forma: string;
  /** "Caja x 80 comprimidos", o vacío. */
  presentacion: string;
};

// Dosis de medicamento: 500MG, 5 MG, 100MCG, 1.000.000 UI.
const DOSIS = /\d+(?:[.,]\d+)*\s*(?:MG|MCG|UG|UI)(?![A-Z])/i;
// Formas farmacéuticas, pegadas o no al número: 80COMP, 15 CAPS, X 6 AMP.
const FORMA =
  /(?:^|[^A-Z])(?:COMP(?:R|RIM|RIMIDOS?)?|CMP|CPR|CAPS(?:UL|ULAS?)?|CPS|TABL?|GRAG(?:EAS?)?|AMP(?:OLLAS?)?|VIAL(?:ES)?|JBE|JARABE|GTS|GOTAS|SUSP|INY(?:ECTABLES?)?|OVULOS?|SUPOS(?:ITORIOS?)?|COLIRIO|INHAL(?:ADOR)?|SOBRES?)(?![A-Z])/i;

// La forma que dice la factura (COMP es Comprimidos), la palabra para la
// presentación y si va en caja o en frasco.
const FORMAS: {
  patron: RegExp;
  nombre: string;
  palabra: string;
  envase: "Caja" | "Frasco";
}[] = [
  {
    patron: /^(?:COMP(?:R|RIM|RIMIDOS?)?|CMP|CPR)$/i,
    nombre: "Comprimidos",
    palabra: "comprimidos",
    envase: "Caja",
  },
  {
    patron: /^TABL?$/i,
    nombre: "Tabletas",
    palabra: "tabletas",
    envase: "Caja",
  },
  {
    patron: /^GRAG(?:EAS?)?$/i,
    nombre: "Grageas",
    palabra: "grageas",
    envase: "Caja",
  },
  {
    patron: /^(?:CAPS(?:UL|ULAS?)?|CPS)$/i,
    nombre: "Cápsulas",
    palabra: "cápsulas",
    envase: "Caja",
  },
  {
    patron: /^AMP(?:OLLAS?)?$/i,
    nombre: "Ampollas",
    palabra: "ampollas",
    envase: "Caja",
  },
  {
    patron: /^INY(?:ECTABLES?)?$/i,
    nombre: "Inyectable",
    palabra: "inyectables",
    envase: "Caja",
  },
  {
    patron: /^VIAL(?:ES)?$/i,
    nombre: "Vial",
    palabra: "viales",
    envase: "Caja",
  },
  { patron: /^OVULOS?$/i, nombre: "Óvulos", palabra: "óvulos", envase: "Caja" },
  {
    patron: /^SUPOS(?:ITORIOS?)?$/i,
    nombre: "Supositorios",
    palabra: "supositorios",
    envase: "Caja",
  },
  { patron: /^SOBRES?$/i, nombre: "Sobres", palabra: "sobres", envase: "Caja" },
  {
    patron: /^(?:JBE|JARABE)$/i,
    nombre: "Jarabe",
    palabra: "jarabe",
    envase: "Frasco",
  },
  {
    patron: /^SUSP$/i,
    nombre: "Suspensión",
    palabra: "suspensión",
    envase: "Frasco",
  },
  {
    patron: /^(?:GTS|GOTAS)$/i,
    nombre: "Gotas",
    palabra: "gotas",
    envase: "Frasco",
  },
  {
    patron: /^COLIRIO$/i,
    nombre: "Colirio",
    palabra: "colirio",
    envase: "Frasco",
  },
  {
    patron: /^INHAL(?:ADOR)?$/i,
    nombre: "Inhalador",
    palabra: "inhalador",
    envase: "Frasco",
  },
];

function formaDe(palabra: string) {
  return FORMAS.find((forma) => forma.patron.test(palabra));
}

/**
 * Concentración, forma y presentación escritas en el nombre de la factura:
 * "AMOXICILINA 500MG X 80COMP" da "500 mg", "Comprimidos" y "Caja x 80
 * comprimidos". Lo que no se lee queda vacío.
 */
export function detallesFarmaceuticos(nombre: string): {
  concentracion: string;
  forma: string;
  presentacion: string;
} {
  const dosis = /(\d+(?:[.,]\d+)*)\s*(MG|MCG|UG|UI)(?![A-Z])/i.exec(nombre);
  const concentracion = dosis
    ? `${dosis[1]} ${dosis[2]!.toUpperCase() === "UI" ? "UI" : dosis[2]!.toLowerCase().replace("ug", "mcg")}`
    : "";
  // "X 80COMP", "X 15 CAPS", "X 6 AMP": cantidad y forma juntas.
  const cantidad = /\bX\s*(\d+)\s*([A-Z]+)/gi;
  for (const [, numero, palabra] of nombre.matchAll(cantidad)) {
    const forma = formaDe(palabra!);
    if (forma)
      return {
        concentracion,
        forma: forma.nombre,
        presentacion: `${forma.envase} x ${numero} ${forma.palabra}`,
      };
  }
  // Sin cantidad: la forma sola ("JBE 120 ML" da Jarabe y Frasco x 120 ml).
  const forma = nombre
    .split(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]+/)
    .map(formaDe)
    .find(Boolean);
  const volumen = /(\d+(?:[.,]\d+)?)\s*ML(?![A-Z])/i.exec(nombre);
  return {
    concentracion,
    forma: forma?.nombre ?? "",
    presentacion: forma && volumen ? `${forma.envase} x ${volumen[1]} ml` : "",
  };
}

/** El renglón parece un medicamento: tiene dosis o forma farmacéutica. */
export function pareceMedicamento(nombre: string): boolean {
  return DOSIS.test(nombre) || FORMA.test(nombre);
}

/**
 * Separa el laboratorio que las droguerías escriben al final del nombre
 * después de un guion ("AMOXICILINA 500MG X 80COMP -SAVANT."). El guion tiene
 * que tener un espacio de algún lado: "SUPER-O" es parte del nombre.
 */
export function separarLaboratorio(nombre: string): {
  nombre: string;
  laboratorio: string;
} {
  const limpio = nombre.replace(/\s+/g, " ").trim();
  const guion = [...limpio.matchAll(/\s-\s?|-\s/g)].at(-1);
  if (!guion) return { nombre: limpio, laboratorio: "" };
  const antes = limpio.slice(0, guion.index).trim();
  const despues = limpio
    .slice(guion.index + guion[0].length)
    .replace(/[.\s]+$/, "")
    .trim();
  const esLaboratorio =
    antes.length >= 3 &&
    /^[A-ZÁÉÍÓÚÑ]/i.test(despues) &&
    despues.length >= 2 &&
    despues.length <= 30 &&
    despues.split(" ").length <= 3 &&
    !pareceMedicamento(despues) &&
    !/\bX\s*\d/i.test(despues);
  return esLaboratorio
    ? { nombre: antes, laboratorio: tituloDeLaboratorio(despues) }
    : { nombre: limpio, laboratorio: "" };
}

function tituloDeLaboratorio(texto: string): string {
  return texto
    .toLocaleLowerCase("es-AR")
    .replace(
      /(^|[\s&.-])(\p{L})/gu,
      (_, borde: string, letra: string) =>
        `${borde}${letra.toLocaleUpperCase("es-AR")}`,
    );
}

function claveDeLaboratorio(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLocaleLowerCase("es-AR")
    .replace(/^(?:laboratorios?|lab)\b\.?/, "")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * El laboratorio del catálogo que corresponde al leído en la factura. Las
 * droguerías lo abrevian ("SAVANT" por "Savant Pharm"): vale el mismo nombre o
 * uno que empieza con el otro, siempre que haya uno solo.
 */
export function laboratorioDelCatalogo<T extends { id: string; name: string }>(
  leido: string,
  laboratorios: readonly T[] | undefined,
): T | undefined {
  const clave = claveDeLaboratorio(leido);
  if (clave.length < 2 || !laboratorios?.length) return undefined;
  const exacto = laboratorios.filter(
    (item) => claveDeLaboratorio(item.name) === clave,
  );
  if (exacto.length === 1) return exacto[0];
  if (exacto.length > 1 || clave.length < 4) return undefined;
  const parecidos = laboratorios.filter((item) => {
    const otra = claveDeLaboratorio(item.name);
    return (
      otra.length >= 4 && (otra.startsWith(clave) || clave.startsWith(otra))
    );
  });
  return parecidos.length === 1 ? parecidos[0] : undefined;
}

/**
 * El laboratorio (o la droguería) escrito al final del nombre sin guion
 * ("SUPER-O 36 5MG X 30COMP BIOTENK"): las últimas palabras, después de la
 * presentación, que coinciden con un laboratorio del catálogo.
 */
export function laboratorioAlFinal<T extends { id: string; name: string }>(
  nombre: string,
  laboratorios: readonly T[] | undefined,
): { nombre: string; laboratorio: T } | undefined {
  const palabras = nombre.replace(/\s+/g, " ").trim().split(" ");
  for (
    let cuantas = Math.min(3, palabras.length - 1);
    cuantas >= 1;
    cuantas--
  ) {
    const antes = palabras.slice(0, -cuantas).join(" ");
    const final = palabras
      .slice(-cuantas)
      .join(" ")
      .replace(/^[-(]+|[.,)]+$/g, "");
    // La presentación (un número) va antes; el laboratorio no es una forma.
    if (!/\d/.test(antes) || !/^[A-ZÁÉÍÓÚÑ]/i.test(final)) continue;
    if (pareceMedicamento(final) || /\bX\s*\d/i.test(final)) continue;
    const laboratorio = laboratorioDelCatalogo(final, laboratorios);
    if (laboratorio)
      return { nombre: antes.replace(/[\s-]+$/, ""), laboratorio };
  }
  return undefined;
}

/** Las palabras del nombre antes de la primera con números ("AMOXICILINA"). */
function busquedaDeMedicamento(nombre: string): string {
  const palabras: string[] = [];
  for (const palabra of nombre.split(" ")) {
    if (/\d/.test(palabra) || palabra.startsWith("(")) break;
    palabras.push(palabra);
  }
  return palabras.join(" ").replace(/[-.,]+$/, "");
}

export function datosDeRenglon(borrador: BorradorDeRenglon): DatosDeRenglon {
  const codigo = borrador.barcode.trim();
  const { nombre, laboratorio } = separarLaboratorio(borrador.name);
  const esMedicamento = pareceMedicamento(nombre);
  const centavos = borrador.cost ? importeACentavos(borrador.cost) : null;
  return {
    barcode: externalGtin(codigo) ? codigo : "",
    name: nombre,
    laboratorio,
    esMedicamento,
    costo: centavos && centavos > 0n ? centavosATexto(centavos) : "",
    busqueda: esMedicamento ? busquedaDeMedicamento(nombre) : "",
    ...(esMedicamento
      ? detallesFarmaceuticos(nombre)
      : { concentracion: "", forma: "", presentacion: "" }),
  };
}

const sinAcentos = (texto: string) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("es-AR");

/**
 * El principio activo de un renglón, según los medicamentos de la base que
 * coinciden con él (SISTEMA-160): los que empiezan como el renglón (nombre o
 * droga: "DICLO" es diclofenac) y tienen su concentración. Si todos son de la
 * misma droga, ésa; si sólo comparten el comienzo ("diclofenac sódico" y
 * "diclofenac potásico"), lo común ("diclofenac"). Con drogas distintas o sin
 * coincidencias, vacío: se completa a mano.
 */
export function drogaDeLaBase(
  datos: Pick<DatosDeRenglon, "busqueda" | "concentracion">,
  referencias: readonly {
    name: string;
    presentation: string;
    activeIngredient: string;
  }[],
): string {
  const primera = sinAcentos(datos.busqueda).split(/[^a-z0-9]+/)[0] ?? "";
  if (primera.length < 4) return "";
  const numero = /\d+(?:[.,]\d+)*/.exec(datos.concentracion)?.[0];
  const drogas = referencias
    .filter((r) => {
      // La primera palabra del nombre o de la droga: "sapropterina
      // diclorhidrato" no es un diclo.
      const inicios = [r.name, r.activeIngredient].map(
        (texto) =>
          sinAcentos(texto)
            .split(/[^a-z0-9]+/)
            .find(Boolean) ?? "",
      );
      return (
        r.activeIngredient.trim() &&
        inicios.some((p) => p.startsWith(primera)) &&
        (!numero ||
          new RegExp(`(^|[^\\d])${numero.replace(".", "\\.")}([^\\d]|$)`).test(
            `${r.name} ${r.presentation}`,
          ))
      );
    })
    .map((r) =>
      sinAcentos(r.activeIngredient).replace(/\s+/g, " ").trim().split(" "),
    );
  if (!drogas.length) return "";
  // Las palabras que comparten todas, desde el comienzo.
  const comun: string[] = [];
  for (const [i, palabra] of drogas[0]!.entries()) {
    if (!drogas.every((d) => d[i] === palabra)) break;
    comun.push(palabra);
  }
  return comun.join(" ");
}
