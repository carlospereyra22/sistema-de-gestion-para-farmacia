import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type {
  SaleFiscalCapabilities,
  SaleFiscalOptions,
} from "@gestion/contracts";
import { usaElIvaDeHoy } from "./lib/enviar-a-arca";
import type { ClienteAFacturar } from "./lib/sale-fiscal-options";
import { ReceptorDeLaFactura } from "./receptor-de-la-factura";

const empresa: SaleFiscalCapabilities = {
  environment: "PRODUCTION",
  voucherTypes: [{ code: 1, label: "Factura A" }],
  emisor: { condicionIva: "REGISTERED", aConRetencion: false },
  point: 3,
  reason: null,
};
const cliente: ClienteAFacturar = {
  id: "c1",
  name: "Pérez",
  billingName: "Pérez SRL",
  billingVatCondition: "Responsable inscripto",
  billingTaxId: "30111111118",
  billingAddress: "Belgrano 1120",
  billingCity: "Posadas",
};
const ver = (
  value: SaleFiscalOptions,
  tipo: number | undefined,
  datos: {
    cliente?: ClienteAFacturar;
    capabilities?: SaleFiscalCapabilities | null;
  } = {},
) =>
  renderToStaticMarkup(
    <ReceptorDeLaFactura
      value={value}
      tipo={tipo}
      cliente={cliente}
      capabilities={empresa}
      onChange={() => undefined}
      {...datos}
    />,
  );

it("a nombre del cliente muestra sus datos y la factura que sale", () => {
  const html = ver({ recipient: "CUSTOMER" }, 1);
  expect(html).toContain("Pérez SRL");
  expect(html).toContain(
    "Responsable inscripto · CUIT 30-11111111-8 · Belgrano 1120, Posadas",
  );
  expect(html).toContain("Sale Factura A, punto 00003");
  expect(html).not.toContain('role="alert"');
  expect(html).not.toContain("Consumidor final sin identificar");
  // La letra no se elige.
  expect(html).not.toContain("<select");
});

it("avisa si al cliente le falta el CUIT", () => {
  const html = ver({ recipient: "CUSTOMER" }, 1, {
    cliente: { ...cliente, billingTaxId: null },
  });
  expect(html).toContain('role="alert"');
  expect(html).toContain("le falta el CUIT");
});

it("la A lleva el domicilio del cliente: si falta, lo dice", () => {
  const sinDomicilio = {
    cliente: { ...cliente, billingAddress: null, billingCity: null },
  };
  const falta = "La Factura A lleva el domicilio del cliente";
  expect(ver({ recipient: "CUSTOMER" }, 1, sinDomicilio)).toContain(falta);
  expect(ver({ recipient: "CUSTOMER" }, 11, sinDomicilio)).not.toContain(falta);
});

it("a consumidor final ofrece identificarlo", () => {
  const html = ver({ recipient: "FINAL_CONSUMER" }, 6);
  expect(html).toContain("Consumidor final sin identificar");
  expect(html).toContain("Sale Factura B, punto 00003");
});

it("en las pruebas dice que no tiene validez, y sin datos no anuncia una letra", () => {
  expect(
    ver({ recipient: "FINAL_CONSUMER" }, 6, {
      capabilities: { ...empresa, environment: "HOMOLOGATION" },
    }),
  ).toContain("Es de prueba: no tiene validez fiscal.");
  expect(
    ver({ recipient: "FINAL_CONSUMER" }, undefined, { capabilities: null }),
  ).not.toContain("Sale Factura");
});

it("sólo avisa del IVA de hoy si la factura lo lleva y la venta no lo guardó", () => {
  const venta = (vatRate: "IVA_21" | null) => ({
    items: [{ id: "i1", productId: "p1", quantity: 1, vatRate }],
  });
  expect(usaElIvaDeHoy(venta(null), 6)).toBe(true);
  expect(usaElIvaDeHoy(venta(null), 11)).toBe(false);
  expect(usaElIvaDeHoy(venta("IVA_21"), 6)).toBe(false);
});
