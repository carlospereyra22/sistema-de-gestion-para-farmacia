import { describe, expect, it } from "vitest";
import { FacturaDePrueba } from "./factura-de-prueba";
import type { FiscalTrial } from "./lib/api";
import {
  contextoDeEjemplo,
  dibujar,
  sucursalDeEjemplo,
  vinculoDeEjemplo,
} from "./lib/vinculo-de-ejemplo";

const prueba = (cambios: Partial<FiscalTrial> = {}): FiscalTrial => ({
  id: "p1",
  requestId: "r1",
  point: 1,
  voucherType: 11,
  number: 7,
  date: "20261226",
  totalMinor: 10000,
  status: "AUTHORIZED",
  cae: "12345678901234",
  caeExpires: "20270105",
  detail: null,
  issuer: {
    legalName: "Farmacia Norte SRL",
    cuit: "30711111118",
    vatCondition: "MONOTAX",
    address: "",
    city: "",
    province: "",
    postalCode: "",
    grossIncomeId: "",
    activityStart: "",
  },
  ...cambios,
});
const pantalla = (
  pruebas: FiscalTrial[] | undefined,
  sucursales = [sucursalDeEjemplo({ punto: 1 })],
) =>
  dibujar(
    <FacturaDePrueba
      {...contextoDeEjemplo(
        vinculoDeEjemplo({
          ambiente: "HOMOLOGATION",
          sucursales,
          prueba: { autorizada: false, ultima: null },
        }),
      )}
    />,
    { leido: pruebas ? { "facturas-de-prueba": pruebas } : {} },
  );
const emitir = (html: string) =>
  html
    .split("<button")
    .find((parte) => parte.includes(">Hacer una factura de prueba<"))!;

describe("factura de prueba (SISTEMA-207)", () => {
  it("con una sucursal ya se puede hacer", () => {
    const html = pantalla([]);
    expect(html).toContain("No tiene validez fiscal");
    expect(emitir(html)).not.toContain("disabled=");
  });

  it("no deja hacerla sin saber si quedó otra sin confirmar", () => {
    expect(emitir(pantalla(undefined))).toContain('disabled=""');
    const html = pantalla([
      prueba({ status: "UNCERTAIN", number: 8, detail: "ARCA no respondió." }),
    ]);
    expect(html).toContain("Hay una prueba sin confirmar");
    expect(html).toContain("Consultar en ARCA");
    expect(html).toContain("ARCA no respondió.");
    expect(emitir(html)).toContain('disabled=""');
  });

  it("con varias sucursales hay que elegir cuál", () => {
    const html = pantalla(
      [],
      [
        sucursalDeEjemplo({ punto: 1 }),
        sucursalDeEjemplo({ id: "norte", nombre: "Norte", punto: 2 }),
        sucursalDeEjemplo({ id: "sur", nombre: "Sur" }),
      ],
    );
    expect(html).toContain("Elegí una sucursal");
    expect(emitir(html)).toContain('disabled=""');
  });

  it("muestra las hechas con su número, su importe y cómo salieron", () => {
    const html = pantalla([
      prueba(),
      prueba({
        id: "p2",
        status: "REJECTED",
        number: null,
        detail: "El punto de venta no existe.",
      }),
    ]);
    expect(html).toContain("Factura C 00001-00000007");
    expect(html).toContain("26/12/2026");
    expect(html).toContain("100,00");
    expect(html).toContain("Autorizada");
    expect(html).toContain("Factura C del punto 00001");
    expect(html).toContain("El punto de venta no existe.");
  });
});
