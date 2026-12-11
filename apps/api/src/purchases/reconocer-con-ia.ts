import { z } from "zod";
import {
  analizarNombre,
  palabrasParaBuscar,
  type Medida,
  type NombreAnalizado,
} from "./reconocer-nombres";
import type { ProductoParaReconocer } from "./reconocer-productos";

/**
 * Reconocer con IA lo que las reglas no reconocieron (SISTEMA-137): el mismo
 * medicamento escrito de otra manera ("ACTRON RAP.ACC.600MG CAP.BL.X20",
 * "AMOXICILER 500 X 21" mal escrito, "AMOXI CLAVUL 875/125").
 *
 * Pedido del usuario: "tiene que ser super preciso". Por eso:
 * 1. A la IA sólo le llegan candidatos que el código ya revisó: comparten una
 *    palabra de la marca o la droga (entera, abreviada o con un error de
 *    tipeo) y tienen exactamente los mismos números (concentraciones,
 *    volumen y cantidad del envase), la misma forma y ninguno de otro
 *    laboratorio que el que dice la factura.
 * 2. La IA elige uno o ninguno; ante la duda, ninguno.
 * 3. Lo que elige se propone ("sugerido"), nunca se vincula solo: el usuario
 *    lo acepta y entonces se aprende para la próxima factura del proveedor.
 */

/** Los candidatos que se le muestran a la IA por renglón. */
export const CANDIDATOS_POR_RENGLON = 6;
/** Renglones por pedido a la IA (cada uno con sus candidatos). */
export const RENGLONES_POR_PEDIDO = 20;
/** Lo más que se le manda a la IA de una factura. */
export const RENGLONES_MAXIMOS = 120;

/** Distancia de edición (Levenshtein), cortando cuando pasa de `tope`. */
export function distancia(a: string, b: string, tope: number) {
  if (Math.abs(a.length - b.length) > tope) return tope + 1;
  let anterior = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const actual = [i];
    let minimo = i;
    for (let j = 1; j <= b.length; j++) {
      const valor = Math.min(
        anterior[j]! + 1,
        actual[j - 1]! + 1,
        anterior[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      actual.push(valor);
      minimo = Math.min(minimo, valor);
    }
    if (minimo > tope) return tope + 1;
    anterior = actual;
  }
  return anterior[b.length]!;
}

/**
 * ¿Pueden ser la misma palabra? Igual; una abreviada de la otra desde 4
 * letras ("amox" de "amoxicilina", "amoxiduo" empieza con "amoxi"); o con un
 * error de tipeo desde 5 letras (una letra, o dos desde 8: "amoxiciler").
 */
export function palabrasParecidas(a: string, b: string) {
  if (a === b) return true;
  const [corta, larga] = a.length <= b.length ? [a, b] : [b, a];
  if (corta.length >= 4 && larga.startsWith(corta)) return true;
  if (corta.length < 5) return false;
  const tope = corta.length >= 8 ? 2 : 1;
  return distancia(a, b, tope) <= tope;
}

/** "7:1" (proporción de la amoxicilina con clavulánico) no es una medida. */
const sinProporciones = (nombre: string) =>
  nombre.replace(/\b\d+\s*:\s*\d+\b/g, " ");

/** El nombre preparado para comparar con IA. */
export const analizarParaIa = (nombre: string) =>
  analizarNombre(sinProporciones(nombre));

type Numero = { valor: string; unidad: string; crudo: string };

/** Los números de un nombre: concentraciones, volumen y cantidad del envase. */
function numeros(n: NombreAnalizado): Numero[] {
  return [
    ...n.medidas,
    ...(n.cantidad !== null
      ? [{ valor: String(n.cantidad), unidad: "", crudo: String(n.cantidad) }]
      : []),
  ];
}

/** "250 mg/5 ml" es la dosis de 250 mg de una suspensión (cada 5 ml). */
function porCincoMl(a: Medida | Numero, b: Medida | Numero) {
  return (
    a.unidad === "mg/ml" &&
    (b.unidad === "mg" || b.unidad === "") &&
    Math.abs(Number(a.valor) * 5 - Number(b.unidad ? b.valor : b.crudo)) < 1e-6
  );
}

function mismoNumero(a: Numero, b: Numero) {
  if (a.unidad && b.unidad && a.unidad === b.unidad) return a.valor === b.valor;
  if (porCincoMl(a, b) || porCincoMl(b, a)) return true;
  if (a.unidad && b.unidad) return false;
  // Sin unidad en un lado ("ACTRON 600", "x 90" o "x 90 ml"): el mismo número.
  return a.crudo === b.crudo;
}

/**
 * ¿La factura y el producto no se contradicen? Los mismos números de los dos
 * lados, uno por uno (concentraciones, volumen y cantidad juntos: en "ACTRON
 * 600 CAPS X 20" el 600 parece la cantidad), y la misma forma si los dos la
 * dicen. Sin números en la factura no hay cómo saber la presentación: no.
 */
export function sinContradicciones(
  factura: NombreAnalizado,
  producto: NombreAnalizado,
) {
  if (factura.forma && producto.forma && factura.forma !== producto.forma)
    return false;
  const deLaFactura = numeros(factura);
  const libres = numeros(producto);
  if (!deLaFactura.length || deLaFactura.length !== libres.length) return false;
  for (const n of deLaFactura) {
    const i = libres.findIndex((otro) => mismoNumero(n, otro));
    if (i < 0) return false;
    libres.splice(i, 1);
  }
  return true;
}

/**
 * Palabras que marcan otra variante del producto ("AMOXIDAL DUO" no es
 * "AMOXIDAL PED"): si un lado la dice y el otro no, no es el mismo. Las
 * abreviaturas apuntan a la misma variante.
 */
const VARIANTES: Record<string, string> = {
  duo: "duo",
  plus: "plus",
  forte: "forte",
  fort: "forte",
  mujer: "mujer",
  max: "max",
  maximo: "max",
  extra: "extra",
  ultra: "ultra",
  flex: "flex",
  retard: "retard",
  ret: "retard",
  lp: "lp",
  ap: "ap",
  xr: "xr",
  sr: "sr",
  nf: "nf",
  ls: "ls",
  d: "d",
  junior: "junior",
  jr: "junior",
  kids: "kids",
  infantil: "infantil",
  inf: "infantil",
  pediatrico: "pediatrico",
  pediatrica: "pediatrico",
  pediat: "pediatrico",
  ped: "pediatrico",
  adulto: "adulto",
  adultos: "adulto",
  noche: "noche",
  dia: "dia",
  compuesto: "compuesto",
  compuesta: "compuesto",
  total: "total",
  light: "light",
  migra: "migra",
  sinus: "sinus",
  gripe: "gripe",
};

/** Las que se escriben pegadas a la marca ("AMOXIDUO", "ACTRONPLUS"). */
const PEGADAS = [
  "duo",
  "plus",
  "forte",
  "mujer",
  "flex",
  "retard",
  "ultra",
  "extra",
  "kids",
  "junior",
  "noche",
  "total",
];

const variantes = (n: NombreAnalizado) =>
  new Set(
    n.palabras.flatMap((w) =>
      VARIANTES[w]
        ? [VARIANTES[w]]
        : PEGADAS.filter((v) => w.length >= v.length + 3 && w.endsWith(v)),
    ),
  );

/** Las mismas variantes de los dos lados. */
export function mismasVariantes(
  factura: NombreAnalizado,
  producto: NombreAnalizado,
) {
  const a = variantes(factura);
  const b = variantes(producto);
  return a.size === b.size && [...a].every((v) => b.has(v));
}

export type NombreDeProducto = {
  id: string;
  /** El texto para la IA: nombre, laboratorio y droga. */
  texto: string;
  nombres: NombreAnalizado[];
  laboratorio: string[];
  /**
   * El nombre lleva el laboratorio ("ATENOLOL GADOR"): es un genérico y el
   * laboratorio es lo que lo distingue.
   */
  generico: boolean;
};

/** Sin repetir y sin "nombre + presentación" cuando el nombre ya la trae. */
function nombresParaMostrar(nombres: readonly string[]) {
  const limpios = [...new Set(nombres.map((n) => n.trim()).filter(Boolean))];
  return limpios.filter(
    (n) =>
      !limpios.some(
        (otro) =>
          otro !== n &&
          n.startsWith(`${otro} `) &&
          otro.includes(n.slice(otro.length + 1).trim()),
      ),
  );
}

/** Los productos del catálogo preparados para buscar candidatos. */
export function prepararProductos(
  productos: readonly ProductoParaReconocer[],
): NombreDeProducto[] {
  return productos.map((p) => {
    const nombres = p.nombres.filter((n) => n.trim()).map(analizarParaIa);
    const laboratorio = p.laboratorio
      ? analizarNombre(p.laboratorio).palabras.filter((w) => w.length >= 3)
      : [];
    return {
      id: p.id,
      texto: [
        nombresParaMostrar(p.nombres).join(" / "),
        p.laboratorio ? `laboratorio: ${p.laboratorio}` : "",
        p.droga ? `droga: ${p.droga}` : "",
      ]
        .filter(Boolean)
        .join("; "),
      nombres,
      laboratorio,
      generico: nombres.some((n) =>
        n.palabras.some((w) => laboratorio.includes(w)),
      ),
    };
  });
}

/** ¿La factura nombra el laboratorio, aunque sea abreviado ("GA" por Gador)? */
function nombraElLaboratorio(
  factura: NombreAnalizado,
  laboratorio: readonly string[],
) {
  return factura.palabras.some((w) =>
    laboratorio.some(
      (l) => (w.length >= 2 && l.startsWith(w)) || palabrasParecidas(w, l),
    ),
  );
}

/**
 * Los candidatos de un renglón, el más parecido primero: sin contradicciones
 * y con al menos una palabra de peso en común que no sea de un laboratorio.
 * Si la factura dice un laboratorio, el producto no puede ser de otro.
 */
export function candidatosDe(
  nombreFactura: string,
  productos: readonly NombreDeProducto[],
  laboratorios: ReadonlySet<string>,
) {
  const factura = analizarParaIa(nombreFactura);
  const fuertes = palabrasParaBuscar(factura).filter(
    (w) => !laboratorios.has(w),
  );
  if (!fuertes.length) return [];
  // Palabras de laboratorio de la factura que no son también de la marca.
  const labsDeLaFactura = factura.palabras.filter(
    (w) => w.length >= 4 && laboratorios.has(w),
  );
  const elegidos: { producto: NombreDeProducto; puntos: number }[] = [];
  for (const producto of productos) {
    let mejor = -Infinity;
    for (const nombre of producto.nombres) {
      if (!sinContradicciones(factura, nombre)) continue;
      if (!mismasVariantes(factura, nombre)) continue;
      const propias = palabrasParaBuscar(nombre);
      const comunes = propias.filter((p) =>
        fuertes.some((w) => palabrasParecidas(w, p)),
      ).length;
      if (!comunes) continue;
      mejor = Math.max(mejor, comunes * 10 - (propias.length - comunes));
    }
    if (mejor === -Infinity) continue;
    const otroLaboratorio =
      producto.laboratorio.length > 0 &&
      labsDeLaFactura.some(
        (w) =>
          !producto.laboratorio.some((l) => palabrasParecidas(w, l)) &&
          !producto.nombres.some((n) =>
            n.palabras.some((p) => palabrasParecidas(w, p)),
          ),
      );
    if (otroLaboratorio) continue;
    // Un genérico sin su laboratorio en la factura puede ser de cualquiera.
    if (
      producto.generico &&
      !nombraElLaboratorio(factura, producto.laboratorio)
    )
      continue;
    elegidos.push({ producto, puntos: mejor });
  }
  return elegidos
    .sort((a, b) => b.puntos - a.puntos)
    .slice(0, CANDIDATOS_POR_RENGLON)
    .map((e) => e.producto);
}

export const INSTRUCCIONES_RECONOCER = `Trabajás en el depósito de una farmacia argentina. Cada renglón es un producto como lo escribió un proveedor en su factura, seguido de los productos del catálogo que podrían ser el mismo (P1, P2...; cada número es de un solo renglón). Para cada renglón decí cuál de SUS candidatos es EXACTAMENTE el mismo producto, o null.

El sistema ya revisó que cada candidato tenga los mismos números (concentración, volumen y cantidad del envase), la misma forma y las mismas variantes que el renglón. Vos fijate:
- Que sea la misma marca (o la misma droga si es un genérico). Las facturas abrevian ("RAP ACC" = rápida acción, "PED" = pediátrico, "AMOXI" = amoxicilina, "CLAVUL" = clavulánico, "CAPS BL" = cápsulas blandas), juntan o separan palabras ("AMOXIDUO" = "AMOXI DUO") y tienen errores de tipeo ("AMOXICILER" = "AMOXICLER"): eso no lo hace otro producto.
- El renglón puede omitir palabras que describen al producto ("RAPIDA ACCION", "GELATINA BLANDA", "RECUBIERTOS") o el laboratorio: si todo lo que dice coincide con un solo candidato, es ése.
- No es el mismo si el renglón dice algo que el candidato no tiene: otra marca, otra droga, otro laboratorio, un sabor o una variante distinta.
- Si dos candidatos podrían ser, o dudás, null. Equivocarse cuesta mucho más que no elegir.

Contestá sólo JSON, con todos los renglones: {"renglones":[{"renglon":1,"producto":"P2"},{"renglon":2,"producto":null}]}`;

export type RenglonConCandidatos = {
  rowNumber: number;
  name: string;
  candidatos: NombreDeProducto[];
};

/** Cada candidato con su número (P1, P2... sin repetir en todo el pedido). */
function numerados(renglones: readonly RenglonConCandidatos[]) {
  return renglones.flatMap((r, fila) =>
    r.candidatos.map((c) => ({ fila, id: c.id, texto: c.texto })),
  );
}

/** El mensaje para la IA con los renglones y sus candidatos. */
export function mensajeParaIa(renglones: readonly RenglonConCandidatos[]) {
  const todos = numerados(renglones);
  return renglones
    .map((r, fila) =>
      [
        `Renglón ${fila + 1}: ${r.name}`,
        ...todos.flatMap((c, i) =>
          c.fila === fila ? [`  P${i + 1}: ${c.texto}`] : [],
        ),
      ].join("\n"),
    )
    .join("\n\n");
}

const Respuesta = z.object({
  renglones: z.array(
    z.object({
      renglon: z.coerce.number().int(),
      producto: z.string().nullish(),
    }),
  ),
});

/** Renglón de la factura → producto elegido, o null si no eligió ninguno. */
export type Eleccion = Map<number, string | null>;

/**
 * Lo que eligió un modelo, o null si la respuesta no sirve: no se entiende,
 * habla de un renglón que no existe, contesta dos cosas para el mismo
 * renglón o nombra un candidato que no es de ese renglón. Un modelo que
 * inventa no es de fiar en nada: se descarta la respuesta entera.
 */
export function leerEleccion(
  crudo: unknown,
  renglones: readonly RenglonConCandidatos[],
): Eleccion | null {
  const leido = Respuesta.safeParse(crudo);
  if (!leido.success) return null;
  const todos = numerados(renglones);
  const elegidos: Eleccion = new Map();
  for (const { renglon, producto } of leido.data.renglones) {
    const r = renglones[renglon - 1];
    if (!r) return null;
    let id: string | null = null;
    const texto = producto?.trim() ?? "";
    if (texto && !/^null$/i.test(texto)) {
      const numero = /^P?(\d+)$/i.exec(texto);
      const candidato = numero ? todos[Number(numero[1]) - 1] : undefined;
      if (!candidato || candidato.fila !== renglon - 1) return null;
      id = candidato.id;
    }
    const antes = elegidos.get(r.rowNumber);
    if (antes !== undefined && antes !== id) return null;
    elegidos.set(r.rowNumber, id);
  }
  return elegidos;
}

/**
 * La votación: un renglón va si al menos `necesarios` modelos eligieron el
 * mismo producto y ninguno eligió otro. Que uno no se anime (null) no lo
 * frena; que uno elija otro producto, sí.
 */
export function votar(respuestas: readonly Eleccion[], necesarios = 2) {
  const votos = new Map<number, Map<string, number>>();
  for (const respuesta of respuestas)
    for (const [renglon, id] of respuesta) {
      if (id === null) continue;
      const delRenglon = votos.get(renglon) ?? new Map<string, number>();
      delRenglon.set(id, (delRenglon.get(id) ?? 0) + 1);
      votos.set(renglon, delRenglon);
    }
  const elegidos = new Map<number, string>();
  for (const [renglon, delRenglon] of votos) {
    if (delRenglon.size !== 1) continue;
    const [[id, cuantos]] = [...delRenglon] as [[string, number]];
    if (cuantos >= necesarios) elegidos.set(renglon, id);
  }
  return elegidos;
}

/**
 * Los servicios que no se usan para reconocer productos (pedido del usuario,
 * 10/12/2026): Z.ai (glm) inventa candidatos o contesta todo null. Quedan
 * Groq (gpt-oss-120b y gpt-oss-20b) y Gemini, en el orden de la cadena.
 */
const SIN_COMPRAS = [/(^|\.)z\.ai$/i];

/** Los modelos de la cadena que sirven para reconocer productos. */
export function modelosParaCompras<
  M extends { servicio: { url: string }; modelo: string },
>(modelos: readonly M[]) {
  return modelos.filter(({ servicio }) => {
    let host = "";
    try {
      host = new URL(servicio.url).hostname;
    } catch {
      return false;
    }
    return !SIN_COMPRAS.some((r) => r.test(host));
  });
}

/** Modelos a los que se les pregunta a la vez. */
export const MODELOS_A_LA_VEZ = 3;

/**
 * Doble control: se les pregunta a la vez a tres modelos distintos y vale lo
 * que dos eligieron igual sin que otro eligiera distinto (ver {@link votar}).
 * Si uno no sirve (falla, tarda, está topeado, inventa o no elige nada), se
 * le pregunta al próximo. Con un solo modelo configurado vale lo suyo.
 */
export async function elegirConDosModelos<M extends { modelo: string }>(
  modelos: readonly M[],
  pedir: (modelo: M) => Promise<Eleccion | null>,
): Promise<Map<number, string>> {
  const vistos = new Set<string>();
  const distintos = modelos.filter((m) => {
    if (vistos.has(m.modelo)) return false;
    vistos.add(m.modelo);
    return true;
  });
  const necesarios = Math.min(2, distintos.length);
  if (!necesarios) return new Map();
  const respuestas: Eleccion[] = [];
  let proximo = 0;
  const preguntar = async (): Promise<void> => {
    while (proximo < distintos.length) {
      const eleccion = await pedir(distintos[proximo++]!).catch(() => null);
      // Una respuesta sin ningún producto no cuenta: algunos modelos
      // contestan todo null en vez de pensar.
      if (eleccion && [...eleccion.values()].some((id) => id !== null)) {
        respuestas.push(eleccion);
        return;
      }
      // Ya hay votos de sobra para decidir: no hace falta otro.
      if (respuestas.length >= necesarios) return;
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(MODELOS_A_LA_VEZ, distintos.length) }, () =>
      preguntar(),
    ),
  );
  return votar(respuestas, necesarios);
}
