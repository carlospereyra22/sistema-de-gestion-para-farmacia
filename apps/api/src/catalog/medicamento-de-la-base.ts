// Un medicamento cargado sólo por su nombre que no se deja leer por la droga
// sola (SISTEMA-221): con la marca («TAFIROL 500 X 30 COMP»), sin la unidad
// («ENALAPRIL 10 X 30»), sin la dosis («LORATADINA JARABE») o con la droga
// cortada. Se compara contra la base y sólo cuenta lo que es un remedio: las
// leches, los cosméticos y los suplementos también figuran ahí.

import {
  analizarNombre,
  type NombreAnalizado,
} from "../purchases/reconocer-nombres";
import { formaFarmaceutica } from "./forma-farmaceutica";
import { claveGuia } from "./guias-principio-activo";
import {
  conLaSal,
  NO_ALCANZA_EL_NOMBRE,
  type MedicamentoDelNombre,
} from "./medicamento-por-nombre";
import {
  drogaDe,
  indexarClaves,
  mismaDroga,
  type ClaveIndexada,
  type Droga,
} from "./principio-activo";

export type ItemDeLaBase = {
  name: string;
  presentation: string;
  laboratory: string;
  guideKey: string;
  activeIngredient: string;
  doseText: string;
  saleCondition: string;
  therapeuticAction: string;
};

type Fila = { item: ItemDeLaBase; droga: Droga; analizada?: NombreAnalizado };

export type IndiceDeLaBase = {
  /** Primera palabra de la marca → marca entera → sus presentaciones. */
  marcas: Map<string, Map<string, Fila[]>>;
  /** Marcas con receta que la base trae sin la droga. */
  sinDroga: Map<string, Fila[]>;
  porClave: Map<string, Fila[]>;
  claves: ClaveIndexada[];
  /** Las drogas que son sólo remedio. */
  remedios: ReadonlySet<string>;
  laboratorios: ReadonlySet<string>;
};

/** La droga queda vacía si se sabe que es un remedio pero no de qué. */
export type EncontradoEnLaBase = MedicamentoDelNombre & { guideKey: string };

const plano = (texto: string) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const letras = (texto: string) =>
  plano(texto)
    .split(/[^a-z]+/)
    .filter(Boolean);

/** «LANX EP 25 MG» es la marca «LANX EP», no «LANX EP MG». */
const palabrasDeLaMarca = (texto: string) =>
  letras(texto.replace(/(\d)\s*(?:mg|mcg|ml|gr?|ui)\b/gi, "$1"));

// Con receta también hay leches y nutrición. Ojo con las palabras que son parte de
// otra: «hipoglucemiante», «rehidratante oral» y «reactivador cerebrovascular» sí
// son remedios (SISTEMA-222).
const NO_ES_REMEDIO =
  /aliment|formula|nutri|suplement|complemento (?:dietari|vitamin|nutri)|cosmetic|higiene|(?<!re)hidratante|humectante|dietari|espesante|accesorio|dispositivo|diagnostico|control glucosa|autocontrol|(?<![a-z])tiras(?![a-z])|(?<![a-z])reactivos?(?![a-z])|pendiente/;
// De venta libre, sólo lo que claramente trata algo.
const REMEDIO_LIBRE =
  /analges|digestivo|coleretic|antiinfl|antifebril|antihistam|antialerg|antimicot|antiacido|antiulcer|gastrica|expector|mucolit|laxante|antidiarr|antigrip|antiviral|antibiot|antiespasm|antihemorr|antiemet|antitus|antitabaq|anticoncept|descongest|antiagreg|antipruri|antialop|anestesico local|antirreumat|bucofar/;

const NO_ES_DROGA =
  /^(siliconas|hilo de plata|magnesio(?!,valproato)|metionina|cistina|arnica|cascara|sodio,bicarbonato|tiras|urea|accesorio|dispositivo)/;

function esRemedio(item: ItemDeLaBase): boolean | null {
  if (NO_ES_DROGA.test(item.guideKey)) return false;
  const accion = plano(item.therapeuticAction);
  if (accion && NO_ES_REMEDIO.test(accion)) return false;
  if (/receta/i.test(item.saleCondition)) return true;
  return accion ? REMEDIO_LIBRE.test(accion) : null;
}

export function prepararBase(items: readonly ItemDeLaBase[]): IndiceDeLaBase {
  const drogas = new Map<string, Droga>();
  const marcas: IndiceDeLaBase["marcas"] = new Map();
  const porClave: IndiceDeLaBase["porClave"] = new Map();
  const sinDroga: IndiceDeLaBase["sinDroga"] = new Map();
  const votos = new Map<string, { si: number; no: number }>();
  const laboratorios = new Set<string>();
  for (const item of items) {
    for (const palabra of letras(item.laboratory))
      if (palabra.length >= 3) laboratorios.add(palabra);
    const palabras = palabrasDeLaMarca(item.name);
    if (!item.guideKey) {
      if (item.activeIngredient && esRemedio(item)) {
        const marca = palabras.join(" ");
        const fila = { item, droga: { componentes: [] } };
        const filas = sinDroga.get(marca);
        if (filas) filas.push(fila);
        else sinDroga.set(marca, [fila]);
      }
      continue;
    }
    let droga = drogas.get(item.guideKey);
    if (!droga) drogas.set(item.guideKey, (droga = drogaDe(item.guideKey)));
    const fila: Fila = { item, droga };
    const deLaClave = porClave.get(item.guideKey);
    if (deLaClave) deLaClave.push(fila);
    else porClave.set(item.guideKey, [fila]);
    const remedio = esRemedio(item);
    if (remedio !== null) {
      const voto = votos.get(item.guideKey) ?? { si: 0, no: 0 };
      voto[remedio ? "si" : "no"]++;
      votos.set(item.guideKey, voto);
    }
    const [primera] = palabras;
    if (!primera) continue;
    const grupo = marcas.get(primera) ?? new Map<string, Fila[]>();
    marcas.set(primera, grupo);
    const marca = palabras.join(" ");
    const filas = grupo.get(marca);
    if (filas) filas.push(fila);
    else grupo.set(marca, [fila]);
  }
  return {
    marcas,
    sinDroga,
    porClave,
    claves: indexarClaves(porClave.keys()),
    remedios: new Set(
      // Un champú de venta libre no saca al ketoconazol de los remedios.
      [...votos]
        .filter(([, v]) => v.si && v.no * 10 <= v.si)
        .map(([clave]) => clave),
    ),
    laboratorios,
  };
}

/**
 * «MAGNUS 50 COMP.REC.X 20»: el número pegado a la forma es la dosis y el de la
 * «x», la cantidad. Al revés daría otra droga de la misma marca (SISTEMA-222).
 */
function analizar(texto: string): NombreAnalizado {
  const nombre = analizarNombre(texto);
  const { cantidad } = nombre;
  if (cantidad === null) return nombre;
  const trasLaX = (numero: string) =>
    new RegExp(`(?<![a-z])x\\s*${numero}(?![\\d.,])`, "i").test(texto);
  const cruzada = nombre.medidas.findIndex(
    ({ unidad, crudo }) => !unidad && /^\d+$/.test(crudo) && trasLaX(crudo),
  );
  if (cruzada < 0 || trasLaX(String(cantidad))) return nombre;
  const dosis = String(cantidad);
  return {
    ...nombre,
    cantidad: Number(nombre.medidas[cruzada]!.crudo),
    medidas: nombre.medidas.map((medida, i) =>
      i === cruzada ? { ...medida, valor: dosis, crudo: dosis } : medida,
    ),
  };
}

const analizada = (fila: Fila) =>
  (fila.analizada ??= analizar(
    `${fila.item.name} ${fila.item.presentation} ${fila.item.doseText}`,
  ));

const FORMAS_DE_REMEDIO = new Set([
  "comprimido",
  "capsula",
  "jarabe",
  "gotas",
  "suspension",
  "ampolla",
  "inyectable",
  "supositorio",
  "ovulo",
  "colirio",
  "inhalador",
  "vial",
]);

const INHALADOS = new Set(["aerosol", "inhalador", "spray"]);

/** ¿El nombre dice una presentación como ésta? Misma forma, dosis o tamaño. */
function coincide(fila: Fila, nombre: NombreAnalizado): boolean {
  const base = analizada(fila);
  if (
    nombre.forma &&
    base.forma &&
    nombre.forma !== base.forma &&
    !(INHALADOS.has(nombre.forma) && INHALADOS.has(base.forma))
  )
    return false;
  if (nombre.medidas.length)
    return nombre.medidas.every((medida) =>
      base.medidas.some((otra) =>
        medida.unidad && otra.unidad
          ? medida.unidad === otra.unidad && medida.valor === otra.valor
          : medida.crudo === otra.crudo,
      ),
    );
  return nombre.cantidad !== null
    ? nombre.cantidad === base.cantidad
    : nombre.forma !== null && nombre.forma === base.forma;
}

// Palabras de la presentación que no son otro producto.
const DE_LA_PRESENTACION = new Set(
  "x u c p mg ml g gr ui ds un de bl blist bls re exhib capsu com comp compr comprim comprimidos caps cap rec recub mast masticables sublingual subl ran ranurados jbe jar susp sol iny amp ampollas fco frasco env caja blister blisters gts gotas gel crema cr ung aer aerosol spray inh dosis dos lib prol liberacion prolongada gastro oral oft oftalmico oftalmica otico otica vag vaginal top topico topica ped pediatrico pediatrica infantil adultos forte unid unidades por con sin para rapida accion mcg blandas blanda polvo pvo dispersables bajo receta venta libre".split(
    " ",
  ),
);

const esForma = (palabra: string) =>
  analizarNombre(`marca ${palabra}`).forma !== null;

/**
 * Qué remedio de la base es, o null. Todas las presentaciones que coinciden
 * tienen que ser de la misma droga y remedios; y en el nombre no puede sobrar
 * ninguna palabra que no sea el laboratorio, la forma o la misma droga.
 */
export function buscarEnLaBase(
  nombre: string,
  base: IndiceDeLaBase,
): EncontradoEnLaBase | null {
  const sal = conLaSal(nombre);
  return (
    buscarEscrito(nombre, base) ??
    (sal === nombre ? null : buscarEscrito(sal, base))
  );
}

function buscarEscrito(
  nombre: string,
  base: IndiceDeLaBase,
): EncontradoEnLaBase | null {
  // «LIDOCAINA 2 % c/epi» lleva además epinefrina.
  if (/(?<![a-z])c\/\s*epi/i.test(nombre)) return null;
  const analizado = analizar(nombre);
  // Sólo un nombre, sin dosis, cantidad ni forma, no alcanza.
  if (
    !analizado.medidas.length &&
    analizado.cantidad === null &&
    !analizado.forma
  )
    return null;
  // «… -SAVANT», «… -SAVA»: el laboratorio del final, aunque venga cortado.
  const final = new Set(
    (analizado.sufijo ?? []).filter((palabra) =>
      pareceLaboratorio(palabra, base.laboratorios),
    ),
  );
  const palabras = palabrasDeLaMarca(nombre).filter(
    (palabra) => !final.has(palabra),
  );
  const encontrado = buscar(palabras, analizado, base);
  if (encontrado) return encontrado;
  // «VENT 3 DICLOFENAC 100» o «CREMA CLOTRIMAZOL»: el laboratorio o la forma
  // adelante.
  let desde = 0;
  while (
    desde < palabras.length - 1 &&
    (base.laboratorios.has(palabras[desde]!) || esForma(palabras[desde]!))
  )
    desde++;
  return desde ? buscar(palabras.slice(desde), analizado, base) : null;
}

function pareceLaboratorio(
  palabra: string,
  laboratorios: ReadonlySet<string>,
): boolean {
  // «SAVAT» por «SAVANT»: cortado con una letra mal.
  const comienzo =
    palabra.length >= 5 ? palabra.slice(0, 4) : palabra.slice(0, 5);
  return (
    comienzo.length >= 3 &&
    [...laboratorios].some((otro) => otro.startsWith(comienzo))
  );
}

function buscar(
  palabras: string[],
  nombre: NombreAnalizado,
  base: IndiceDeLaBase,
): EncontradoEnLaBase | null {
  const [primera] = palabras;
  if (!primera) return null;
  const largo = Math.min(palabras.length, 6);
  const marcas = base.marcas.get(primera);
  if (marcas)
    for (let n = largo; n > 0; n--) {
      const marca = palabras.slice(0, n).join(" ");
      const filas = marcas.get(marca);
      if (!filas) continue;
      // Una marca de tres letras («MTF») sólo con la dosis y el envase justos.
      const hallado = resolver(
        filas,
        palabras.slice(n),
        nombre,
        base,
        marca.length >= 4 ? "marca" : "justa",
      );
      if (hallado) return hallado;
      // La marca entera existe y no cierra: una más corta sería otro producto.
      break;
    }
  // «IBUPIRAC 600», que en la base es «IBUPIRAC 600 CAPSULA BLANDA». Si también
  // está la marca sola, toda la familia tiene que ser la misma droga.
  if (marcas && primera.length >= 5) {
    const familia = [...marcas.values()].flat();
    const hallado =
      !marcas.has(primera) ||
      familia.every((fila) => mismaDroga(fila.droga, familia[0]!.droga))
        ? resolver(familia, palabras.slice(1), nombre, base, "justa")
        : null;
    if (hallado) return hallado;
  }
  for (let n = largo; n > 0; n--) {
    const claves = clavesDe(palabras.slice(0, n), base);
    if (!claves.length) continue;
    const filas = claves.flatMap((clave) => base.porClave.get(clave) ?? []);
    const hallado = resolver(filas, palabras.slice(n), nombre, base, "droga");
    if (hallado) return hallado;
    break;
  }
  // «AMOXI 500», «DICLO 100 MG»: muy cortada, sólo si la dosis lo confirma.
  if (primera.length >= 4 && !NO_ALCANZA_EL_NOMBRE.test(primera)) {
    const filas = queEmpiezan(primera, base).flatMap(
      ({ clave }) => base.porClave.get(clave) ?? [],
    );
    const hallado = resolver(filas, palabras.slice(1), nombre, base, "cortada");
    if (hallado) return hallado;
  }
  // «LOSARTAN 50 MG + HIDROCLOROTIAZIDA 12,5»: las dos drogas separadas.
  const claves = combinacionDe(palabras, base);
  if (claves.length)
    return resolver(
      claves.flatMap((clave) => base.porClave.get(clave) ?? []),
      palabras,
      nombre,
      base,
      "droga",
    );
  if (marcas && primera.length >= 5) {
    const hallado = deLaFamilia(
      [
        ...[...marcas.values()].flat(),
        ...[...base.sinDroga]
          .filter(([marca]) => marca.split(" ")[0] === primera)
          .flatMap(([, filas]) => filas),
      ],
      palabras.slice(1),
      nombre,
      base,
    );
    if (hallado) return hallado;
  }
  for (let n = largo; n > 0; n--) {
    const filas = base.sinDroga.get(palabras.slice(0, n).join(" "));
    if (!filas) continue;
    return filas.some((fila) => coincide(fila, nombre)) &&
      !sobranPalabras(filas, palabras.slice(n), base)
      ? sinSaberLaDroga(nombre)
      : null;
  }
  return null;
}

const sinSaberLaDroga = (nombre: NombreAnalizado): EncontradoEnLaBase => ({
  guideKey: "",
  activeIngredient: "",
  concentration: "",
  pharmaceuticalForm: formaFarmaceutica(nombre.forma ?? ""),
});

/**
 * «ACTRON MUJER 400», «TAFIROL PLUS X 24»: si todo lo que lleva esa marca es
 * remedio, esto también. La droga, sólo si lo que coincide es de una sola.
 */
const VARIANTES = new Set(
  "plus max flex duo compuesto compuesta compositum retard noche dia mujer junior kids".split(
    " ",
  ),
);

function deLaFamilia(
  familia: Fila[],
  sobran: string[],
  nombre: NombreAnalizado,
  base: IndiceDeLaBase,
): EncontradoEnLaBase | null {
  if (
    !familia.every(
      ({ item }) => esRemedio(item) ?? base.remedios.has(item.guideKey),
    ) ||
    sobranPalabras(
      familia,
      sobran.filter((palabra) => !VARIANTES.has(palabra)),
      base,
    )
  )
    return null;
  const dichas = sobran.filter(
    (palabra) =>
      palabra.length >= 3 &&
      !DE_LA_PRESENTACION.has(palabra) &&
      !esForma(palabra) &&
      !base.laboratorios.has(palabra),
  );
  const nombradas = familia.filter(({ item }) =>
    dichas.every((dicha) =>
      letras(item.name).some((palabra) => palabra.startsWith(dicha)),
    ),
  );
  const conLaDosis = nombradas.filter((fila) => coincide(fila, nombre));
  const elegidas = conLaDosis.length ? conLaDosis : nombradas;
  const [una] = elegidas;
  // «FACTOR IX» no es «FACTOR VIII»: con una letra de más, la droga no es segura.
  return una?.item.guideKey &&
    !sobranPalabras(familia, sobran, base, 1) &&
    elegidas.every((fila) => mismaDroga(fila.droga, una.droga))
    ? {
        ...sinSaberLaDroga(nombre),
        guideKey: una.item.guideKey,
        activeIngredient: nombreDeLaDroga(una, elegidas, base),
        concentration: conLaDosis.length ? dosisDe(una, nombre) : "",
      }
    : sinSaberLaDroga(nombre);
}

/** Las claves de la combinación más completa que nombran esas palabras. */
function combinacionDe(palabras: string[], base: IndiceDeLaBase): string[] {
  const raices = drogaDe(palabras.join(" ")).componentes.flatMap((c) =>
    c.palabras.map((p) => p.raiz),
  );
  const dice = (raiz: string, abreviada: boolean) =>
    raices.some((r) => r === raiz || (abreviada && r.startsWith(raiz)));
  const halladas = base.claves.filter(
    ({ droga }) =>
      droga.componentes.length > 1 &&
      droga.componentes.every((c) =>
        c.palabras.every((p) => dice(p.raiz, p.abreviada)),
      ),
  );
  const mayor = Math.max(0, ...halladas.map((c) => c.droga.componentes.length));
  return halladas
    .filter((c) => c.droga.componentes.length === mayor)
    .map((c) => c.clave);
}

/** Las drogas solas que empiezan así. */
const queEmpiezan = (comienzo: string, base: IndiceDeLaBase) =>
  base.claves.filter(
    ({ droga }) =>
      droga.componentes.length === 1 &&
      droga.componentes[0]!.palabras.length === 1 &&
      droga.componentes[0]!.palabras[0]!.raiz.startsWith(comienzo),
  );

/** Las claves de la droga que dicen esas palabras, entera o cortada. */
function clavesDe(palabras: string[], base: IndiceDeLaBase): string[] {
  const escrita = palabras.join(" ");
  if (escrita.length < 5 || NO_ALCANZA_EL_NOMBRE.test(claveGuia(escrita)))
    return [];
  const droga = drogaDe(escrita);
  if (!droga.componentes.length) return [];
  const enteras = base.claves.filter((c) => mismaDroga(droga, c.droga));
  if (enteras.length) return enteras.map((c) => c.clave);
  const [palabra] = palabras;
  if (palabras.length > 1 || palabra!.length < 6) return [];
  // Cortada («LEVOTIROX»): sólo si empieza así una única droga.
  const cortadas = queEmpiezan(palabra!, base);
  return cortadas.every((c) => mismaDroga(c.droga, cortadas[0]!.droga))
    ? cortadas.map((c) => c.clave)
    : [];
}

function resolver(
  filas: Fila[],
  sobran: string[],
  nombre: NombreAnalizado,
  base: IndiceDeLaBase,
  /** «justa» y «cortada»: sólo si la dosis es la de una presentación. */
  por: "marca" | "droga" | "justa" | "cortada",
): EncontradoEnLaBase | null {
  const conLaDosis = filas.filter((fila) => coincide(fila, nombre));
  // «IBUPIRAC 400» no dice «FLEX»: primero las que no agregan nada.
  const sinAgregados =
    por === "justa"
      ? conLaDosis.filter((fila) => !agregaAlgo(fila, sobran))
      : conLaDosis;
  const exactas = sinAgregados.length ? sinAgregados : conLaDosis;
  // Una dosis o un envase que la base no trae: alcanza con que toda la marca o
  // la droga sea el mismo remedio.
  const seguro =
    por === "droga" ||
    por === "marca" ||
    (nombre.forma !== null
      ? FORMAS_DE_REMEDIO.has(nombre.forma)
      : nombre.medidas.every((m) => m.unidad !== "ml" && m.unidad !== "mm"));
  const estricto = por === "justa" || por === "cortada";
  if (estricto && !nombre.medidas.length) return null;
  const elegidas = exactas.length ? exactas : seguro && !estricto ? filas : [];
  const [una] = elegidas;
  if (!una) return null;
  if (
    elegidas.some(
      (fila) =>
        !mismaDroga(fila.droga, una.droga) ||
        // Escrita la droga, lo decide el conjunto de sus presentaciones.
        !(
          (por === "droga" || por === "cortada"
            ? null
            : esRemedio(fila.item)) ?? base.remedios.has(fila.item.guideKey)
        ),
    )
  )
    return null;
  // Escrita sólo la droga, tiene que ser siempre un remedio: la glutamina o la
  // urea a veces son suplemento o crema.
  if (
    (por === "droga" || por === "cortada") &&
    !base.remedios.has(una.item.guideKey)
  )
    return null;
  if (sobranPalabras(elegidas, sobran, base, por === "justa" ? 1 : 3))
    return null;
  return {
    guideKey: una.item.guideKey,
    activeIngredient: nombreDeLaDroga(una, elegidas, base),
    concentration: exactas.length ? dosisDe(exactas[0]!, nombre) : "",
    pharmaceuticalForm: formaFarmaceutica(nombre.forma ?? ""),
  };
}

/** ¿La marca de la base dice algo más que el nombre no dice? */
const agregaAlgo = ({ item }: Fila, dichas: string[]) =>
  letras(item.name)
    .slice(1)
    .some(
      (palabra) =>
        palabra.length >= 3 &&
        !DE_LA_PRESENTACION.has(palabra) &&
        !esForma(palabra) &&
        !dichas.some((dicha) => palabra.startsWith(dicha.slice(0, 6))),
    );

/** ¿Quedó algo que no es el laboratorio, la presentación ni la misma droga? */
function sobranPalabras(
  filas: Fila[],
  sobran: string[],
  base: IndiceDeLaBase,
  /** «FACTOR IX» no es «FACTOR VIII»: ahí cuentan hasta las de una letra. */
  desde = 3,
): boolean {
  const propias = new Set(
    letras(
      filas
        .map(
          ({ item }) =>
            `${item.name} ${item.presentation} ${item.guideKey} ${item.activeIngredient}`,
        )
        .join(" "),
    ),
  );
  const largas = [...propias].filter((palabra) => palabra.length >= 5);
  return sobran.some(
    (palabra) =>
      palabra.length >= desde &&
      !DE_LA_PRESENTACION.has(palabra) &&
      !esForma(palabra) &&
      !base.laboratorios.has(palabra) &&
      !propias.has(palabra) &&
      !largas.some((otra) => otra.startsWith(palabra.slice(0, 6))),
  );
}

const salDe = (droga: Droga) => droga.componentes.map((c) => c.sal).join("+");

/**
 * «valproico,ac.» → «Ácido valproico»; siempre la misma droga de la base. Si
 * puede ser sódico o potásico, sin la sal.
 */
function nombreDeLaDroga(
  una: Fila,
  elegidas: Fila[],
  base: IndiceDeLaBase,
): string {
  // «soluc.parent/fisiol/glucos/otras» agrupa varias: no es una droga.
  if (una.item.guideKey.includes("/")) return "";
  const variasSales = elegidas.some((f) => salDe(f.droga) !== salDe(una.droga));
  const sinSal = variasSales
    ? base.claves.find(
        (c) => mismaDroga(c.droga, una.droga) && !/[^+]/.test(salDe(c.droga)),
      )
    : undefined;
  const { item, droga } =
    (sinSal && base.porClave.get(sinSal.clave)?.[0]) || una;
  const directo = (texto: string) =>
    texto
      .split("+")
      .map((parte) => {
        const [nombre = "", resto = ""] = parte.split(",").map((t) => t.trim());
        if (/^(ac\.?|[aá]cido)$/i.test(resto)) return `ácido ${nombre}`;
        return resto ? `${nombre} ${resto}` : nombre;
      })
      .join(" + ");
  const candidatos = [directo(item.activeIngredient), directo(item.guideKey)];
  const elegido =
    candidatos.find((texto) => texto && mismaDroga(drogaDe(texto), droga)) ??
    item.guideKey;
  return elegido.charAt(0).toUpperCase() + elegido.slice(1);
}

const TOPICAS = new Set(["crema", "gel", "unguento", "pomada", "locion"]);

/** «10 mg» o «50/12.5 mg», con la unidad de la base; vacío si no está claro. */
function dosisDe(fila: Fila, nombre: NombreAnalizado): string {
  const dosis = nombre.medidas.flatMap((medida) => {
    const enLaBase = analizada(fila).medidas.find((otra) =>
      medida.unidad && otra.unidad
        ? medida.unidad === otra.unidad && medida.valor === otra.valor
        : medida.crudo === otra.crudo,
    );
    const { valor, unidad } = enLaBase?.unidad ? enLaBase : medida;
    // Los gramos de una crema son el tamaño del pomo.
    return unidad === "%" ||
      (["mg", "ui", "mg/ml"].includes(unidad) &&
        !TOPICAS.has(nombre.forma ?? ""))
      ? [{ valor, unidad }]
      : [];
  });
  const [una] = dosis;
  if (
    !una ||
    dosis.length !== fila.droga.componentes.length ||
    dosis.some((otra) => otra.unidad !== una.unidad)
  )
    return "";
  const valores = dosis.map((otra) => otra.valor).join("/");
  return una.unidad === "%" ? `${valores}%` : `${valores} ${una.unidad}`;
}
