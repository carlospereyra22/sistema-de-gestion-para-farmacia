import { LARGO_MENSAJE } from "./catalogo-chat-reglas";

/**
 * El prospecto en el chat del catálogo (DRO-42): "¿cuál es el prospecto?",
 * "¿cómo se toma?", "¿para qué sirve?". Primero la ficha publicada de la
 * marca (PR Vademécum, la misma que muestra el botón Prospecto de la
 * gestión); si la marca no tiene, la guía por droga, avisando que es
 * orientativa. Lo que no está en la base no se contesta: lo ve el equipo.
 */

/** La ficha publicada de una marca (`MedicineMonograph`). */
export type FichaPublicada = {
  name: string;
  laboratory: string;
  therapeuticAction: string;
  composition: string;
  indications: string;
  dosage: string;
  sourceUrl: string;
};

/** La guía por principio activo (`MedicineActiveGuide`), ya por forma. */
export type GuiaDeLaDroga = {
  activeIngredient: string;
  therapeuticAction: string;
  usage: string;
  dosage: string;
  route: string;
  /** "ia": resumen orientativo que todavía no revisó un farmacéutico. */
  dosageSource: string;
  /** La dosis guardada es de otra forma: hay que ir al prospecto. */
  dosageOtherForm?: boolean;
};

/** Lo que entra de cada parte del prospecto en un mensaje del chat. */
const LARGO_DE_CADA_PARTE = 280;

/**
 * El texto cortado en una oración (o una palabra) antes de `largo`, con "…"
 * si se cortó. Los prospectos son largos y el mensaje del chat va hasta 1000.
 */
export function resumido(texto: string, largo = LARGO_DE_CADA_PARTE) {
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (limpio.length <= largo) return limpio;
  const corte = limpio.slice(0, largo);
  const finDeOracion = corte.lastIndexOf(". ");
  if (finDeOracion > largo * 0.5) return corte.slice(0, finDeOracion + 1);
  const espacio = corte.lastIndexOf(" ");
  return `${corte.slice(0, espacio > 0 ? espacio : largo).replace(/[,;:]$/, "")}…`;
}

const AVISO =
  "Es información de referencia: la indicación para cada paciente la da el médico.";

/** "ALPLAX (Gador)": el nombre y, si no lo dice, el laboratorio. */
function nombreConLaboratorio(ficha: FichaPublicada) {
  const laboratorio = ficha.laboratory.trim();
  return laboratorio &&
    !ficha.name.toLowerCase().includes(laboratorio.toLowerCase())
    ? `${ficha.name} (${laboratorio})`
    : ficha.name;
}

/**
 * Lo que dice el prospecto, para poner antes de la lista de opciones. Null
 * si no hay ficha ni guía con algo para decir.
 */
export function textoDelProspecto(
  ficha: FichaPublicada | null,
  guia: GuiaDeLaDroga | null,
): string | null {
  if (ficha && (ficha.indications.trim() || ficha.dosage.trim())) {
    // Lo que la ficha no trae (algunas sólo tienen indicaciones), de la guía.
    const paraQue = ficha.indications.trim() || guia?.usage.trim() || "";
    const como = ficha.dosage.trim();
    const renglones = [
      paraQue ? `• Para qué se usa: ${resumido(paraQue)}` : "",
      como ? `• Cómo se usa: ${resumido(como)}` : "",
      ficha.composition.trim()
        ? `• Composición: ${resumido(ficha.composition, 160)}`
        : "",
    ].filter(Boolean);
    return [
      `Del prospecto de ${nombreConLaboratorio(ficha)}:`,
      ...renglones,
      `Prospecto completo: ${ficha.sourceUrl}`,
      AVISO,
    ].join("\n");
  }
  if (!guia || !(guia.usage.trim() || guia.dosage.trim())) return null;
  const dosis =
    guia.dosage.trim() && !guia.dosageOtherForm ? guia.dosage.trim() : "";
  const renglones = [
    guia.usage.trim() ? `• Para qué se usa: ${resumido(guia.usage)}` : "",
    dosis
      ? `• Dosis habitual en adultos${guia.dosageSource === "ia" ? " (orientativa)" : ""}: ${resumido(dosis)}`
      : "",
    guia.route.trim() ? `• Vía: ${guia.route.trim()}` : "",
  ].filter(Boolean);
  return [
    // Sin "no tengo el prospecto": la IA lo repetía y se comía la guía.
    `Según la guía de ${guia.activeIngredient} (orientativa, no es el prospecto de la marca):`,
    ...renglones,
    AVISO,
  ].join("\n");
}

/**
 * La respuesta que entra en un mensaje del chat. Si se pasa (una lista
 * larga, el prospecto y las opciones), se corta en un renglón entero y se
 * avisa: el botón de la búsqueda lleva al resto. Antes una respuesta larga
 * fallaba al guardarse y se reintentaba recién a los 2 minutos (DRO-42).
 */
export function queEntreEnElMensaje(texto: string, largo = LARGO_MENSAJE) {
  if (texto.length <= largo) return texto;
  const cola = "\n…y más en el catálogo.";
  const renglones = texto.split("\n");
  const elegidos: string[] = [];
  let usado = cola.length;
  for (const renglon of renglones) {
    if (usado + renglon.length + 1 > largo) break;
    elegidos.push(renglon);
    usado += renglon.length + 1;
  }
  // Un solo renglón larguísimo: se corta por palabras.
  if (!elegidos.length) return resumido(texto, largo);
  return `${elegidos.join("\n").trimEnd()}${cola}`;
}
