import { describe, expect, it } from "vitest";
import type { SaleFiscalCapabilities } from "@gestion/contracts";
import {
  defaultSaleFiscalOptions,
  facturaQueSale,
  faltaDelCliente,
  opcionesParaEnviar,
  opcionesPropuestas,
  resumenDeLaFactura,
  type ClienteAFacturar,
} from "./sale-fiscal-options";

const empresa = (
  condicionIva: string,
  aConRetencion = false,
): SaleFiscalCapabilities => ({
  environment: "PRODUCTION",
  voucherTypes: [{ code: 1, label: "Factura" }],
  emisor: { condicionIva, aConRetencion },
  point: 3,
  reason: null,
});
const inscripta = empresa("REGISTERED");
const monotributo = empresa("MONOTAX");
const cliente = (datos: Partial<ClienteAFacturar> = {}): ClienteAFacturar => ({
  id: "c1",
  name: "Pérez SRL",
  billingVatCondition: "Responsable inscripto",
  billingTaxId: "30111111118",
  ...datos,
});
const alCliente = { recipient: "CUSTOMER" } as const;

describe("qué factura sale", () => {
  it.each([
    ["Responsable inscripto", 1],
    ["Monotributista", 1],
    ["Exento", 6],
    ["Consumidor final", 6],
    [null, 6],
  ])("la inscripta a un cliente «%s» le hace la %i", (condicion, tipo) => {
    expect(
      facturaQueSale(
        inscripta,
        alCliente,
        cliente({ billingVatCondition: condicion }),
      ),
    ).toBe(tipo);
  });
  it("a consumidor final hace B aunque la venta tenga un cliente inscripto", () => {
    expect(facturaQueSale(inscripta, defaultSaleFiscalOptions, cliente())).toBe(
      6,
    );
  });
  it("con retención, la A es la 51", () => {
    expect(
      facturaQueSale(empresa("REGISTERED", true), alCliente, cliente()),
    ).toBe(51);
  });
  it.each(["MONOTAX", "EXEMPT"])("%s hace siempre C", (condicion) => {
    expect(facturaQueSale(empresa(condicion), alCliente, cliente())).toBe(11);
    expect(facturaQueSale(empresa(condicion), defaultSaleFiscalOptions)).toBe(
      11,
    );
  });
  it("sin poder facturar no anuncia ninguna", () => {
    expect(facturaQueSale(null, defaultSaleFiscalOptions)).toBeUndefined();
    expect(
      facturaQueSale(
        { environment: "PRODUCTION", voucherTypes: [], reason: "Pausada" },
        defaultSaleFiscalOptions,
      ),
    ).toBeUndefined();
  });
});

describe("a quién se propone facturar", () => {
  it("la inscripta, al cliente con CUIT que no es consumidor final", () => {
    expect(opcionesPropuestas(inscripta, cliente())).toEqual(alCliente);
  });
  it.each([
    ["sin cliente", undefined],
    ["sin CUIT", cliente({ billingTaxId: null })],
    ["consumidor final", cliente({ billingVatCondition: "Consumidor final" })],
    ["sin condición cargada", cliente({ billingVatCondition: null })],
  ])("la inscripta, a consumidor final: %s", (_caso, quien) => {
    expect(opcionesPropuestas(inscripta, quien)).toEqual(
      defaultSaleFiscalOptions,
    );
  });
  it("la monotributista, a consumidor final como siempre", () => {
    expect(opcionesPropuestas(monotributo, cliente())).toEqual(
      defaultSaleFiscalOptions,
    );
  });
});

it("avisa si al cliente le falta el CUIT, menos a un consumidor final", () => {
  expect(faltaDelCliente(cliente())).toBeNull();
  expect(faltaDelCliente(cliente({ billingTaxId: "" }))).toContain("CUIT");
  // Con el CUIT en el documento también alcanza, como en el servidor.
  expect(
    faltaDelCliente(cliente({ billingTaxId: null, document: "30-11111111-8" })),
  ).toBeNull();
  expect(
    faltaDelCliente(
      cliente({ billingVatCondition: "Consumidor final", billingTaxId: null }),
    ),
  ).toBeNull();
});

it("dice qué factura sale, a nombre de quién y de qué punto", () => {
  expect(resumenDeLaFactura(inscripta, alCliente, 1, cliente())).toBe(
    "Factura A a Pérez SRL, punto 00003",
  );
  expect(resumenDeLaFactura(monotributo, defaultSaleFiscalOptions, 11)).toBe(
    "Factura C a consumidor final, punto 00003",
  );
  expect(
    resumenDeLaFactura(null, defaultSaleFiscalOptions, undefined),
  ).toBeUndefined();
});

it("manda la factura que se vio y limpia lo escrito", () => {
  expect(
    opcionesParaEnviar(
      {
        recipient: "FINAL_CONSUMER",
        consumerName: "  Ana  ",
        consumerDocument: "",
      },
      6,
    ),
  ).toEqual({
    recipient: "FINAL_CONSUMER",
    voucherType: 6,
    consumerName: "Ana",
    consumerDocument: undefined,
  });
  // Con los datos del cliente no van los de un consumidor final.
  expect(
    opcionesParaEnviar({ recipient: "CUSTOMER", consumerName: "Ana" }, 1),
  ).toEqual({ recipient: "CUSTOMER", voucherType: 1 });
});
