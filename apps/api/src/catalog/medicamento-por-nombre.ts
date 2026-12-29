// Un medicamento cargado sólo por su nombre (SISTEMA-221). Lo que se crea desde
// una factura dice «DICLOFENAC 100 MG X 15 CAPS- VENT 3»: ahí están la droga, la
// dosis y la forma. Es estricto: ante la duda no dice nada.

import { formaFarmaceutica } from "./forma-farmaceutica";
import { claveGuia } from "./guias-principio-activo";
import {
  drogaDe,
  mismaDroga,
  type ClaveIndexada,
  type Droga,
} from "./principio-activo";

export type MedicamentoDelNombre = {
  /** «Diclofenac»; vacía si se sabe que es un remedio pero no de qué droga. */
  activeIngredient: string;
  /** «100 mg», o vacío. */
  concentration: string;
  /** «Cápsulas», o vacío. */
  pharmaceuticalForm: string;
};

/** Lo que se sabe de la base, ya preparado para comparar muchos nombres. */
export type IndiceDeNombres = {
  drogas: Droga[];
  /** Las palabras de todas las drogas, para ver si el nombre menciona otra. */
  raices: ReadonlySet<string>;
  /** Las que el padrón escribe cortadas: «hidroclorot.». */
  abreviadas: readonly string[];
  laboratorios: ReadonlySet<string>;
};

// Nutrientes, plantas y productos de perfumería: en el padrón figuran como droga,
// pero en el mostrador la mayoría son suplementos o cosméticos. Las que también son
// parte de una droga van enteras («fibra» no es ciprofibrato, «glicerina» no es
// nitroglicerina) y los minerales, sólo adelante: «levotiroxina sodio» es una sal
// (SISTEMA-222).
export const NO_ALCANZA_EL_NOMBRE =
  /cosmetic|accesorio|protector|producto|dispositivo|medidor|vitamin|^vit\b|mineral|^(?:magnesi|calcio|potasio|sodio|hierro|zinc|cinc|selenio)|\b(?:tiras|fibras?|gasas?|agua|glicerina|urea|leche|talco)\b|proteina|colageno|biotina|creatina|carnitina|omega|aceite|extracto|hierba|algod|alcohol|vaselina|jabon|aloe|cafeina|melatonina|hialuronic|acidos? grasos|levadura|lactobac|probiot|alimento|edulcorante|sacarina|sucralosa|stevia/;

/**
 * «ROSUVASTATINA CALCIO», «ALENDRONATO DE SODIO»: es la sal de esa droga, como
 * «cálcica» o «sódico». El cloruro o el bicarbonato de sodio son otra cosa.
 */
export const conLaSal = (nombre: string) =>
  /^\s*(?:cloruro|bicarbonato|carbonato|citrato|fosfato|sulfato|ascorbato|fluoruro|gluconato|lactato|acetato|yoduro|ioduro|hialuronato|benzoato|perborato|borato|hipoclorito)/i.test(
    nombre,
  )
    ? nombre
    : nombre.replace(
        /^(\s*[a-z]{5,}([a-z]))\s+(?:de\s+)?(sodio|calcio|potasio)(?![a-z])/i,
        (_, droga: string, final: string, sal: string) =>
          `${droga} ${{ s: "sodic", c: "calcic", p: "potasic" }[sal[0]!.toLowerCase()]}${final.toLowerCase() === "a" ? "a" : "o"}`,
      );

const DOSIS =
  /(?<![\dx.,])(?<!x\s)\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)*\s*(?:mg|mcg|ug|ui|%|gr?(?=\s*(?:x\s*\d+\s*)?(?:comp|caps|iny|amp)))(?:\s*\/\s*\d*(?:[.,]\d+)?\s*ml)?(?![a-z])/i;

const FORMA =
  /(?<![a-z])(comprimidos?|compr?s?|caps(?:ulas?)?|cap|jarabe|jbe|suspension|susp|gotas|gts|amp(?:ollas?|s)?|inyectable|iny|supositorios?|supos?|ovulos?|colirio|crema|gel|pomada|unguento|ung)(?![a-z])/i;

const sinTildes = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "");

const palabrasDe = (texto: string) =>
  sinTildes(texto)
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((palabra) => palabra.length >= 3);

const raicesDe = (droga: Droga) =>
  droga.componentes.flatMap((c) => c.palabras.map((p) => p.raiz));

export function prepararIndice(
  claves: readonly ClaveIndexada[],
  laboratorios: readonly string[],
): IndiceDeNombres {
  const drogas = claves
    .filter(({ clave }) => !NO_ALCANZA_EL_NOMBRE.test(clave))
    .map(({ droga }) => droga)
    .filter((droga) => droga.componentes.length);
  return {
    drogas,
    raices: new Set(drogas.flatMap(raicesDe)),
    abreviadas: [
      ...new Set(
        drogas.flatMap((droga) =>
          droga.componentes.flatMap((c) =>
            c.palabras
              .filter((p) => p.abreviada && p.raiz.length >= 5)
              .map((p) => p.raiz),
          ),
        ),
      ),
    ],
    laboratorios: new Set(laboratorios.flatMap(palabrasDe)),
  };
}

/**
 * La droga, la dosis y la forma que dice el nombre, o null. El nombre tiene que
 * empezar por la droga, entera y sin nada más hasta la dosis o la forma (salvo
 * el laboratorio), y no nombrar otra droga después.
 */
export function medicamentoDelNombre(
  nombre: string,
  indice: IndiceDeNombres,
): MedicamentoDelNombre | null {
  const texto = nombre.trim().replace(/\s+/g, " ").normalize("NFC");
  const sal = conLaSal(texto);
  return (
    leerPorLaDroga(texto, indice) ??
    (sal === texto ? null : leerPorLaDroga(sal, indice))
  );
}

function leerPorLaDroga(
  texto: string,
  indice: IndiceDeNombres,
): MedicamentoDelNombre | null {
  const plano = sinTildes(texto);
  const dosis = DOSIS.exec(plano);
  const forma = FORMA.exec(plano);
  // Sin la dosis no alcanza: cápsulas, cremas y geles también son suplementos o
  // perfumería.
  if (!dosis) return null;
  const corte = Math.min(
    plano.search(/\d/),
    forma ? forma.index : Number.POSITIVE_INFINITY,
  );
  const palabras = plano.slice(0, corte).trim().split(" ").filter(Boolean);
  while (
    palabras.length > 1 &&
    indice.laboratorios.has(palabras.at(-1)!.toLowerCase())
  )
    palabras.pop();
  const escrita = palabras.join(" ").replace(/[\s.,;:+\-/(]+$/, "");
  if (escrita.length < 5 || NO_ALCANZA_EL_NOMBRE.test(claveGuia(escrita)))
    return null;
  const droga = drogaDe(escrita);
  const [raiz] = raicesDe(droga);
  if (!raiz || !indice.drogas.some((otra) => mismaDroga(droga, otra)))
    return null;
  // «LOSARTAN 50 MG + HIDROCLOROTIAZIDA 12,5 MG»: no es losartán solo.
  const resto = plano.slice(corte);
  // Tampoco «c/epinefrina».
  if (/\+|(?<![a-z])c\/\s*[a-z]/i.test(resto)) return null;
  const propias = new Set(raicesDe(droga));
  const otras = raicesDe(drogaDe(resto.replace(/[^a-zA-Z ]+/g, " "))).filter(
    (r) =>
      r.length >= 5 &&
      !propias.has(r) &&
      (indice.raices.has(r) || indice.abreviadas.some((a) => r.startsWith(a))),
  );
  if (otras.some((r) => !indice.laboratorios.has(r))) return null;
  return {
    activeIngredient:
      escrita.charAt(0).toUpperCase() + escrita.slice(1).toLowerCase(),
    concentration: dosis[0]
      .toLowerCase()
      .replace(/\s+/g, " ")
      .replace(/(\d)(?=[a-z])/g, "$1 "),
    pharmaceuticalForm: forma ? formaFarmaceutica(forma[0]) : "",
  };
}
