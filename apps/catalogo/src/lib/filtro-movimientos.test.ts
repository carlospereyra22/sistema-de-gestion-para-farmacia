import { describe, expect, it } from "vitest";

import {
  FILTRO_INICIAL,
  filtrarMovimientos,
  hayFiltros,
  opcionesDeTipo,
  type Movimiento,
} from "./filtro-movimientos";

const mov = (datos: Partial<Movimiento>): Movimiento => ({
  id: datos.comprobante ?? "m",
  fecha: "2026-11-29T15:00:00.000Z",
  tipo: "VENTA",
  concepto: "Compra",
  comprobante: "Ticket 0001-00000001",
  factura: null,
  documentos: null,
  reciboId: null,
  debeMinor: "1000",
  haberMinor: null,
  saldoMinor: "1000",
  ...datos,
});

const movimientos = [
  mov({
    comprobante: "Compra 0001-00000004",
    factura: "Factura C 00001-00000020",
  }),
  mov({ comprobante: "Ticket 0001-00000010" }),
  mov({
    tipo: "COBRO",
    concepto: "Pago",
    comprobante: "Recibo s/n",
    fecha: "2026-11-20T15:00:00.000Z",
  }),
  mov({
    tipo: "DEVOLUCION",
    concepto: "Devolución",
    comprobante: "Nota de crédito",
    fecha: "2026-10-01T15:00:00.000Z",
  }),
];

describe("filtros de Mi cuenta (SISTEMA-127)", () => {
  it("ofrece sólo los tipos que tiene la cuenta, con cuántos hay", () => {
    expect(opcionesDeTipo(movimientos)).toEqual([
      { value: "facturas", label: "Facturas", extra: "1" },
      { value: "recibos", label: "Recibos (pagos)", extra: "1" },
      { value: "notas", label: "Notas de crédito", extra: "1" },
      { value: "compras", label: "Compras", extra: "1" },
    ]);
  });

  it("la compra facturada cuenta como factura y se encuentra por su factura", () => {
    const hoy = "2026-11-29";
    expect(
      filtrarMovimientos(
        movimientos,
        { ...FILTRO_INICIAL, tipo: "facturas" },
        hoy,
      ).map((m) => m.comprobante),
    ).toEqual(["Compra 0001-00000004"]);
    expect(
      filtrarMovimientos(
        movimientos,
        { ...FILTRO_INICIAL, buscar: "00000020" },
        hoy,
      ).map((m) => m.comprobante),
    ).toEqual(["Compra 0001-00000004"]);
  });

  it("filtra por período desde el día de la Argentina", () => {
    const de = (periodo: "7" | "30" | "mes") =>
      filtrarMovimientos(
        movimientos,
        { ...FILTRO_INICIAL, periodo },
        "2026-11-29",
      ).length;
    expect(de("7")).toBe(2);
    expect(de("30")).toBe(3);
    expect(de("mes")).toBe(3);
    expect(hayFiltros(FILTRO_INICIAL)).toBe(false);
    expect(hayFiltros({ ...FILTRO_INICIAL, buscar: " r " })).toBe(true);
  });
});
