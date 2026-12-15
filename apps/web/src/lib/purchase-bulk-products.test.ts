import { describe, expect, it, vi } from "vitest";
import type { MedicineReference } from "./api";
import {
  blisterInput,
  blisteresDeLaFactura,
  bulkProductInput,
  presentacionDelBlister,
  productoAManoInput,
  bulkReference,
  createRows,
  esCodigoDeBarras,
  pendingProductRows,
} from "./purchase-bulk-products";
import type { ImportRow } from "./purchase-excel";

const reference: MedicineReference = {
  source: "preciosderemedios",
  name: "NOVALGINA",
  presentation: "comp.x 30",
  laboratory: "Opella Healthcare Arg.",
  activeIngredient: "dipirona",
  barcode: "7798389330162",
  troquel: "",
  priceMinor: 2000000,
  pamiPriceMinor: null,
  updatedAt: null,
  saleType: "Venta Libre",
  prescriptionRequired: false,
};
const row = (overrides: Partial<ImportRow> = {}): ImportRow => ({
  rowNumber: 1,
  name: "NOVALGINA COMPR. X30",
  code: "7798389330162",
  quantity: "2",
  cost: "19497.93",
  productId: null,
  matchedBy: null,
  issue: "Elegí un producto",
  ...overrides,
});

describe("renglones para crear", () => {
  it("toma solo los que tienen cantidad y no tienen producto", () => {
    const rows = [
      row(),
      row({ rowNumber: 2, productId: "ya" }),
      row({ rowNumber: 3, quantity: "" }),
      row({ rowNumber: 4 }),
    ];
    expect(
      pendingProductRows(rows, { 4: "vinculado" }).map((r) => r.rowNumber),
    ).toEqual([1]);
  });
});

describe("referencia para crear", () => {
  it("usa la única coincidencia", () => {
    expect(bulkReference([reference]).name).toBe("NOVALGINA");
  });

  it("explica por qué no se puede crear", () => {
    expect(() => bulkReference([])).toThrow("No está en la base");
    expect(() => bulkReference([reference, reference])).toThrow("varios");
    expect(() => bulkReference([{ ...reference, priceMinor: null }])).toThrow(
      "no informa precio",
    );
  });
});

describe("datos del producto", () => {
  const options = {
    categories: [{ id: "med", name: "Medicamentos" }],
    laboratories: [{ id: "lab", name: "Opella Healthcare Arg." }],
  };
  const withPrice = bulkReference([reference]);

  it("completa como Nuevo producto y conserva el código del renglón", () => {
    expect(bulkProductInput("07798389330162", withPrice, options)).toEqual(
      expect.objectContaining({
        name: "NOVALGINA",
        barcode: "07798389330162",
        isMedication: true,
        saleUnit: "BOX",
        priceMinor: 2000000,
        categoryId: "med",
        laboratoryId: "lab",
        laboratoryName: undefined,
        externalReferenceSource: "preciosderemedios",
        externalReferenceBarcode: "7798389330162",
        externalReferencePriceMinor: 2000000,
      }),
    );
  });

  it("guarda el costo de la factura como costo a mano", () => {
    expect(
      bulkProductInput("1", withPrice, options, "10830.50").manualCostMinor,
    ).toBe(1083050);
    expect(bulkProductInput("1", withPrice, options)).not.toHaveProperty(
      "manualCostMinor",
    );
  });

  it("un laboratorio nuevo se manda por nombre", () => {
    expect(
      bulkProductInput("1", withPrice, { ...options, laboratories: [] }),
    ).toEqual(
      expect.objectContaining({
        laboratoryId: undefined,
        laboratoryName: "Opella Healthcare Arg.",
      }),
    );
  });
});

describe("creación de a uno", () => {
  it("un renglón que falla no frena a los demás", async () => {
    const onProgress = vi.fn();
    const create = vi
      .fn()
      .mockResolvedValueOnce("uno")
      .mockRejectedValueOnce(new Error("El código ya existe."))
      .mockResolvedValueOnce("tres");
    const result = await createRows(
      [
        row({ rowNumber: 1 }),
        row({ rowNumber: 2, name: "REFENAX", code: "7790001000011" }),
        row({ rowNumber: 3, code: "7790001000028" }),
      ],
      create,
      onProgress,
    );
    expect(result.created).toEqual([
      { rowNumber: 1, productId: "uno" },
      { rowNumber: 3, productId: "tres" },
    ]);
    expect(result.failed).toEqual([
      { rowNumber: 2, name: "REFENAX", reason: "El código ya existe." },
    ]);
    expect(onProgress).toHaveBeenLastCalledWith(3);
  });

  it("crea una sola vez los renglones con el mismo código", async () => {
    const onProgress = vi.fn();
    const create = vi.fn().mockResolvedValue("tafirol");
    const result = await createRows(
      [
        row({ rowNumber: 8, code: "7798140257691" }),
        row({ rowNumber: 9, code: "07798140257691" }),
      ],
      create,
      onProgress,
    );
    expect(create).toHaveBeenCalledTimes(1);
    expect(result.created).toEqual([
      { rowNumber: 8, productId: "tafirol" },
      { rowNumber: 9, productId: "tafirol" },
    ]);
    expect(result.failed).toEqual([]);
    expect(onProgress).toHaveBeenLastCalledWith(1);
  });

  it("si no se puede crear, avisa en cada renglón de ese código", async () => {
    const create = vi.fn().mockRejectedValue(new Error("No está en la base."));
    const result = await createRows(
      [row({ rowNumber: 8 }), row({ rowNumber: 9 })],
      create,
      vi.fn(),
    );
    expect(create).toHaveBeenCalledTimes(1);
    expect(result.failed.map((item) => item.rowNumber)).toEqual([8, 9]);
  });

  it("un renglón sin código de barras ni base falla sin consultar", async () => {
    const create = vi.fn();
    // "0101418" es el código interno de la droguería, no uno de barras.
    for (const code of [" ", "0101418"]) {
      const result = await createRows([row({ code })], create, () => {});
      expect(result.failed[0]?.reason).toContain(
        "No tiene código de barras ni está en la base de medicamentos: poné el precio",
      );
    }
    expect(create).not.toHaveBeenCalled();
  });

  it("con el medicamento de la base elegido, lo crea aunque no tenga código de barras (SISTEMA-157)", async () => {
    const create = vi.fn().mockResolvedValue("p1");
    const result = await createRows(
      [
        {
          ...row({ code: "0101418" }),
          referencia: { ...reference, priceMinor: 2000000 },
          precioMinor: 1800000,
        },
      ],
      create,
      () => {},
    );
    expect(result.created).toEqual([{ rowNumber: 1, productId: "p1" }]);
    expect(create.mock.calls[0]?.[0].precioMinor).toBe(1800000);
  });
});

describe("blísteres de la factura (SISTEMA-157)", () => {
  const fabamox = {
    ...reference,
    name: "FABAMOX",
    presentation: "500 mg comp.x 80",
    priceMinor: 10141900,
  };
  const opciones = { categories: [], laboratories: [] };

  it("lee cuántos blísteres trae la caja", () => {
    expect(
      blisteresDeLaFactura("AMOXICILINA 500MG X 80COMP (X10BLIST) -SAVANT."),
    ).toBe(10);
    expect(blisteresDeLaFactura("AMOXICILINA 500MG X 80COMP")).toBeNull();
  });

  it("80 comprimidos en 10 blísteres son blísteres de 8", () => {
    expect(presentacionDelBlister(fabamox, 10)).toBe("blíster x 8");
    expect(presentacionDelBlister(fabamox, 7)).toBe("blíster");
  });

  it("con el PVP, el blíster sigue a la referencia dividida", () => {
    const blister = blisterInput(fabamox, 10, opciones);
    expect(blister).toMatchObject({
      saleUnit: "BLISTER",
      presentation: "blíster x 8",
      priceDivisor: 10,
      externalReferencePriceMinor: 10141900,
    });
    expect(blister).not.toHaveProperty("priceBaseMinor");
  });

  it("con precio a mano, la caja queda a mano y el blíster parte de ese precio", () => {
    expect(
      bulkProductInput("7798032936659", fabamox, opciones, "", 9000000),
    ).toMatchObject({
      priceMinor: 9000000,
      priceManual: true,
      externalReferencePriceMinor: 10141900,
    });
    const blister = blisterInput(fabamox, 10, opciones, 9000000);
    expect(blister).toMatchObject({
      priceBaseMinor: 9000000,
      priceDivisor: 10,
    });
    expect(blister).not.toHaveProperty("externalReferenceName");
  });
});

describe("crear a mano con el precio escrito (SISTEMA-157)", () => {
  it("sin código de barras ni base, se crea con el precio, código interno y costo", () => {
    expect(
      productoAManoInput(
        { name: "DICLOFENAC 100 MG  X 15 CAPS- VENT 3", cost: "842.53" },
        1500000,
      ),
    ).toEqual({
      name: "DICLOFENAC 100 MG X 15 CAPS- VENT 3",
      generateInternalBarcode: true,
      saleUnit: "BOX",
      priceMinor: 1500000,
      manualCostMinor: 84253,
    });
  });

  it("con el precio escrito se crea aunque el código sea interno", async () => {
    const create = vi.fn().mockResolvedValue("p2");
    const result = await createRows(
      [{ ...row({ code: "0103929" }), precioMinor: 1500000 }],
      create,
      () => {},
    );
    expect(result.created).toEqual([{ rowNumber: 1, productId: "p2" }]);
  });
});

describe("código de barras", () => {
  it("distingue el código de barras del código interno del proveedor", () => {
    expect(esCodigoDeBarras("7798389330162")).toBe(true);
    expect(esCodigoDeBarras("77983893")).toBe(true);
    expect(esCodigoDeBarras("0101418")).toBe(false);
    expect(esCodigoDeBarras("AB12345678")).toBe(false);
  });
});
