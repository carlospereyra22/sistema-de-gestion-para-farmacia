// Comparación de principios activos escritos de distintas formas (SISTEMA-128).
// El padrón escribe "ketorolac", "atorvastatin", "clavulanico,ac.",
// "metformina,clorh." o "hidroclorot."; la farmacia carga la droga en
// castellano: "ketorolaco", "atorvastatina", "ácido clavulánico",
// "metformina clorhidrato", "hidroclorotiazida". Reglas puras.

import { claveGuia } from "./guias-principio-activo";

// Sales y formas químicas: no cambian la droga, pero dos sales distintas
// (diclofenac sódico y potásico) no se dan por equivalentes.
const SALES = new Map<string, string>(
  Object.entries({
    sodic: "sodic",
    potasic: "potasic",
    calcic: "calcic",
    magnesic: "magnesic",
    clorhidrat: "clorh",
    clorh: "clorh",
    hidroclorur: "clorh",
    diclorhidrat: "diclorh",
    diclorh: "diclorh",
    bromhidrat: "bromh",
    maleat: "maleat",
    besilat: "besilat",
    mesilat: "mesilat",
    tartrat: "tartrat",
    succinat: "succinat",
    fumarat: "fumarat",
    trometamin: "trometamin",
    trometamol: "trometamin",
    dietilamin: "dietilamin",
    dietilamoni: "dietilamin",
    sulfat: "sulfat",
    fosfat: "fosfat",
    acetat: "acetat",
    citrat: "citrat",
    carbonat: "carbonat",
    gluconat: "gluconat",
    butilbr: "butilbr",
    butilbromur: "butilbr",
    bromur: "bromur",
    br: "bromur",
  }),
);

// Palabras que no son la droga: "ácido", "de", hidratos, "base".
const IGNORADAS = new Set([
  "ac",
  "acid",
  "de",
  "del",
  "y",
  "bas",
  "hidrat",
  "monohidrat",
  "dihidrat",
  "trihidrat",
  "anhidr",
  "micronizad",
]);

// Nombres distintos de la misma droga.
const SINONIMOS = new Map<string, string>(
  Object.entries({
    metamizol: "dipiron",
    metamizolsodic: "dipiron",
    acetaminofen: "paracetamol",
    albuterol: "salbutamol",
    aspirin: "acetilsalicilic",
    ferros: "hierr",
    ferric: "hierr",
  }),
);

export type Palabra = { raiz: string; abreviada: boolean };
export type Componente = { palabras: Palabra[]; sal: string };
export type Droga = { componentes: Componente[] };

// Sin la vocal final: "ketorolaco" y "ketorolac", "atorvastatina" y
// "atorvastatin", "sodico" y "sodica" quedan iguales.
function raizDe(palabra: string): string {
  return palabra.length > 4 ? palabra.replace(/[aeo]s?$/, "") : palabra;
}

function componente(texto: string): Componente {
  // Lo que va entre paréntesis aclara la sal ("acet.y fosf.disod").
  const limpio = texto.replace(/\([^)]*\)?/g, " ");
  const palabras: Palabra[] = [];
  const sales: string[] = [];
  for (const coincidencia of limpio.matchAll(/[a-z0-9]+(\.)?/g)) {
    const base = coincidencia[0].replace(/\.$/, "");
    const raiz = raizDe(base);
    const sal = SALES.get(raiz);
    if (sal) {
      sales.push(sal);
      continue;
    }
    // Letras sueltas ("n-butilbromuro") no son la droga.
    if (base.length < 2 || IGNORADAS.has(raiz) || IGNORADAS.has(base)) continue;
    palabras.push({
      raiz: SINONIMOS.get(raiz) ?? raiz,
      // "hidroclorot." o "gentamic.": se compara por el comienzo.
      abreviada: !!coincidencia[1] && base.length >= 3,
    });
  }
  palabras.sort((a, b) => a.raiz.localeCompare(b.raiz));
  return { palabras, sal: [...new Set(sales)].sort().join(",") };
}

export function drogaDe(principioActivo: string): Droga {
  const clave = claveGuia(principioActivo);
  const componentes = clave
    .split("+")
    .map((parte) => componente(parte))
    .filter((parte) => parte.palabras.length)
    .sort((a, b) =>
      (a.palabras[0]?.raiz ?? "").localeCompare(b.palabras[0]?.raiz ?? ""),
    );
  return { componentes };
}

function mismaPalabra(a: Palabra, b: Palabra): boolean {
  if (a.raiz === b.raiz) return true;
  if (a.abreviada && b.raiz.startsWith(a.raiz)) return true;
  return b.abreviada && a.raiz.startsWith(b.raiz);
}

function mismoComponente(a: Componente, b: Componente): boolean {
  return (
    a.palabras.length === b.palabras.length &&
    a.palabras.every((palabra, i) => {
      const otra = b.palabras[i];
      return !!otra && mismaPalabra(palabra, otra);
    })
  );
}

/**
 * ¿Es la misma droga (o combinación), sin mirar la sal? "ketorolaco" y
 * "ketorolac trometamina" sí; "diclofenac" y "diclofenac+paracetamol" no.
 */
export function mismaDroga(a: Droga, b: Droga): boolean {
  if (!a.componentes.length || a.componentes.length !== b.componentes.length)
    return false;
  // Por orden, y si una abreviatura cambió el orden, buscando su par.
  const libres = [...b.componentes];
  return a.componentes.every((parte) => {
    const indice = libres.findIndex((otra) => mismoComponente(parte, otra));
    if (indice < 0) return false;
    libres.splice(indice, 1);
    return true;
  });
}

/**
 * Misma sal o sal sin decir de un lado: se puede comparar como equivalente.
 * Sales distintas (sódico y potásico) quedan como relacionados.
 */
export function salesCompatibles(a: Droga, b: Droga): boolean {
  const salA = a.componentes.map((parte) => parte.sal);
  const salB = b.componentes.map((parte) => parte.sal);
  return salA.every((sal, i) => {
    const otra = salB[i] ?? "";
    return !sal || !otra || sal === otra;
  });
}

/**
 * Claves del padrón de la misma droga que el texto cargado, de la más
 * parecida a la menos: la exacta, después la de la misma sal, después la que
 * no dice sal y por último las otras sales.
 */
export type ClaveIndexada = { clave: string; droga: Droga };

/** Las claves del padrón ya interpretadas, para no repetirlo en cada consulta. */
export function indexarClaves(claves: Iterable<string>): ClaveIndexada[] {
  const indice: ClaveIndexada[] = [];
  for (const clave of new Set(claves))
    if (clave) indice.push({ clave, droga: drogaDe(clave) });
  return indice;
}

export function clavesDeLaDroga(
  principioActivo: string,
  indice: ClaveIndexada[],
): string[] {
  const exacta = claveGuia(principioActivo);
  const buscada = drogaDe(principioActivo);
  if (!buscada.componentes.length) return [];
  const sal = buscada.componentes.map((parte) => parte.sal).join("|");
  const encontradas: { clave: string; orden: number }[] = [];
  for (const { clave, droga } of indice) {
    if (clave !== exacta && !mismaDroga(buscada, droga)) continue;
    const salClave = droga.componentes.map((parte) => parte.sal).join("|");
    const orden =
      clave === exacta
        ? 0
        : salClave === sal
          ? 1
          : !salClave.replace(/\|/g, "")
            ? 2
            : 3;
    encontradas.push({ clave, orden });
  }
  return encontradas
    .sort((a, b) => a.orden - b.orden || a.clave.length - b.clave.length)
    .map((fila) => fila.clave);
}

const TILDES: Record<string, string> = {
  a: "á",
  e: "é",
  i: "í",
  o: "ó",
  u: "ú",
};

/**
 * Pedazos (4 letras de la raíz de cada droga, con y sin tilde, y de sus
 * sinónimos) para filtrar en la base con "contiene" antes de comparar.
 */
export function iniciosDeBusqueda(textos: string[]): string[] {
  const raices = new Set<string>();
  for (const texto of textos)
    for (const parte of drogaDe(texto).componentes)
      for (const palabra of parte.palabras) {
        raices.add(palabra.raiz);
        for (const [sinonimo, raiz] of SINONIMOS)
          if (raiz === palabra.raiz) raices.add(sinonimo);
      }
  const inicios = new Set<string>();
  for (const raiz of raices) {
    const inicio = raiz.slice(0, 4);
    if (inicio.length < 3 || /^\d+$/.test(inicio)) continue;
    inicios.add(inicio);
    [...inicio].forEach((letra, i) => {
      const conTilde = TILDES[letra];
      if (conTilde)
        inicios.add(inicio.slice(0, i) + conTilde + inicio.slice(i + 1));
    });
  }
  return [...inicios];
}
