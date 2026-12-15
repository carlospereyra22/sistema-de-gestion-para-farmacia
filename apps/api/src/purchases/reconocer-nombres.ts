/**
 * Reconocer medicamentos por el nombre (SISTEMA-137). Cada proveedor escribe el
 * mismo producto a su manera ("IBUPROFENO 400MG X20 COMP", "Ibuprofeno 400 mg
 * comprimidos x 20"): se separa en partes (palabras, concentraciones, cantidad
 * del envase y forma) y se comparan las partes.
 *
 * Pedido del usuario: si son tal cual, se vincula solo; si no, se propone,
 * pero sólo cuando es preciso ("no me tiene que estar proponiendo cualquier
 * medicamento"). Ante la duda no se propone nada.
 */

export type Medida = {
  /** Valor en la unidad base (mg, ml, ui o %), como texto exacto. */
  valor: string;
  /** mg, ml, ui, %, mg/ml o "" si el número vino sin unidad. */
  unidad: string;
  /** El número tal como se escribió (para comparar un número sin unidad). */
  crudo: string;
};

export type NombreAnalizado = {
  /** Palabras que identifican el producto (marca, droga, sal), sin repetir. */
  palabras: string[];
  medidas: Medida[];
  /** Unidades del envase (x 20, c/20, 20 comp). */
  cantidad: number | null;
  /** Forma farmacéutica normalizada (comprimido, capsula, jarabe…). */
  forma: string | null;
  /** Las partes en orden fijo: dos nombres "tal cual" tienen la misma clave. */
  clave: string;
  /** Palabras del laboratorio del producto, si se conoce. */
  laboratorio?: string[];
  /**
   * Lo que la factura pone al final después de un guion ("… -SAVANT",
   * "… -KILAB"): el laboratorio, a veces cortado ("-SAVA", "-SAVAT").
   */
  sufijo?: string[];
  /** Palabras de la droga del producto, si se conoce ("ibuprofeno"). */
  droga?: string[];
};

/** Abreviaturas de forma farmacéutica que usan las droguerías. */
const FORMAS: Record<string, string> = {
  comp: "comprimido",
  com: "comprimido",
  comps: "comprimido",
  comprimido: "comprimido",
  comprimidos: "comprimido",
  compr: "comprimido",
  comprim: "comprimido",
  cmp: "comprimido",
  cpr: "comprimido",
  cpd: "comprimido",
  cp: "comprimido",
  tab: "comprimido",
  tabs: "comprimido",
  tableta: "comprimido",
  tabletas: "comprimido",
  grag: "comprimido",
  gragea: "comprimido",
  grageas: "comprimido",
  caps: "capsula",
  cap: "capsula",
  capsula: "capsula",
  capsulas: "capsula",
  capsul: "capsula",
  cps: "capsula",
  softgel: "capsula",
  softgels: "capsula",
  jbe: "jarabe",
  jar: "jarabe",
  jarabe: "jarabe",
  gts: "gotas",
  gotas: "gotas",
  gota: "gotas",
  susp: "suspension",
  suspension: "suspension",
  amp: "ampolla",
  amps: "ampolla",
  ampolla: "ampolla",
  ampollas: "ampolla",
  iny: "inyectable",
  inyectable: "inyectable",
  inyect: "inyectable",
  vial: "vial",
  viales: "vial",
  jga: "jeringa",
  jeringa: "jeringa",
  jeringas: "jeringa",
  crema: "crema",
  cr: "crema",
  crem: "crema",
  gel: "gel",
  ung: "unguento",
  unguento: "unguento",
  pomada: "pomada",
  pom: "pomada",
  inh: "inhalador",
  inhal: "inhalador",
  inhalador: "inhalador",
  sol: "solucion",
  solucion: "solucion",
  spray: "spray",
  aerosol: "aerosol",
  aer: "aerosol",
  sobre: "sobre",
  sobres: "sobre",
  sob: "sobre",
  sup: "supositorio",
  supositorio: "supositorio",
  supositorios: "supositorio",
  ovulo: "ovulo",
  ovulos: "ovulo",
  ovul: "ovulo",
  supos: "supositorio",
  parche: "parche",
  parches: "parche",
  parch: "parche",
  colirio: "colirio",
  locion: "locion",
  loc: "locion",
  shampoo: "shampoo",
  polvo: "polvo",
  polv: "polvo",
  emulsion: "emulsion",
  emul: "emulsion",
  spr: "spray",
  comprimidosrecubiertos: "comprimido",
};

/** Abreviaturas de sales y palabras de la droga. */
const PALABRAS: Record<string, string> = {
  clorh: "clorhidrato",
  clorhid: "clorhidrato",
  clorhidr: "clorhidrato",
  sod: "sodico",
  sodica: "sodico",
  pot: "potasico",
  potasica: "potasico",
  vit: "vitamina",
  vitam: "vitamina",
};

/** Palabras que no identifican el producto. */
const SIN_PESO = new Set([
  "de",
  "del",
  "la",
  "el",
  "con",
  "y",
  "p",
  "en",
  "por",
  "x",
  "un",
  "u",
  "ud",
  "uds",
  "unid",
  "unidad",
  "unidades",
  "re",
  "rec",
  "ran",
  "recub",
  "recubierto",
  "recubiertos",
  "recubiertas",
  "env",
  "envase",
  "envases",
  "caja",
  "cajas",
  "blister",
  "blisters",
  "frasco",
  "fco",
  "pack",
  "oral",
  "uso",
  "lab",
  "laboratorio",
  "venta",
  "libre",
  "bajo",
  "receta",
  "nuevo",
  "nueva",
  "promo",
  "formula",
  "estuche",
  "est",
  "bl",
  "blist",
]);

type Unidad = { base: string; factor: number };
const UNIDADES: Record<string, Unidad> = {
  mg: { base: "mg", factor: 1 },
  g: { base: "mg", factor: 1000 },
  gr: { base: "mg", factor: 1000 },
  grs: { base: "mg", factor: 1000 },
  mcg: { base: "mg", factor: 0.001 },
  ug: { base: "mg", factor: 0.001 },
  ml: { base: "ml", factor: 1 },
  cc: { base: "ml", factor: 1 },
  l: { base: "ml", factor: 1000 },
  lt: { base: "ml", factor: 1000 },
  ui: { base: "ui", factor: 1 },
  "%": { base: "%", factor: 1 },
  // Apósitos y gasas: medidas en mm.
  mm: { base: "mm", factor: 1 },
  cm: { base: "mm", factor: 10 },
  // Inhaladores: dosis.
  ds: { base: "dosis", factor: 1 },
  dosis: { base: "dosis", factor: 1 },
};

const NUMERO = /^\d+(?:\.\d+)?$/;
const unidadesRe = Object.keys(UNIDADES)
  .filter((u) => u !== "%")
  .sort((a, b) => b.length - a.length)
  .join("|");
const formasRe = Object.keys(FORMAS)
  .sort((a, b) => b.length - a.length)
  .join("|");

/** Un número con pocos decimales y sin ceros de más ("0.50" → "0.5"). */
function texto(valor: number) {
  return String(Math.round(valor * 1e6) / 1e6);
}

function medida(crudo: string, unidad: string): Medida {
  const u = UNIDADES[unidad];
  const n = Number(crudo);
  return u
    ? { valor: texto(n * u.factor), unidad: u.base, crudo: texto(n) }
    : { valor: texto(n), unidad: "", crudo: texto(n) };
}

/** Prepara el texto: minúsculas, sin tildes y con números y unidades separados. */
function preparar(nombre: string) {
  return (
    nombre
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      // 1.500.000 → 1500000 (miles con punto).
      .replace(/\b\d{1,3}(?:\.\d{3}){2,}(?![\d.])/g, (n) =>
        n.replace(/\./g, ""),
      )
      // "(9BLIST)", "(X10BLIST)", "X 10 BLISTERS": cómo viene armada la caja,
      // no una concentración (SISTEMA-158). Pegado a otro número no:
      // "X10X10 BLISTER" es la caja de 100.
      .replace(
        /(?<![\dx])\(?\s*(?:x\s*)?\d+\s*(?:blisters?|blist|bl)\b\s*\)?/g,
        " ",
      )
      // 0,5 → 0.5 (decimal con coma).
      .replace(/(\d),(\d)/g, "$1.$2")
      // Un punto que no es decimal separa ("comp.x 16").
      .replace(/(?<!\d)\.|\.(?!\d)/g, " ")
      // 0.5% → 0.5 % (el porcentaje es una medida).
      .replace(/(\d)\s*%/g, "$1 %")
      // 400mg → 400 mg; 20comp → 20 comp.
      .replace(
        new RegExp(`(\\d)(${unidadesRe}|%|${formasRe})\\b`, "g"),
        "$1 $2",
      )
      // Cualquier otro número pegado a letras ("210ds", "12.5x"): se separa
      // para no perder el número.
      .replace(/(\d)([a-z])/g, "$1 $2")
      // La forma pegada a la cantidad ("gelx350", "compx20").
      .replace(new RegExp(`\\b(${formasRe})x(\\d)`, "g"), "$1 x $2")
      // La marca pegada a la concentración ("atenix50"); "b12" o "d3" no.
      .replace(/\b([a-z]{3,})(\d)/g, "$1 $2")
      // "p/masajes", "adit/col": la barra entre letras separa.
      .replace(/([a-z])\/(?!ml\b)([a-z])/g, "$1 $2")
      // x20, c/20 → x 20, c/ 20.
      .replace(/\b(x|c\/)(\d)/g, "$1 $2")
      .replace(/\bc\/\s*/g, "x ")
      .replace(/\bpor\s+(?=\d)/g, "x ")
      // Concentración por volumen: 250 mg/5 ml → 50 mg/ml. Al final, para
      // que los pasos de arriba no la separen.
      .replace(
        /(\d+(?:\.\d+)?)\s*(mg|g|mcg)\s*\/\s*(\d+(?:\.\d+)?)?\s*ml\b/g,
        (_t, valor: string, unidad: string, volumen?: string) => {
          const mg = Number(valor) * UNIDADES[unidad]!.factor;
          return ` ${texto(mg / Number(volumen || 1))}mg/ml `;
        },
      )
  );
}

/**
 * El final del renglón después de un guion: "… -SAVANT" o "… -VENT 3" es el
 * laboratorio; "… -5952" o "…X250ML-4810", un código del proveedor. El
 * laboratorio va con un espacio de algún lado del guion ("… -SAVANT.",
 * "…CAPS- VENT 3"): "ALLEGRA-D" es el nombre. El punto final no cuenta.
 */
function separarSufijo(nombre: string) {
  const codigo = /\s*-\s*\d{3,}[\s.]*$/.exec(nombre);
  if (codigo) return { resto: nombre.slice(0, codigo.index), sufijo: [] };
  const laboratorio =
    /(?:\s-\s*|-\s+)([a-z][a-z .&]*[a-z])(?:\s+\d{1,2})?[\s.,;]*$/i.exec(
      nombre.normalize("NFD").replace(/[̀-ͯ]/g, ""),
    );
  if (!laboratorio) return { resto: nombre, sufijo: [] };
  const sufijo = laboratorio[1]!
    .toLowerCase()
    .split(/[\s.&]+/)
    .filter((w) => w.length >= 2 && !SIN_PESO.has(w));
  if (!sufijo.some((w) => w.length >= 3)) return { resto: nombre, sufijo: [] };
  return { resto: nombre.slice(0, laboratorio.index), sufijo };
}

export function analizarNombre(nombre: string): NombreAnalizado {
  const { resto, sufijo } = separarSufijo(nombre);
  const tokens = preparar(resto)
    .split(/[^a-z0-9.%/]+/)
    .map((t) => t.replace(/^[./]+|[./]+$/g, ""))
    .filter(Boolean);
  const palabras = new Set<string>();
  const medidas: Medida[] = [];
  let cantidad: number | null = null;
  let forma: string | null = null;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    const siguiente = tokens[i + 1];
    const porVolumen = /^(\d+(?:\.\d+)?)mg\/ml$/.exec(t);
    if (porVolumen) {
      medidas.push({
        valor: porVolumen[1]!,
        unidad: "mg/ml",
        crudo: porVolumen[1]!,
      });
      continue;
    }
    if (t === "x" && siguiente && NUMERO.test(siguiente)) {
      const unidad = tokens[i + 2];
      if (unidad && UNIDADES[unidad] && UNIDADES[unidad].base !== "%") {
        // x 100 ml: el tamaño del envase.
        medidas.push(medida(siguiente, unidad));
        i += 2;
      } else if (cantidad !== null && Number(siguiente) === cantidad) {
        // La misma cantidad otra vez ("X 80COMP" y "Caja x 80 comprimidos",
        // nombre y presentación juntos): no es otra medida (SISTEMA-158).
        i += 1;
      } else if (!/^\d+$/.test(siguiente) || cantidad !== null) {
        // "x 12.5" o una segunda cantidad: es una medida, no el envase.
        medidas.push(medida(siguiente, ""));
        i += 1;
      } else {
        cantidad = Number(siguiente);
        i += 1;
      }
      continue;
    }
    // 500/125 mg: dos concentraciones con la misma unidad.
    const doble = /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(t);
    if (doble) {
      const unidad = siguiente && UNIDADES[siguiente] ? siguiente : "";
      medidas.push(medida(doble[1]!, unidad), medida(doble[2]!, unidad));
      if (unidad) i += 1;
      continue;
    }
    if (NUMERO.test(t)) {
      if (siguiente && UNIDADES[siguiente]) {
        medidas.push(medida(t, siguiente));
        i += 1;
      } else if (siguiente && FORMAS[siguiente]) {
        // 20 comp: la cantidad del envase.
        cantidad = Number(t);
      } else {
        medidas.push(medida(t, ""));
      }
      continue;
    }
    if (FORMAS[t]) {
      forma = FORMAS[t];
      continue;
    }
    // Una letra sola cuenta ("Atopix L", "Vitamina C"): distingue productos.
    if (/^[a-z][a-z0-9]*$/.test(t) && !SIN_PESO.has(t)) {
      palabras.add(PALABRAS[t] ?? t);
    }
  }
  for (const w of sufijo) palabras.add(w);
  const lista = [...palabras].sort();
  const claveMedidas = medidas
    .map((m) => `${m.valor}${m.unidad}`)
    .sort()
    .join(",");
  return {
    palabras: lista,
    medidas,
    cantidad,
    forma,
    clave: `${lista.join(" ")}|${claveMedidas}|${cantidad ?? ""}|${forma ?? ""}`,
    ...(sufijo.length ? { sufijo } : {}),
  };
}

/** ¿"sava" o "savat" (cortado al final del renglón) es "savant"? */
function abreviaLaboratorio(w: string, laboratorio: string) {
  if (w.length < 3) return false;
  if (laboratorio.startsWith(w)) return true;
  let comunes = 0;
  while (
    comunes < w.length &&
    comunes < laboratorio.length &&
    w[comunes] === laboratorio[comunes]
  )
    comunes++;
  // Cortado con una letra mal: "SAVAT" por "SAVANT".
  return comunes >= 4 && w.length - comunes <= 1;
}

/** Los comienzos (3+ letras) de las palabras de laboratorio, por conjunto. */
const comienzos = new WeakMap<ReadonlySet<string>, Set<string>>();
function comienzaComoLaboratorio(w: string, laboratorios: ReadonlySet<string>) {
  let todos = comienzos.get(laboratorios);
  if (!todos) {
    todos = new Set();
    for (const l of laboratorios)
      for (let n = 3; n <= l.length; n++) todos.add(l.slice(0, n));
    comienzos.set(laboratorios, todos);
  }
  return todos.has(w);
}

/** ¿La palabra de la factura es la del producto, entera o abreviada? */
function mismaPalabra(factura: string, producto: string) {
  if (factura === producto) return true;
  // Abreviada en la factura ("ibuprof" por "ibuprofeno"), desde 5 letras.
  // Al revés no: "alprazolam" en la factura no es el producto "Alprazol".
  return factura.length >= 5 && producto.startsWith(factura);
}

function mismaMedida(a: Medida, b: Medida) {
  if (a.unidad && b.unidad) return a.unidad === b.unidad && a.valor === b.valor;
  // Un número sin unidad ("Ibupirac 400") vale si es el mismo número.
  return a.crudo === b.crudo;
}

/** Las mismas medidas de los dos lados, una por una. */
function mismasMedidas(a: Medida[], b: Medida[]) {
  if (a.length !== b.length) return false;
  const libres = [...b];
  for (const m of a) {
    const i = libres.findIndex((otra) => mismaMedida(m, otra));
    if (i < 0) return false;
    libres.splice(i, 1);
  }
  return true;
}

export type Parecido = "igual" | "parecido";

/**
 * Compara el renglón de la factura con un producto. "igual": son tal cual
 * (mismas partes). "parecido": todas las palabras del producto están en la
 * factura (enteras o abreviadas), con las mismas concentraciones y la misma
 * cantidad, la misma forma si las dos la dicen, y lo que la factura dice de
 * más es sólo el laboratorio (el del producto, si se conoce). Si no, null.
 * `laboratorios`: palabras de nombres de laboratorios (padrón y catálogo).
 */
export function compararNombres(
  factura: NombreAnalizado,
  producto: NombreAnalizado,
  laboratorios: ReadonlySet<string> = new Set(),
): Parecido | null {
  if (!producto.palabras.length || !factura.palabras.length) return null;
  if (factura.clave === producto.clave) return "igual";
  // Sin concentración ni cantidad no hay cómo distinguir presentaciones.
  if (!producto.medidas.length && producto.cantidad === null) return null;
  if (!mismasMedidas(factura.medidas, producto.medidas)) return null;
  // La misma cantidad del envase; si sólo un lado la dice, hay duda.
  if (factura.cantidad !== producto.cantidad) return null;
  if (factura.forma && producto.forma && factura.forma !== producto.forma)
    return null;
  // Las palabras del producto, todas en la factura.
  const usadas = new Set<number>();
  for (const palabra of producto.palabras) {
    const i = factura.palabras.findIndex(
      (otra, j) => !usadas.has(j) && mismaPalabra(otra, palabra),
    );
    if (i < 0) return null;
    usadas.add(i);
  }
  // Al menos una palabra de peso (la marca o la droga).
  if (!producto.palabras.some((p) => p.length >= 4)) return null;
  // Lo que la factura dice de más sólo puede ser el laboratorio: "ALERPRIV D"
  // o "ACULAR LS" son otros productos, y otro laboratorio es otro producto.
  // Al final después de un guion, el laboratorio puede venir cortado.
  const propio = producto.laboratorio ?? [];
  let soloSuLaboratorio = true;
  for (const [j, w] of factura.palabras.entries()) {
    if (usadas.has(j)) continue;
    const delSufijo = factura.sufijo?.includes(w) ?? false;
    if (
      propio.some(
        (l) => mismaPalabra(w, l) || (delSufijo && abreviaLaboratorio(w, l)),
      )
    )
      continue;
    // La droga del producto junto a su marca ("IBUPROFENO FABOGESIC") lo
    // confirma: no es otro producto.
    if (producto.droga?.some((d) => mismaPalabra(w, d))) continue;
    if (propio.length) return null;
    if (
      !laboratorios.has(w) &&
      !(delSufijo && comienzaComoLaboratorio(w, laboratorios))
    )
      return null;
    soloSuLaboratorio = false;
  }
  // Tal cual más el laboratorio del producto ("… X 30 BAGÓ"): es el mismo.
  const palabrasEnteras = producto.palabras.every((p) =>
    factura.palabras.includes(p),
  );
  if (
    soloSuLaboratorio &&
    propio.length &&
    palabrasEnteras &&
    factura.forma === producto.forma &&
    // Con las unidades escritas: "400" sin "mg" no es tal cual.
    factura.medidas.every((m) => m.unidad) &&
    producto.medidas.every((m) => m.unidad)
  )
    return "igual";
  return "parecido";
}

/** Puntaje para elegir entre varios parecidos: más palabras en común, mejor. */
export function puntaje(factura: NombreAnalizado, producto: NombreAnalizado) {
  return (
    producto.palabras.length * 10 -
    (factura.palabras.length - producto.palabras.length) +
    (factura.forma && factura.forma === producto.forma ? 2 : 0) +
    (factura.cantidad !== null && factura.cantidad === producto.cantidad
      ? 2
      : 0)
  );
}

export type Resultado<T> =
  | { tipo: "igual"; item: T }
  | { tipo: "parecido"; item: T }
  | { tipo: "varios" }
  | null;

/**
 * El producto que corresponde al renglón: uno solo "igual", o un "parecido"
 * que gana claro a los demás. Si dos quedan empatados, "varios": no se propone.
 */
export function elegir<T>(
  factura: NombreAnalizado,
  candidatos: readonly { item: T; nombre: NombreAnalizado }[],
  laboratorios: ReadonlySet<string> = new Set(),
): Resultado<T> {
  // Un mismo producto puede venir con más de un nombre (el del catálogo y el
  // del padrón): cuenta una vez, con su mejor nombre.
  const iguales = new Set<T>();
  const mejores = new Map<T, number>();
  for (const c of candidatos) {
    const r = compararNombres(factura, c.nombre, laboratorios);
    if (r === "igual") iguales.add(c.item);
    else if (r === "parecido")
      mejores.set(
        c.item,
        Math.max(mejores.get(c.item) ?? -Infinity, puntaje(factura, c.nombre)),
      );
  }
  if (iguales.size === 1) return { tipo: "igual", item: [...iguales][0]! };
  if (iguales.size > 1) return { tipo: "varios" };
  const parecidos = [...mejores].map(([item, puntos]) => ({ item, puntos }));
  if (!parecidos.length) return null;
  parecidos.sort((a, b) => b.puntos - a.puntos);
  if (parecidos.length > 1 && parecidos[0]!.puntos === parecidos[1]!.puntos)
    return { tipo: "varios" };
  const ganador = parecidos[0]!.item;
  if (hayVarianteMasPrecisa(factura, ganador, candidatos))
    return { tipo: "varios" };
  return { tipo: "parecido", item: ganador };
}

/**
 * La factura dice algo de más ("BIFORT- FRUT") y hay otro producto que es el
 * mismo con una palabra más que empieza así ("Bifort-Frutilla"): el parecido
 * puede ser ése, así que no se propone ninguno.
 */
function hayVarianteMasPrecisa<T>(
  factura: NombreAnalizado,
  ganador: T,
  candidatos: readonly { item: T; nombre: NombreAnalizado }[],
) {
  const suyos = candidatos.filter((c) => c.item === ganador);
  // El laboratorio del final no es una variante.
  const sobrantes = factura.palabras.filter(
    (w) =>
      w.length >= 3 &&
      !factura.sufijo?.includes(w) &&
      !suyos.some((c) => c.nombre.droga?.some((d) => mismaPalabra(w, d))) &&
      !suyos.some((c) => c.nombre.palabras.some((p) => mismaPalabra(w, p))),
  );
  if (!sobrantes.length) return false;
  return candidatos.some(
    (c) =>
      c.item !== ganador &&
      suyos.some((s) =>
        s.nombre.palabras.every((p) => c.nombre.palabras.includes(p)),
      ) &&
      c.nombre.palabras.some((p) => sobrantes.some((w) => p.startsWith(w))),
  );
}

/** Palabras de nombres de laboratorio que no lo identifican. */
export const PALABRAS_GENERICAS_DE_LABORATORIO = new Set([
  "laboratorio",
  "laboratorios",
  "lab",
  "labs",
  "sa",
  "srl",
  "saic",
  "sacifi",
  "argentina",
  "pharma",
  "pharm",
  "farma",
  "generic",
  "generics",
  "genericos",
  "group",
  "de",
  "del",
  "y",
]);

/**
 * ¿La factura nombra este laboratorio? (SISTEMA-158) Alguna palabra propia
 * ("savant" de "Savant Pharm"), entera, abreviada desde 5 letras o, al final
 * después del guion, cortada ("SAVA"). "Pharm" o "Laboratorios" solas no.
 */
export function nombraLaboratorio(
  factura: NombreAnalizado,
  laboratorio: readonly string[],
) {
  const propias = laboratorio.filter(
    (l) => l.length >= 3 && !PALABRAS_GENERICAS_DE_LABORATORIO.has(l),
  );
  return factura.palabras.some((w) =>
    propias.some(
      (l) =>
        mismaPalabra(w, l) ||
        (Boolean(factura.sufijo?.includes(w)) && abreviaLaboratorio(w, l)),
    ),
  );
}

/**
 * Sales y formas de la droga que las facturas casi nunca escriben
 * ("DICLOFENAC 100 MG" es diclofenac sódico o potásico).
 */
const SALES = new Set([
  "sodico",
  "potasico",
  "calcico",
  "magnesico",
  "clorhidrato",
  "bromhidrato",
  "sulfato",
  "maleato",
  "besilato",
  "citrato",
  "fosfato",
  "acetato",
  "mesilato",
  "succinato",
  "tartrato",
  "fumarato",
  "hiclato",
  "hidrato",
  "monohidrato",
  "dihidrato",
  "trihidrato",
  "acido",
]);

/**
 * La droga para reconocer un genérico por su nombre (SISTEMA-158):
 * "diclofenac sódico" queda "diclofenac"; "clavulánico,ácido" queda
 * "clavulanico". Si la factura dice la sal y es otra, la palabra de más hace
 * que no coincida.
 */
export function drogaParaReconocer(droga: string) {
  return analizarNombre(droga.replace(/[,+]/g, " "))
    .palabras.filter((w) => !SALES.has(w))
    .join(" ");
}

/** Las palabras de peso del nombre, para buscar candidatos (4+ letras). */
export function palabrasParaBuscar(nombre: NombreAnalizado) {
  return nombre.palabras.filter((p) => p.length >= 4);
}
