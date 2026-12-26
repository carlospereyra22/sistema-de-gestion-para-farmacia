/** Reglas puras de una óptica (SISTEMA-206). */
import type {
  EstadoDeTrabajo,
  GraduacionDeOjo,
  GraduacionDeReceta,
  ParteDeCobro,
  RenglonParaCobrar,
} from "@gestion/contracts";

import { primerNombre } from "../seguimientos/reglas";

/** [campo, cómo se nombra, desde, hasta, de a cuánto va, en qué está]. */
const MEDIDAS = [
  ["esfera", "La esfera", -3000, 3000, 25, 100],
  ["cilindro", "El cilindro", -1200, 1200, 25, 100],
  ["eje", "El eje", 0, 180, 1, 1],
  ["adicion", "La adición", 25, 600, 25, 100],
  ["prisma", "El prisma", 25, 2000, 25, 100],
  ["distancia", "La distancia pupilar", 150, 450, 1, 10],
  ["altura", "La altura", 50, 500, 1, 10],
  ["curvaBase", "La curva base", 500, 1200, 1, 100],
  ["diametro", "El diámetro", 80, 260, 1, 10],
] as const satisfies readonly (readonly [
  keyof GraduacionDeOjo,
  string,
  number,
  number,
  number,
  number,
])[];

const escrito = (valor: number, divisor: number) =>
  String(valor / divisor).replace(".", ",");

/** Qué está mal en la graduación, o null. Un signo mal puesto no se detecta. */
export function problemaDeGraduacion(g: GraduacionDeReceta): string | null {
  let cargado = false;
  for (const [ojo, deQue] of [
    [g.od, "del ojo derecho"],
    [g.oi, "del ojo izquierdo"],
  ] as const) {
    for (const [campo, nombre, desde, hasta, paso, divisor] of MEDIDAS) {
      const valor = ojo[campo];
      if (valor === null) continue;
      cargado = true;
      if (!Number.isSafeInteger(valor) || valor < desde || valor > hasta)
        return `${nombre} ${deQue} va de ${escrito(desde, divisor)} a ${escrito(hasta, divisor)}.`;
      if (valor % paso)
        return `${nombre} ${deQue} va de a ${escrito(paso, divisor)}: revisá si está bien copiada.`;
    }
    if (ojo.cilindro && ojo.eje === null)
      return `Falta el eje ${deQue}: con cilindro siempre lleva.`;
    if (ojo.eje !== null && !ojo.cilindro)
      return `Falta el cilindro ${deQue}: el eje solo no dice nada.`;
    if (ojo.base && !ojo.prisma) return `Falta el prisma ${deQue}.`;
    if (ojo.prisma && !ojo.base)
      return `Falta hacia dónde va la base del prisma ${deQue}.`;
  }
  if (
    g.distanciaTotal !== null &&
    (!Number.isSafeInteger(g.distanciaTotal) ||
      g.distanciaTotal < 300 ||
      g.distanciaTotal > 900)
  )
    return "La distancia entre pupilas va de 30 a 90 mm.";
  return cargado ? null : "Cargá la graduación de al menos un ojo.";
}

export type RenglonGuardado = {
  productId: string | null;
  descripcion: string;
  cantidad: number;
  precioMinor: bigint;
};

const totalDe = (r: RenglonGuardado) => r.precioMinor * BigInt(r.cantidad);

export const totalDelTrabajo = (renglones: readonly RenglonGuardado[]) =>
  renglones.reduce((suma, r) => suma + totalDe(r), 0n);

/**
 * Cuánto de cada renglón paga la obra social, o null si no se puede repartir
 * justo. Primero los cristales y lo demás escrito a mano; el armazón del stock,
 * al final: así casi siempre queda a su precio.
 */
export function repartirCobertura(
  renglones: readonly RenglonGuardado[],
  coberturaMinor: bigint,
): bigint[] | null {
  const partes = renglones.map(() => 0n);
  let falta = coberturaMinor;
  const orden = renglones
    .map((r, i) => ({
      r,
      i,
      turno: !r.productId ? 0 : r.cantidad === 1 ? 1 : 2,
    }))
    .sort((a, b) => a.turno - b.turno || a.i - b.i);
  for (const { r, i } of orden) {
    let parte = falta < totalDe(r) ? falta : totalDe(r);
    // Un producto se vende por unidad: su precio tiene que dar justo.
    if (r.productId) parte -= parte % BigInt(r.cantidad);
    partes[i] = parte;
    falta -= parte;
  }
  return falta === 0n ? partes : null;
}

export type TrabajoACobrar = {
  id: string;
  numero: number;
  cliente: string;
  afiliado: string | null;
  coberturaMinor: bigint;
  renglones: readonly RenglonGuardado[];
};

/** Lo que va al carrito por la parte del cliente o de la obra social. */
export function renglonesDeCobro(
  trabajo: TrabajoACobrar,
  parte: ParteDeCobro,
): RenglonParaCobrar[] {
  const partes =
    repartirCobertura(trabajo.renglones, trabajo.coberturaMinor) ??
    trabajo.renglones.map(() => 0n);
  const delTrabajo = `trabajo N° ${trabajo.numero}`;
  if (parte === "CLIENTE")
    return trabajo.renglones.flatMap((r, i): RenglonParaCobrar[] => {
      const neto = totalDe(r) - partes[i]!;
      if (neto <= 0n) return [];
      const cantidad = BigInt(r.cantidad);
      if (r.productId)
        return [
          {
            productId: r.productId,
            descripcion: r.descripcion,
            cantidad: r.cantidad,
            precioMinor: (neto / cantidad).toString(),
          },
        ];
      const justo = neto % cantidad === 0n;
      const veces = !justo ? `${r.cantidad} x ` : "";
      return [
        {
          productId: null,
          descripcion: `${veces}${r.descripcion} (${delTrabajo})`,
          cantidad: justo ? r.cantidad : 1,
          precioMinor: (justo ? neto / cantidad : neto).toString(),
        },
      ];
    });
  const enteros: RenglonParaCobrar[] = [];
  let resto = 0n;
  for (const [i, r] of trabajo.renglones.entries())
    // Lo cubre entero: sale del stock con esta venta, que es la única que tiene.
    if (r.productId && partes[i]! > 0n && partes[i] === totalDe(r))
      enteros.push({
        productId: r.productId,
        descripcion: r.descripcion,
        cantidad: r.cantidad,
        precioMinor: r.precioMinor.toString(),
      });
    else resto += partes[i]!;
  return [
    ...enteros,
    ...(resto > 0n
      ? [
          {
            productId: null,
            descripcion: [
              `Cobertura del ${delTrabajo}`,
              trabajo.cliente,
              ...(trabajo.afiliado ? [`Afiliado ${trabajo.afiliado}`] : []),
            ]
              .join(" · ")
              .slice(0, 160),
            cantidad: 1,
            precioMinor: resto.toString(),
          },
        ]
      : []),
  ];
}

/**
 * Todo junto para una sola venta: un producto va en un único renglón, así que
 * el que se repite se suma. Con otro precio no se puede: null.
 */
export function juntarRenglones(
  todos: readonly RenglonParaCobrar[],
): RenglonParaCobrar[] | null {
  const juntos: RenglonParaCobrar[] = [];
  for (const renglon of todos) {
    const igual = renglon.productId
      ? juntos.find((otro) => otro.productId === renglon.productId)
      : undefined;
    if (!igual) juntos.push({ ...renglon });
    else if (igual.precioMinor !== renglon.precioMinor) return null;
    else igual.cantidad += renglon.cantidad;
  }
  return juntos;
}

export const totalDeRenglones = (renglones: readonly RenglonParaCobrar[]) =>
  renglones.reduce(
    (suma, r) => suma + BigInt(r.precioMinor) * BigInt(r.cantidad),
    0n,
  );

export type RenglonDeVenta = {
  productId?: string;
  description?: string;
  unitPriceMinor?: number;
  quantity: number;
  discountMinor?: number;
  expectedUnitPriceMinor?: string;
  requestedUnitPriceMinor?: number;
  surchargeUnitMinor?: number;
};

/**
 * Qué renglones de la venta son los del trabajo, por posición y si van al precio
 * pactado, o null si falta alguno. Un concepto puede ir más caro: es el aumento
 * general de la venta, que se reparte en cada renglón.
 */
export function renglonesDelTrabajo(
  venta: readonly RenglonDeVenta[],
  pactados: readonly RenglonParaCobrar[],
): Map<number, { alPrecio: boolean }> | null {
  const encontrados = new Map<number, { alPrecio: boolean }>();
  for (const pactado of pactados) {
    const precio = BigInt(pactado.precioMinor);
    const lugar = venta.findIndex((item, i) => {
      if (encontrados.has(i) || item.quantity !== pactado.cantidad)
        return false;
      if (pactado.productId)
        return (
          item.productId === pactado.productId &&
          String(
            item.requestedUnitPriceMinor ?? item.expectedUnitPriceMinor,
          ) === pactado.precioMinor
        );
      return (
        !item.productId &&
        item.description?.trim() === pactado.descripcion &&
        Number.isSafeInteger(item.unitPriceMinor) &&
        BigInt(item.unitPriceMinor!) >= precio
      );
    });
    if (lugar < 0) return null;
    encontrados.set(lugar, {
      alPrecio:
        Boolean(pactado.productId) ||
        BigInt(venta[lugar]!.unitPriceMinor!) === precio,
    });
  }
  return encontrados;
}

const CAMINO: readonly EstadoDeTrabajo[] = [
  "A_PEDIR",
  "EN_LABORATORIO",
  "LISTO",
  "ENTREGADO",
];

type Marcas = {
  enLaboratorioEn: Date | null;
  listoEn: Date | null;
  entregadoEn: Date | null;
  avisadoEn: Date | null;
};

/** Las fechas de cada paso al cambiar de estado; volver atrás borra las de después. */
export function marcasAlPasar(
  a: EstadoDeTrabajo,
  antes: Marcas,
  ahora: Date,
): Marcas {
  const lugar = CAMINO.indexOf(a);
  const marca = (paso: EstadoDeTrabajo, valor: Date | null) =>
    a === paso ? ahora : lugar > CAMINO.indexOf(paso) ? valor : null;
  return {
    enLaboratorioEn: marca("EN_LABORATORIO", antes.enLaboratorioEn),
    listoEn: marca("LISTO", antes.listoEn),
    entregadoEn: marca("ENTREGADO", antes.entregadoEn),
    // Si vuelve al laboratorio, cuando esté se le avisa de nuevo.
    avisadoEn: lugar >= CAMINO.indexOf("LISTO") ? antes.avisadoEn : null,
  };
}

const QUE_ES_LO_SUYO: Record<string, [que: string, listos: string]> = {
  ANTEOJOS: ["tus anteojos", "ya están listos"],
  CONTACTO: ["tus lentes de contacto", "ya están listos"],
  REPARACION: ["tu reparación", "ya está lista"],
};

const enCorto = (dia: string) =>
  `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;

const saludo = (cliente: string, empresa: string) =>
  `Hola ${primerNombre(cliente)}! Te escribimos de ${empresa}.`;

export function mensajeDeRetiro(datos: {
  cliente: string;
  empresa: string;
  tipo: string;
  numero: number;
}) {
  const [que, listos] = QUE_ES_LO_SUYO[datos.tipo] ?? [
    "tu pedido",
    "ya está listo",
  ];
  return `${saludo(datos.cliente, datos.empresa)} ${que.charAt(0).toUpperCase()}${que.slice(1)} ${listos} (trabajo N° ${datos.numero}). ¡Te esperamos!`;
}

export function mensajeDeAtraso(datos: {
  cliente: string;
  empresa: string;
  tipo: string;
  numero: number;
}) {
  const [que] = QUE_ES_LO_SUYO[datos.tipo] ?? ["tu pedido"];
  return `${saludo(datos.cliente, datos.empresa)} Todavía no recibimos del laboratorio ${que} (trabajo N° ${datos.numero}). Apenas lleguen te avisamos. Disculpá la demora.`;
}

/** No indica nada: el control y la receta son del oftalmólogo. */
export const mensajeDeRenovar = (datos: {
  cliente: string;
  empresa: string;
  fecha: string;
}) =>
  `${saludo(datos.cliente, datos.empresa)} Tu última receta es del ${enCorto(datos.fecha)}. Te recomendamos hacerte un control con tu oftalmólogo; si te cambia la graduación, traenos la receta nueva.`;

export const mensajeDeReponer = (datos: { cliente: string; empresa: string }) =>
  `${saludo(datos.cliente, datos.empresa)} Según nuestros registros, ya te toca reponer tus lentes de contacto. Si querés, te los preparamos y pasás a buscarlos.`;
