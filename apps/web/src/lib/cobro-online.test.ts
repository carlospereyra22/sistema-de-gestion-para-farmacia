import { describe, expect, it } from "vitest";

import {
  ayudaDelCobro,
  comoSePago,
  etiquetaDelCobro,
  nombreDeQuienCobra,
  type PagoOnline,
} from "./cobro-online";

const pago: PagoOnline = {
  id: "1",
  estado: "PAGADO",
  tipo: "TARJETA",
  proveedor: "MERCADO_PAGO",
  amountMinor: "12000000",
  pagadoMinor: "12000000",
  cuotas: 3,
  sinInteres: true,
  marca: "visa",
  tipoDeTarjeta: "credit_card",
  detalle: null,
  validarEn: null,
  pagarEn: null,
  pagadoAt: "2026-12-20T12:00:00Z",
};

describe("cobro online en la gestión", () => {
  it("dice cómo se pagó sin datos de la tarjeta", () => {
    expect(comoSePago(pago)).toBe("Visa crédito, 3 cuotas sin interés");
    expect(comoSePago({ ...pago, cuotas: 6, sinInteres: false })).toBe(
      "Visa crédito, 6 cuotas con interés",
    );
    expect(
      comoSePago({
        ...pago,
        marca: "debvisa",
        tipoDeTarjeta: "debit_card",
        cuotas: 1,
      }),
    ).toBe("Visa Débito, un pago");
    expect(comoSePago({ ...pago, tipo: "BILLETERA", marca: null })).toBe(
      "Mercado Pago",
    );
    expect(comoSePago({ ...pago, estado: "RECHAZADO" })).toBeNull();
  });

  it("nombra a MODO y la tarjeta que se eligió ahí", () => {
    const modo = { ...pago, tipo: "MODO", proveedor: "MODO", cuotas: 1 };
    expect(comoSePago({ ...modo, marca: null })).toBe("MODO");
    expect(comoSePago({ ...modo, marca: "VISA" })).toBe(
      "MODO, Visa crédito, un pago",
    );
    expect(nombreDeQuienCobra("MODO")).toBe("MODO");
  });

  it("manda a revisar donde se cobró", () => {
    expect(ayudaDelCobro("REVISAR", "MERCADO_PAGO")).toMatch(
      /tu cuenta de Mercado Pago/,
    );
    expect(ayudaDelCobro("REVISAR", "MODO")).toMatch(
      /informó MODO .* liquidaciones de tu procesador/,
    );
  });

  it("separa el estado del pago del estado del pedido", () => {
    expect(etiquetaDelCobro("ESPERANDO_PAGO")?.texto).toBe("Pendiente de pago");
    expect(etiquetaDelCobro("PAGADO")?.texto).toBe("Pagado online");
    expect(etiquetaDelCobro("REVISAR")?.texto).toBe("Requiere revisión");
    expect(etiquetaDelCobro("DEVUELTO")?.texto).toBe("Devuelto");
    expect(etiquetaDelCobro(null)).toBeNull();
  });
});
