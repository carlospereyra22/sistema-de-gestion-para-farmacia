import type { MiActividad } from "./api";
import { desdeDelPeriodo, type Periodo } from "./filtro-movimientos";

/**
 * "Todos mis movimientos" de Mi cuenta (SISTEMA-139, de DRO-39 de la
 * droguería): filtros y totales del período. Se filtra en la pantalla: ya vienen los últimos movimientos.
 */
export type MovimientoDeActividad = MiActividad["movimientos"][number];

export type QueVer =
  "" | "compras" | "contado" | "a-cuenta" | "pagos" | "devoluciones";

export type FiltroActividad = {
  que: QueVer;
  periodo: Periodo;
  buscar: string;
};

export const FILTRO_ACTIVIDAD: FiltroActividad = {
  que: "",
  periodo: "todo",
  buscar: "",
};

const NOMBRES: Record<Exclude<QueVer, "">, string> = {
  compras: "Compras",
  contado: "Compras pagadas en el momento",
  "a-cuenta": "Compras a cuenta corriente",
  pagos: "Pagos de la cuenta",
  devoluciones: "Devoluciones",
};

const aCuenta = (m: MovimientoDeActividad) =>
  m.tipo === "COMPRA" && m.formas.some((f) => f.cuentaCorriente);

function cumple(m: MovimientoDeActividad, que: QueVer) {
  switch (que) {
    case "":
      return true;
    case "compras":
      return m.tipo === "COMPRA";
    case "contado":
      return m.tipo === "COMPRA" && m.contado;
    case "a-cuenta":
      return aCuenta(m);
    case "pagos":
      return m.tipo === "PAGO";
    case "devoluciones":
      return m.tipo === "DEVOLUCION";
  }
}

/** Las opciones que tienen algo, con cuántos hay. */
export function opcionesDeActividad(
  movimientos: readonly MovimientoDeActividad[],
) {
  return (Object.keys(NOMBRES) as Exclude<QueVer, "">[])
    .map((que) => ({
      value: que,
      label: NOMBRES[que],
      cuantos: movimientos.filter((m) => cumple(m, que)).length,
    }))
    .filter((o) => o.cuantos > 0)
    .map(({ cuantos, ...o }) => ({ ...o, extra: String(cuantos) }));
}

const normalizar = (texto: string) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function filtrarActividad(
  movimientos: readonly MovimientoDeActividad[],
  filtro: FiltroActividad,
  hoy: string,
) {
  const desde = desdeDelPeriodo(filtro.periodo, hoy);
  const texto = normalizar(filtro.buscar.trim());
  return movimientos.filter(
    (m) =>
      cumple(m, filtro.que) &&
      (desde === null || new Date(m.fecha).getTime() >= desde) &&
      (!texto ||
        [
          m.comprobante,
          m.referencia,
          m.pedido ? String(m.pedido.numero) : null,
          ...m.formas.map((f) => f.forma),
        ].some((campo) => campo && normalizar(campo).includes(texto))),
  );
}

export const hayFiltrosDeActividad = (filtro: FiltroActividad) =>
  Boolean(filtro.que || filtro.periodo !== "todo" || filtro.buscar.trim());

/**
 * Los totales de lo que se ve: cuánto compró, cuánto de eso pagó en el
 * momento y cuánto fue a la cuenta, lo que pagó de la cuenta y lo devuelto.
 * En centavos, como texto.
 */
export function totalesDeActividad(
  movimientos: readonly MovimientoDeActividad[],
) {
  let compras = 0n;
  let enElMomento = 0n;
  let aLaCuenta = 0n;
  let pagos = 0n;
  let devoluciones = 0n;
  for (const m of movimientos) {
    if (m.tipo === "COMPRA") {
      compras += BigInt(m.importeMinor);
      for (const f of m.formas)
        if (f.cuentaCorriente) aLaCuenta += BigInt(f.importeMinor);
        else enElMomento += BigInt(f.importeMinor);
    } else if (m.tipo === "PAGO") pagos += BigInt(m.importeMinor);
    else devoluciones += BigInt(m.importeMinor);
  }
  return {
    comprasMinor: compras.toString(),
    enElMomentoMinor: enElMomento.toString(),
    aLaCuentaMinor: aLaCuenta.toString(),
    pagosMinor: pagos.toString(),
    devolucionesMinor: devoluciones.toString(),
  };
}
