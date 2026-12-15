import { z } from "zod";

/**
 * Cómo viene armada una caja según el renglón de la factura (SISTEMA-158):
 * cuántos blísteres trae y cuántas unidades tiene cada uno. Equivocarse es
 * grave: 10 blísteres de 8 no es lo mismo que 8 de 10, aunque los dos sumen 80.
 *
 * Pedido del usuario: que entienda todas las formas en que lo escriben las
 * droguerías, no un solo patrón. Por eso:
 * 1. reglas para las formas conocidas (abajo);
 * 2. si no alcanzan y el renglón habla de blísteres, la IA lo interpreta
 *    (ver INSTRUCCIONES_ARMADO);
 * 3. lo que salga de cualquiera de los dos se controla con la cuenta:
 *    blísteres × unidades = el total de la factura y el de la base;
 * 4. el usuario lo ve escrito ("10 blísteres de 8") y lo puede corregir.
 */

export type ArmadoDeCaja = {
  blisteres: number;
  porBlister: number;
  total: number;
  /** "reglas": lo leyeron las reglas; "ia": lo interpretó la IA. */
  como: "reglas" | "ia";
};

// "BL", "BLIST", "BLISTER", "BLISTERS", "BLISTERES", "BLIS", "BLT", "BLÍST.".
const BLISTER = String.raw`(?:BL(?:IS(?:T(?:ER(?:E?S)?)?)?|T)?\.?)`;
// Formas con unidades contables, las que se reparten en blísteres.
const CONTABLES = String.raw`(?:COMP\w*|CMP|CPR|CPD|CAPS\w*|CPS|CAP|TAB\w*|GRAG\w*|PERLAS?|OVULOS?|SUPOS\w*|SOFTGELS?|U(?:NID(?:ADES)?)?|UDS?)`;

/** Pasa el renglón a mayúsculas sin tildes. */
const normalizar = (nombre: string) =>
  nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

/** ¿El renglón habla de blísteres? */
export const hablaDeBlisteres = (nombre: string) =>
  new RegExp(String.raw`(?<![A-Z])${BLISTER}(?![A-Z])`).test(
    normalizar(nombre),
  );

/** El total de unidades según la factura ("X 80COMP", "80 COMP" → 80). */
export function totalDeLaFactura(nombre: string) {
  const texto = normalizar(nombre);
  const conX = new RegExp(
    String.raw`(?:\bX|\bPOR|C\/)\s*(\d{1,4})\s*${CONTABLES}(?![A-Z])`,
  ).exec(texto);
  const sinX = new RegExp(
    String.raw`(?<![\dX.,/])(\d{1,4})\s*${CONTABLES}(?![A-Z])`,
  ).exec(texto);
  const n = Number((conX ?? sinX)?.[1]);
  return Number.isInteger(n) && n >= 2 ? n : null;
}

/**
 * El armado controlado: los dos números de 2 en adelante y la cuenta igual
 * al total de la factura y al de la base, los que se conozcan. Sin ningún
 * total no hay con qué controlarlo: null.
 */
export function armadoControlado(
  blisteres: number,
  porBlister: number,
  totales: { factura: number | null; base: number | null },
  como: ArmadoDeCaja["como"],
): ArmadoDeCaja | null {
  const total = blisteres * porBlister;
  if (
    !Number.isInteger(blisteres) ||
    !Number.isInteger(porBlister) ||
    blisteres < 2 ||
    porBlister < 2 ||
    blisteres > 100 ||
    porBlister > 1000
  )
    return null;
  if (totales.factura === null && totales.base === null) return null;
  if (totales.factura !== null && totales.factura !== total) return null;
  if (totales.base !== null && totales.base !== total) return null;
  return { blisteres, porBlister, total, como };
}

/**
 * El armado según las reglas, o null si no lo dice de una forma conocida o
 * es ambiguo ("X10X8": ¿10 de 8 u 8 de 10?).
 * - El número **antes** de "BLIST" es **cuántos blísteres**: "(X10BLIST)",
 *   "X 10 BLISTERS", "10 BL", "C/10 BLIST".
 * - El número **después** de "BLIST X", "BLIST DE" o "BLIST/" es **cuántas
 *   unidades trae cada blíster**: "BLIST X 10", "BLISTER DE 8".
 * - Los dos: "3 BL X 10", "10 BLISTERS DE 8", "2 BLIST/15".
 * - "10X10 BLISTER": iguales, sin duda.
 */
export function armadoPorReglas(
  nombre: string,
  totalDeLaBase: number | null,
): ArmadoDeCaja | null {
  const texto = normalizar(nombre);
  const totales = { factura: totalDeLaFactura(nombre), base: totalDeLaBase };
  const total = totales.factura ?? totales.base;
  const conTotal = (
    blisteres: number | null,
    porBlister: number | null,
  ): ArmadoDeCaja | null => {
    if (blisteres && porBlister)
      return armadoControlado(blisteres, porBlister, totales, "reglas");
    if (!total) return null;
    if (blisteres && Number.isInteger(total / blisteres))
      return armadoControlado(blisteres, total / blisteres, totales, "reglas");
    if (porBlister && Number.isInteger(total / porBlister))
      return armadoControlado(
        total / porBlister,
        porBlister,
        totales,
        "reglas",
      );
    return null;
  };

  const juntos = new RegExp(
    String.raw`(?<![\d.,])(\d{1,3})\s*X\s*(\d{1,3})\s*${BLISTER}(?![A-Z])`,
  ).exec(texto);
  if (juntos)
    return juntos[1] === juntos[2]
      ? conTotal(Number(juntos[1]), Number(juntos[2]))
      : null;
  const ambos = new RegExp(
    String.raw`(?<![\d.,])(\d{1,3})\s*${BLISTER}\s*(?:X|DE|\/|C\/)\s*(\d{1,3})(?!\d)`,
  ).exec(texto);
  if (ambos) return conTotal(Number(ambos[1]), Number(ambos[2]));
  const porBlister = new RegExp(
    String.raw`(?<![\dA-Z])${BLISTER}\s*(?:X|DE|\/|C\/)\s*(\d{1,3})(?!\d)`,
  ).exec(texto);
  if (porBlister) return conTotal(null, Number(porBlister[1]));
  const cuantos = new RegExp(
    String.raw`(?<![\d.,])(?:X|C\/)?\s*(\d{1,3})\s*${BLISTER}(?![A-Z])`,
  ).exec(texto);
  if (cuantos) return conTotal(Number(cuantos[1]), null);
  return null;
}

/** Lo que se le pide a la IA cuando las reglas no alcanzan. */
export const INSTRUCCIONES_ARMADO = [
  "Sos un farmacéutico argentino que lee renglones de facturas de droguerías.",
  "Para cada renglón decí cómo viene armada la caja: cuántos blísteres trae y cuántas unidades (comprimidos, cápsulas…) tiene cada blíster.",
  'Así lo escriben las droguerías: "X 80COMP (X10BLIST)" son 80 comprimidos en 10 blísteres, o sea 10 blísteres de 8. El número pegado antes de BLIST es la cantidad de blísteres; el número después de "BLIST X" o "BLISTER DE" es lo que trae cada blíster ("X 30 COMP BLIST X 10" son 3 blísteres de 10).',
  "Las dos cifras multiplicadas tienen que dar el total de unidades de la caja.",
  'Si el renglón no lo dice o hay dos lecturas posibles, devolvé null: no adivines. Por ejemplo "X10X8" puede ser 10 de 8 u 8 de 10: null.',
  'Devolvé sólo JSON: {"renglones":[{"renglon":1,"blisteres":10,"porBlister":8}]} con null en blisteres y porBlister si no se sabe.',
].join("\n");

const numero = z.union([z.number(), z.string(), z.null()]).optional();
export const RespuestaArmado = z.object({
  renglones: z
    .array(
      z.object({
        renglon: z.union([z.number(), z.string()]),
        blisteres: numero,
        porBlister: numero,
      }),
    )
    .max(200),
});

const entero = (valor: unknown) => {
  const n = Number(valor);
  return Number.isInteger(n) ? n : null;
};

/**
 * Lo que contestó la IA, por renglón: los dos números, sin controlar todavía
 * (se controlan con armadoControlado cuando se sabe el total de la base). Un
 * renglón que no se le preguntó no cuenta. null si la respuesta no sirve.
 */
export function leerArmadoDeIa(
  crudo: unknown,
  preguntados: ReadonlySet<number>,
) {
  const leido = RespuestaArmado.safeParse(crudo);
  if (!leido.success) return null;
  const resultado = new Map<
    number,
    { blisteres: number; porBlister: number }
  >();
  for (const r of leido.data.renglones) {
    const renglon = entero(r.renglon);
    const blisteres = entero(r.blisteres);
    const porBlister = entero(r.porBlister);
    if (renglon === null || !preguntados.has(renglon)) continue;
    if (blisteres && porBlister)
      resultado.set(renglon, { blisteres, porBlister });
  }
  return resultado;
}

/**
 * Lo que vale de las respuestas de los modelos: con una sola, lo que dice;
 * con varias, sólo lo que todas dicen igual (10 de 8 no es 8 de 10).
 */
export function coincidenciasDeArmado(
  respuestas: readonly ReadonlyMap<
    number,
    { blisteres: number; porBlister: number }
  >[],
) {
  const [primera, ...resto] = respuestas;
  const resultado = new Map<
    number,
    { blisteres: number; porBlister: number }
  >();
  if (!primera) return resultado;
  for (const [renglon, armado] of primera)
    if (
      resto.every((otra) => {
        const suyo = otra.get(renglon);
        return (
          suyo?.blisteres === armado.blisteres &&
          suyo.porBlister === armado.porBlister
        );
      })
    )
      resultado.set(renglon, armado);
  return resultado;
}

/** El total de unidades según la base ("500 mg comp.x 80" → 80). */
export function totalDeLaBase(presentacion: string | null | undefined) {
  const numeros = [...(presentacion ?? "").matchAll(/\bx\s*(\d{1,4})\b/gi)];
  const n = Number(numeros.at(-1)?.[1]);
  return Number.isInteger(n) && n >= 2 ? n : null;
}

/** El mensaje para la IA con los renglones a interpretar. */
export const mensajeArmado = (
  renglones: readonly { renglon: number; texto: string }[],
) =>
  JSON.stringify({
    renglones: renglones.map((r) => ({ renglon: r.renglon, texto: r.texto })),
  });
