/**
 * Ficha del cliente (SISTEMA-163): lo que compró y cada cuánto, tenga o no
 * cuenta corriente. Cuentas puras sobre las ventas completadas; el servicio
 * las lee de la base.
 */
const DIA = 86_400_000;

export type VentaDeFicha = {
  completedAt: Date;
  totalMinor: bigint;
  unidades: number;
};

/** Fecha civil de Argentina (AAAA-MM-DD) de un instante. */
export function fechaArgentina(instante: Date): string {
  return new Date(instante.getTime() - 3 * 3_600_000)
    .toISOString()
    .slice(0, 10);
}

/** Los indicadores de arriba de la ficha. `ventas` en cualquier orden. */
export function resumenDeCompras(ventas: readonly VentaDeFicha[], hoy: Date) {
  const orden = [...ventas].sort(
    (a, b) => a.completedAt.getTime() - b.completedAt.getTime(),
  );
  const total = orden.reduce((s, v) => s + v.totalMinor, 0n);
  const primera = orden[0]?.completedAt ?? null;
  const ultima = orden.at(-1)?.completedAt ?? null;
  const haceUnAnio = hoy.getTime() - 365 * DIA;
  const haceDosAnios = hoy.getTime() - 730 * DIA;
  const enRango = (desde: number, hasta: number) =>
    orden
      .filter(
        (v) =>
          v.completedAt.getTime() > desde && v.completedAt.getTime() <= hasta,
      )
      .reduce((s, v) => s + v.totalMinor, 0n);
  return {
    compras: orden.length,
    totalMinor: total.toString(),
    ticketPromedioMinor: orden.length
      ? (total / BigInt(orden.length)).toString()
      : "0",
    unidades: orden.reduce((s, v) => s + v.unidades, 0),
    primeraCompra: primera ? fechaArgentina(primera) : null,
    ultimaCompra: ultima ? fechaArgentina(ultima) : null,
    diasDesdeUltima: ultima
      ? Math.max(0, Math.floor((hoy.getTime() - ultima.getTime()) / DIA))
      : null,
    // Cada cuántos días compra, en promedio (hace falta más de una compra).
    frecuenciaDias:
      primera && ultima && orden.length > 1
        ? Math.max(
            1,
            Math.round(
              (ultima.getTime() - primera.getTime()) / DIA / (orden.length - 1),
            ),
          )
        : null,
    ultimos12MesesMinor: enRango(haceUnAnio, hoy.getTime()).toString(),
    anteriores12MesesMinor: enRango(haceDosAnios, haceUnAnio).toString(),
  };
}

/** Lo comprado en cada uno de los últimos 12 meses (el actual incluido). */
export function comprasPorMes(ventas: readonly VentaDeFicha[], hoy: Date) {
  const [anio, mes] = fechaArgentina(hoy).split("-").map(Number) as [
    number,
    number,
  ];
  const meses = Array.from({ length: 12 }, (_, i) => {
    const fecha = new Date(Date.UTC(anio, mes - 1 - (11 - i), 1));
    return fecha.toISOString().slice(0, 7);
  });
  const porMes = new Map(meses.map((m) => [m, { totalMinor: 0n, compras: 0 }]));
  for (const venta of ventas) {
    const dato = porMes.get(fechaArgentina(venta.completedAt).slice(0, 7));
    if (!dato) continue;
    dato.totalMinor += venta.totalMinor;
    dato.compras += 1;
  }
  return meses.map((m) => ({
    mes: m,
    totalMinor: porMes.get(m)!.totalMinor.toString(),
    compras: porMes.get(m)!.compras,
  }));
}

export type RenglonDeFicha = {
  saleId: string;
  productId: string;
  completedAt: Date;
  quantity: number;
  totalMinor: bigint;
};

/** Desde cuántos días distintos de compra hay un hábito para recordarle. */
export const DIAS_PARA_RECORDAR = 3;

/**
 * Los productos que más repite, con cada cuánto los lleva y cuándo le
 * tocaría volver: sirve para el seguimiento (un tratamiento crónico que se le
 * pasó). Se cuenta por días distintos (dos ventas el mismo día son una
 * compra) y se estima la próxima sólo con 3 días o más: con 2 puede ser
 * casualidad. "Atrasado" si ya pasó una vez y media su intervalo habitual.
 */
export function productosQueRepite(
  renglones: readonly RenglonDeFicha[],
  hoy: Date,
  limite = 50,
) {
  const porProducto = new Map<
    string,
    { dias: Map<string, Date>; unidades: number; totalMinor: bigint }
  >();
  for (const r of renglones) {
    const dato = porProducto.get(r.productId) ?? {
      dias: new Map<string, Date>(),
      unidades: 0,
      totalMinor: 0n,
    };
    // Un día de Argentina es una compra, aunque haya varias ventas.
    const dia = fechaArgentina(r.completedAt);
    const antes = dato.dias.get(dia);
    if (!antes || antes < r.completedAt) dato.dias.set(dia, r.completedAt);
    dato.unidades += r.quantity;
    dato.totalMinor += r.totalMinor;
    porProducto.set(r.productId, dato);
  }
  return [...porProducto.entries()]
    .map(([productId, dato]) => {
      const fechas = [...dato.dias.values()].sort(
        (a, b) => a.getTime() - b.getTime(),
      );
      const primera = fechas[0]!;
      const ultima = fechas.at(-1)!;
      const cadaDias =
        fechas.length > 1
          ? Math.max(
              1,
              Math.round(
                (ultima.getTime() - primera.getTime()) /
                  DIA /
                  (fechas.length - 1),
              ),
            )
          : null;
      const hayHabito = fechas.length >= DIAS_PARA_RECORDAR;
      const proxima =
        cadaDias && hayHabito
          ? new Date(ultima.getTime() + cadaDias * DIA)
          : null;
      return {
        productId,
        compras: fechas.length,
        unidades: dato.unidades,
        totalMinor: dato.totalMinor.toString(),
        ultimaCompra: fechaArgentina(ultima),
        cadaDias,
        proximaCompra: proxima ? fechaArgentina(proxima) : null,
        atrasado: Boolean(
          cadaDias &&
          hayHabito &&
          hoy.getTime() - ultima.getTime() > cadaDias * 1.5 * DIA,
        ),
      };
    })
    .sort(
      (a, b) =>
        b.compras - a.compras ||
        Number(BigInt(b.totalMinor) - BigInt(a.totalMinor)),
    )
    .slice(0, limite);
}

/** Días de anticipación para avisar que se acerca la próxima compra. */
export const DIAS_DE_AVISO = 3;

const sumarDias = (dia: string, dias: number) =>
  new Date(Date.parse(`${dia}T00:00:00Z`) + dias * DIA)
    .toISOString()
    .slice(0, 10);
const diasEntre = (desde: string, hasta: string) =>
  Math.round(
    (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / DIA,
  );

/**
 * Cómo viene un seguimiento (SISTEMA-163). La próxima compra es la última
 * más el intervalo, pero nunca antes de que empiece el tratamiento; sin
 * compras, le toca el día que empieza. "PRONTO" en los 3 días anteriores,
 * "ATRASADO" si ya pasó, "TERMINADO" si el tratamiento ya terminó.
 */
export function estadoDelSeguimiento(
  seguimiento: {
    startsOn: string;
    endsOn: string | null;
    everyDays: number;
    ultimaCompra: string | null;
  },
  hoy: Date,
) {
  const dia = fechaArgentina(hoy);
  if (seguimiento.endsOn && seguimiento.endsOn < dia)
    return { estado: "TERMINADO" as const, proxima: null, dias: null };
  const porCompra = seguimiento.ultimaCompra
    ? sumarDias(seguimiento.ultimaCompra, seguimiento.everyDays)
    : null;
  const proxima =
    porCompra && porCompra > seguimiento.startsOn
      ? porCompra
      : seguimiento.startsOn;
  const dias = diasEntre(dia, proxima);
  return {
    estado:
      dias < 0
        ? ("ATRASADO" as const)
        : dias <= DIAS_DE_AVISO
          ? ("PRONTO" as const)
          : ("AL_DIA" as const),
    proxima,
    dias,
  };
}
