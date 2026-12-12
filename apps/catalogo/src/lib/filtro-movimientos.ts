import type { MiCuenta } from "./api";

/**
 * Filtros de los movimientos de "Mi cuenta" (SISTEMA-127, de DRO-32 de la
 * droguería; pedido del usuario allá:
 * "todos los movimientos sin filtros es difícil de ver"). Se filtra en la
 * pantalla: la cuenta ya trae los últimos movimientos.
 */
export type Movimiento = MiCuenta["movimientos"][number];

export type TipoComprobante =
  "facturas" | "recibos" | "notas" | "ajustes" | "compras";

export type Periodo = "todo" | "7" | "30" | "90" | "mes";

export type FiltroMovimientos = {
  tipo: TipoComprobante | "";
  periodo: Periodo;
  buscar: string;
};

export const FILTRO_INICIAL: FiltroMovimientos = {
  tipo: "",
  periodo: "todo",
  buscar: "",
};

const NOMBRES: Record<TipoComprobante, string> = {
  facturas: "Facturas",
  recibos: "Recibos (pagos)",
  notas: "Notas de crédito",
  ajustes: "Ajustes",
  compras: "Compras",
};

export const PERIODOS: { value: Periodo; label: string }[] = [
  { value: "todo", label: "Todo" },
  { value: "7", label: "Últimos 7 días" },
  { value: "30", label: "Últimos 30 días" },
  { value: "90", label: "Últimos 90 días" },
  { value: "mes", label: "Este mes" },
];

/** Qué tipo de comprobante es: una factura (también una compra facturada) primero. */
export function tipoDeComprobante(m: Movimiento): TipoComprobante {
  if (m.comprobante.startsWith("Factura") || m.factura) return "facturas";
  if (m.tipo === "COBRO") return "recibos";
  if (m.tipo === "DEVOLUCION") return "notas";
  if (m.tipo === "AJUSTE") return "ajustes";
  return "compras";
}

/** Los tipos que tiene la cuenta, con cuántos hay de cada uno. */
export function opcionesDeTipo(movimientos: readonly Movimiento[]) {
  const cuantos = new Map<TipoComprobante, number>();
  for (const m of movimientos) {
    const tipo = tipoDeComprobante(m);
    cuantos.set(tipo, (cuantos.get(tipo) ?? 0) + 1);
  }
  return (Object.keys(NOMBRES) as TipoComprobante[])
    .filter((tipo) => cuantos.has(tipo))
    .map((tipo) => ({
      value: tipo,
      label: NOMBRES[tipo],
      extra: String(cuantos.get(tipo)),
    }));
}

const normalizar = (texto: string) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Desde qué instante entra un período ("hoy" es la fecha AAAA-MM-DD de la farmacia). */
export function desdeDelPeriodo(periodo: Periodo, hoy: string): number | null {
  if (periodo === "todo") return null;
  const [anio, mes, dia] = hoy.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  // Argentina (UTC-3): el día empieza a las 03:00 UTC.
  if (periodo === "mes") return Date.UTC(anio, mes - 1, 1, 3);
  return Date.UTC(anio, mes - 1, dia - Number(periodo) + 1, 3);
}

export function filtrarMovimientos(
  movimientos: readonly Movimiento[],
  filtro: FiltroMovimientos,
  hoy: string,
): Movimiento[] {
  const desde = desdeDelPeriodo(filtro.periodo, hoy);
  const texto = normalizar(filtro.buscar.trim());
  return movimientos.filter(
    (m) =>
      (!filtro.tipo || tipoDeComprobante(m) === filtro.tipo) &&
      (desde === null || new Date(m.fecha).getTime() >= desde) &&
      (!texto ||
        [m.comprobante, m.factura, m.concepto].some(
          (campo) => campo && normalizar(campo).includes(texto),
        )),
  );
}

export const hayFiltros = (filtro: FiltroMovimientos) =>
  Boolean(filtro.tipo || filtro.periodo !== "todo" || filtro.buscar.trim());
