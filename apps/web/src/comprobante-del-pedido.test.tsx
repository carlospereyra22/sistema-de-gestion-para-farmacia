import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { FacturacionDelPedido } from "@gestion/contracts";
import { ComprobanteDelPedido } from "./comprobante-del-pedido";
import {
  avisoDeEntrega,
  type ComprobanteElegido,
} from "./lib/use-comprobante-del-pedido";

const datos: FacturacionDelPedido = {
  capabilities: {
    environment: "PRODUCTION",
    voucherTypes: [{ code: 1, label: "Factura A" }],
    emisor: { condicionIva: "REGISTERED", aConRetencion: false },
    point: 3,
    reason: null,
  },
  cliente: {
    id: "c1",
    name: "Pérez",
    document: null,
    billingName: "Pérez SRL",
    billingTaxId: "30111111118",
    billingVatCondition: "Responsable inscripto",
    billingAddress: "Belgrano 1120",
    billingCity: "Posadas",
    billingProvince: "Misiones",
  },
  esperaCaja: true,
};
const ver = (cambios: Partial<ComprobanteElegido> = {}, sinCobro = false) =>
  renderToStaticMarkup(
    <ComprobanteDelPedido
      disabled={false}
      sinCobro={sinCobro}
      comprobante={{
        datos,
        tipo: "INVOICE",
        factura: {
          opciones: { recipient: "CUSTOMER" },
          tipo: 1,
          paraEnviar: () => ({ recipient: "CUSTOMER", voucherType: 1 }),
          elegir: () => undefined,
          reiniciar: () => undefined,
          alFallar: () => undefined,
        },
        elegir: () => undefined,
        releer: () => undefined,
        paraEnviar: () => undefined,
        ...cambios,
      }}
    />,
  );

it("si la empresa no factura, no pregunta nada", () => {
  expect(ver({ datos: undefined })).toBe("");
});

it("con factura dice cuál sale y que espera la caja, salvo que no se cobre", () => {
  expect(ver()).toContain("Factura A a Pérez SRL, punto 00003");
  expect(ver()).toContain("Se emite cuando el cobro entre a una caja");
  expect(ver({}, true)).not.toContain("entre a una caja");
});

it("al terminar de entregar con factura dice dónde verla", () => {
  expect(
    avisoDeEntrega({
      environment: "PRODUCTION",
      options: { recipient: "CUSTOMER" },
    }),
  ).toContain("historial de ventas");
  expect(avisoDeEntrega()).toBe("Pedido entregado.");
});

it("con comprobante interno recuerda que se puede facturar después", () => {
  const html = ver({ tipo: "INTERNAL" });
  expect(html).toContain("No va a ARCA");
  expect(html).not.toContain("Factura A a");
});
