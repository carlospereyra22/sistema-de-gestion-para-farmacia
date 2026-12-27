import { describe, expect, it } from "vitest";
import type { CatalogProduct, StockLot } from "./api";
import {
  origenDelPrecio,
  precioFraccionado,
  presentacionNueva,
  recargoCombinado,
  recargoEnBps,
  seAbreEnUnidades,
  splitSummary,
  splitTarget,
  splitTargetOptions,
  splittableLots,
  unidadesDeLaCaja,
} from "./split-boxes";

const lot = (id: string, productId: string, sellableQuantity: number) =>
  ({
    id,
    productId,
    sellableQuantity,
    number: id,
    expiresAt: null,
  }) as StockLot;

describe("abrir cajas: vista previa", () => {
  it("ofrece sólo lotes vendibles de la caja", () => {
    expect(
      splittableLots(
        [lot("a", "x100", 3), lot("b", "x100", 0), lot("c", "x10", 5)],
        "x100",
      ).map((l) => l.id),
    ).toEqual(["a"]);
  });

  it("encuentra el producto en el que se abre", () => {
    const x10 = { id: "x10", name: "Buscapina x10" } as CatalogProduct;
    expect(
      splitTarget({ splitTargetProductId: "x10", splitFactor: 10 }, [x10]),
    ).toEqual({ target: x10, factor: 10 });
    expect(
      splitTarget({ splitTargetProductId: null, splitFactor: null }, [x10]),
    ).toBeNull();
    expect(
      splitTarget({ splitTargetProductId: "otro", splitFactor: 10 }, [x10]),
    ).toBeNull();
  });

  it("resume la apertura con lote y vencimiento", () => {
    expect(
      splitSummary(
        "Buscapina x100",
        "Buscapina x10",
        { number: "L1", expiresAt: "2027-05-31" },
        2,
        10,
      ),
    ).toBe(
      "2 cajas de Buscapina x100 (lote L1, vence 05/2027) → +20 Buscapina x10, mismo lote y vencimiento.",
    );
    expect(
      splitSummary("A", "B", { number: "L", expiresAt: null }, 1, 10),
    ).toContain("1 caja de A (lote L, sin vencimiento)");
  });
});

describe("abrir cajas: en qué presentación", () => {
  const p = (id: string, presentation: string, extra = {}) =>
    ({
      id,
      name: "BUSCAPINA DUO",
      presentation,
      laboratory: { id: "op", name: "Opella" },
      active: true,
      ...extra,
    }) as CatalogProduct;
  it("ofrece primero el vínculo y después las otras presentaciones", () => {
    const x10 = p("x10", "blíster comp.rec.x 10");
    const x20 = p("x20", "comp.rec.x 20");
    const caja = p("x100", "comp.rec.x 100", {
      splitTargetProductId: "x10",
      splitFactor: 10,
    });
    expect(splitTargetOptions(caja, [caja, x20, x10])).toEqual([
      { id: "x10", label: "BUSCAPINA DUO · blíster comp.rec.x 10", factor: 10 },
      { id: "x20", label: "BUSCAPINA DUO · comp.rec.x 20", factor: 5 },
    ]);
  });
});

describe("presentación nueva al abrir desde Ventas (SISTEMA-137)", () => {
  const caja = (presentation: string | null, name = "ACTRON") =>
    ({
      name,
      presentation,
      prices: [{ amountMinor: "800000" }],
      externalReferenceSource: null,
      externalReferenceName: null,
      externalReferencePriceMinor: null,
    }) as CatalogProduct;
  it("lee cuántas trae la caja", () => {
    expect(unidadesDeLaCaja("cáps.gelat.blanda x 20")).toBe(20);
    expect(unidadesDeLaCaja("comp.rec. x 10 x 3")).toBe(3);
    expect(unidadesDeLaCaja("jarabe")).toBeNull();
    expect(unidadesDeLaCaja(null)).toBeNull();
  });
  it("propone blíster x 10 o unidad", () => {
    expect(presentacionNueva(caja("cáps. x 20"), "BLISTER")).toEqual({
      factor: 2,
      presentation: "blíster x 10",
    });
    expect(presentacionNueva(caja("cáps. x 20"), "UNIT")).toEqual({
      factor: 20,
      presentation: "unidad",
    });
    expect(presentacionNueva(caja("comp. x 30"), "BLISTER", 2)).toEqual({
      factor: 2,
      presentation: "blíster x 15",
    });
    // Sin número en la presentación lo dice el nombre; si no, se escribe.
    expect(presentacionNueva(caja(null, "Ibu x 20"), "UNIT").factor).toBe(20);
    expect(presentacionNueva(caja("jarabe"), "BLISTER")).toEqual({
      factor: null,
      presentation: "blíster",
    });
  });
  it("reparte sobre la referencia automática o el precio de hoy", () => {
    const conReferencia = {
      ...caja("x 20"),
      externalReferenceSource: "official",
      externalReferenceName: "ACTRON",
      externalReferencePriceMinor: "860900",
    } as CatalogProduct;
    expect(origenDelPrecio(conReferencia)).toMatchObject({
      conReferencia: true,
      base: 860900n,
      divisor: 1,
      markupBps: 0,
    });
    expect(origenDelPrecio({ ...conReferencia, priceManual: true }).base).toBe(
      800000n,
    );
    expect(origenDelPrecio(caja("x 20")).base).toBe(800000n);
    // Con aumento sobre el PVP (SISTEMA-205), como la API.
    expect(
      origenDelPrecio({
        ...conReferencia,
        aumentoPrecioMinor: "110000",
        aumentoPvpMinor: "100000",
      }),
    ).toMatchObject({ conReferencia: true, base: 860900n, markupBps: 1000 });
    expect(
      origenDelPrecio({
        ...conReferencia,
        aumentoPrecioMinor: "90000",
        aumentoPvpMinor: "100000",
      }),
    ).toMatchObject({ conReferencia: false, base: 800000n, markupBps: 0 });
  });
  it("un blíster fraccionado se abre en unidades sobre la misma base", () => {
    const blister = {
      ...caja("blíster x 10"),
      externalReferenceSource: "official",
      externalReferenceName: "SERTAL",
      externalReferencePriceMinor: "1930300",
      priceDivisor: 2,
      priceMarkupBps: 1000,
      prices: [{ amountMinor: "1061665" }],
    } as CatalogProduct;
    const origen = origenDelPrecio(blister);
    expect(origen).toMatchObject({
      base: 1930300n,
      divisor: 2,
      markupBps: 1000,
    });
    // ÷ 10 unidades, sin recargo propio: el blíster repartido.
    expect(precioFraccionado(origen.base, 20, origen.markupBps)).toBe(106167n);
    expect(
      precioFraccionado(origen.base, 20, recargoCombinado(1000, 500)),
    ).toBe(111475n);
  });
  it("recargo en % o en $, con el redondeo de la API", () => {
    expect(precioFraccionado(800000n, 2, 0)).toBe(400000n);
    expect(precioFraccionado(800000n, 2, 1000)).toBe(440000n);
    expect(recargoEnBps("%", 1000, 400000n)).toBe(1000);
    // $ 500 más por blíster sobre $ 4.000 = 12,5 %.
    expect(recargoEnBps("$", 50000, 400000n)).toBe(1250);
    expect(precioFraccionado(800000n, 2, 1250)).toBe(450000n);
    expect(recargoCombinado(1000, 500)).toBe(1550);
  });
});

it("sólo se abre en unidades lo que dice cuántas trae (SISTEMA-137)", () => {
  const p = (name: string, presentation: string | null) =>
    ({ name, presentation }) as CatalogProduct;
  expect(seAbreEnUnidades(p("Actron", "cáps.gelat.blanda x 20"))).toBe(true);
  expect(seAbreEnUnidades(p("Sertal", "blíster x 10"))).toBe(true);
  expect(seAbreEnUnidades(p("Ibuprofeno x 30", null))).toBe(true);
  expect(seAbreEnUnidades(p("Acondicionador Tresemme x500ml", "500 ml"))).toBe(
    false,
  );
  expect(seAbreEnUnidades(p("Jarabe", "fco. 120 ml"))).toBe(false);
  // Un jarabe o una crema «x 100 ml» no traen cien unidades (SISTEMA-211).
  for (const medida of [
    "susp.oral x 100 ml",
    "0.3% gel x 30 g",
    "labial x 3.5 g",
    "aer.x 200 dosis",
    "crema x 50 gr",
  ])
    expect(seAbreEnUnidades(p("ACTRON PEDIATRICO 4%", medida))).toBe(false);
  expect(unidadesDeLaCaja("a.beb.x 10 x 5 ml")).toBe(10);
});
