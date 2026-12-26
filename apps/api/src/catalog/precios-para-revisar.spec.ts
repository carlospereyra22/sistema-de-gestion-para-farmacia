import {
  precioAlMantenerMargen,
  precioAutomatico,
  proporcional,
  seCalculaDesdeLaBase,
} from "./precios-para-revisar";
import { padronAtrasado } from "./precios-para-revisar.service";

const vinculado = {
  externalReferenceSource: "official",
  externalReferenceName: "IBUPROFENO",
  priceManual: false,
  priceDivisor: null,
  aumentoPvpMinor: null,
  saleUnit: "BOX",
};
const sinVinculo = {
  externalReferenceSource: null,
  externalReferenceName: null,
  priceManual: false,
  priceDivisor: null,
  aumentoPvpMinor: null,
  saleUnit: "UNIT",
};

describe("precios para revisar (SISTEMA-161)", () => {
  it("el medicamento vinculado con precio automático sigue al PVP y no entra", () => {
    expect(precioAutomatico(vinculado)).toBe(true);
    expect(
      precioAutomatico({ ...vinculado, saleUnit: "BLISTER", priceDivisor: 10 }),
    ).toBe(true);
    // Por unidad, con su aumento sobre el PVP (SISTEMA-205).
    expect(
      precioAutomatico({
        ...vinculado,
        saleUnit: "UNIT",
        aumentoPvpMinor: 1n,
      }),
    ).toBe(true);
  });

  it("entran los sin vínculo, los vinculados a mano y el blíster sin fraccionar", () => {
    expect(precioAutomatico(sinVinculo)).toBe(false);
    expect(precioAutomatico({ ...vinculado, priceManual: true })).toBe(false);
    expect(precioAutomatico({ ...vinculado, saleUnit: "BLISTER" })).toBe(false);
  });

  it("un vinculado a una fuente que ya no se actualiza avisa y no se calcula desde la caja (SISTEMA-165)", () => {
    const congelado = {
      ...vinculado,
      externalReferenceSource: "preciosderemedios",
    };
    expect(precioAutomatico(congelado)).toBe(false);
    expect(seCalculaDesdeLaBase({ ...congelado, priceDivisor: 10 })).toBe(
      false,
    );
  });

  it("el padrón se da por atrasado después de 26 horas", () => {
    const ultima = new Date("2026-12-18T12:00:00Z");
    expect(padronAtrasado(ultima, new Date("2026-12-19T13:59:00Z"))).toBe(
      false,
    );
    expect(padronAtrasado(ultima, new Date("2026-12-19T14:01:00Z"))).toBe(true);
  });

  it("mantener el margen sube el precio el mismo % que el costo, al centavo", () => {
    // Champú de la foto: costo 11.390 → 12.529 (+10 %), precio 16.750 → 18.425.
    expect(proporcional(1675000n, 1139000n, 1252900n)).toBe(1842500n);
    expect(proporcional(1000n, 300n, 400n)).toBe(1333n);
  });

  it("sin costo anterior deja el precio igual", () => {
    expect(proporcional(1000n, 0n, 500n)).toBe(1000n);
  });

  it("el precio común se mueve; sin precio de venta no hay propuesta", () => {
    const comun = {
      priceDivisor: null,
      priceMarkupBps: 0,
      priceBaseMinor: null,
      priceManual: false,
    };
    expect(precioAlMantenerMargen(comun, 2000n, 1000n, 1100n)).toEqual({
      precio: 2200n,
      base: null,
    });
    expect(precioAlMantenerMargen(comun, null, 1000n, 1100n)).toBeNull();
  });

  it("el fraccionado mueve la base y recalcula el precio", () => {
    const blister = {
      priceDivisor: 10,
      priceMarkupBps: 1000,
      priceBaseMinor: 10000n,
      priceManual: false,
    };
    expect(seCalculaDesdeLaBase(blister)).toBe(true);
    // Base 100 → 120 (+20 %); ÷ 10 + 10 % = 13,20.
    expect(precioAlMantenerMargen(blister, 1100n, 1000n, 1200n)).toEqual({
      precio: 1320n,
      base: 12000n,
    });
    expect(
      precioAlMantenerMargen(
        { ...blister, priceBaseMinor: null },
        1100n,
        1000n,
        1200n,
      ),
    ).toBeNull();
  });

  it("un fraccionado con precio a mano se mueve como un precio común", () => {
    const aMano = {
      priceDivisor: 10,
      priceMarkupBps: 0,
      priceBaseMinor: 10000n,
      priceManual: true,
    };
    expect(seCalculaDesdeLaBase(aMano)).toBe(false);
    expect(precioAlMantenerMargen(aMano, 1500n, 1000n, 1100n)).toEqual({
      precio: 1650n,
      base: null,
    });
  });
});
