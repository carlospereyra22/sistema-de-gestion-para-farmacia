import { describe, expect, it } from "vitest";

import {
  FILTRO_ACTIVIDAD,
  filtrarActividad,
  opcionesDeActividad,
  totalesDeActividad,
  type MovimientoDeActividad,
} from "./actividad";

const mov = (
  datos: Partial<MovimientoDeActividad> &
    Pick<MovimientoDeActividad, "id" | "tipo" | "importeMinor">,
): MovimientoDeActividad => ({
  fecha: "2026-12-10T15:00:00.000Z",
  comprobante: "Venta AAAAAAAA",
  referencia: null,
  pedido: null,
  documentos: null,
  reciboId: null,
  formas: [],
  contado: false,
  ...datos,
});

const movimientos = [
  mov({
    id: "contado",
    tipo: "COMPRA",
    importeMinor: "100000",
    contado: true,
    formas: [
      { forma: "Mercado Pago", importeMinor: "100000", cuentaCorriente: false },
    ],
  }),
  mov({
    id: "a-cuenta",
    tipo: "COMPRA",
    importeMinor: "50000",
    fecha: "2026-10-01T15:00:00.000Z",
    formas: [
      { forma: "Efectivo", importeMinor: "20000", cuentaCorriente: false },
      {
        forma: "Cuenta corriente",
        importeMinor: "30000",
        cuentaCorriente: true,
      },
    ],
  }),
  mov({ id: "pago", tipo: "PAGO", importeMinor: "30000" }),
  mov({ id: "nc", tipo: "DEVOLUCION", importeMinor: "5000" }),
];

describe("todos mis movimientos del catálogo (SISTEMA-139)", () => {
  it("suma lo comprado, lo pagado en el momento, a la cuenta, pagos y devoluciones", () => {
    expect(totalesDeActividad(movimientos)).toEqual({
      comprasMinor: "150000",
      enElMomentoMinor: "120000",
      aLaCuentaMinor: "30000",
      pagosMinor: "30000",
      devolucionesMinor: "5000",
    });
  });

  it("filtra por tipo, período y forma de pago", () => {
    const hoy = "2026-12-11";
    const ids = (filtro: Partial<typeof FILTRO_ACTIVIDAD>) =>
      filtrarActividad(
        movimientos,
        { ...FILTRO_ACTIVIDAD, ...filtro },
        hoy,
      ).map((m) => m.id);
    expect(ids({ que: "a-cuenta" })).toEqual(["a-cuenta"]);
    expect(ids({ que: "contado" })).toEqual(["contado"]);
    expect(ids({ periodo: "30" })).toEqual(["contado", "pago", "nc"]);
    expect(ids({ buscar: "mercado" })).toEqual(["contado"]);
  });

  it("ofrece sólo los tipos que tienen movimientos", () => {
    const soloCompras = movimientos.slice(0, 1);
    expect(opcionesDeActividad(soloCompras).map((o) => o.value)).toEqual([
      "compras",
      "contado",
    ]);
  });
});
