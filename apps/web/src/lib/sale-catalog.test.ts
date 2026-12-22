import { describe, expect, it } from "vitest";
import {
  filterSaleCatalog,
  filtrarVentaPorTandas,
  nextSaleCatalogSelection,
  saleCategoryOptions,
  saleProductDetail,
} from "./sale-catalog";

const product = (
  id: string,
  name: string,
  extra: Partial<Parameters<typeof saleProductDetail>[0]> = {},
) => ({
  id,
  name,
  activeIngredient: null,
  concentration: null,
  pharmaceuticalForm: null,
  presentation: null,
  barcodes: [],
  category: null,
  ...extra,
});
const gastro = { id: "c1", name: "Gastro" };
const products = [
  product("p1", "Omeprazol 20 mg", {
    activeIngredient: "Omeprazol",
    pharmaceuticalForm: "Cápsulas",
    barcodes: [{ code: "7790001" }],
    category: gastro,
  }),
  product("p2", "Ibuprofeno 400 mg", {
    activeIngredient: "Ibuprofeno",
    category: { id: "c2", name: "Analgésicos" },
  }),
  product("p3", "Alcohol en gel"),
];
const stock = (id: string) =>
  id === "p2" ? { available: 0, expired: 16 } : { available: 4, expired: 0 };
const none = { query: "", categoryId: "", inStockOnly: false };

describe("sale catalog", () => {
  it("shows the whole catalog, including products without stock", () => {
    expect(filterSaleCatalog(products, stock, none).map((p) => p.id)).toEqual([
      "p1",
      "p2",
      "p3",
    ]);
  });
  it("searches by name, active ingredient or barcode", () => {
    const ids = (query: string) =>
      filterSaleCatalog(products, stock, { ...none, query }).map((p) => p.id);
    expect(ids("alcohol")).toEqual(["p3"]);
    expect(ids("IBUPRO")).toEqual(["p2"]);
    expect(ids("7790001")).toEqual(["p1"]);
  });

  it("busca también por laboratorio y sin importar las tildes", () => {
    const conLab = [
      product("p4", "Cozaar 50 mg", {
        activeIngredient: "Losartán",
        laboratory: { id: "l1", name: "Organon Arg." },
      }),
      ...products,
    ];
    const ids = (query: string) =>
      filterSaleCatalog(conLab, stock, { ...none, query }).map((p) => p.id);
    expect(ids("losartan")).toEqual(["p4"]);
    expect(ids("organon")).toEqual(["p4"]);
    expect(ids("capsulas")).toEqual([]);
  });
  it("filters by category and sellable stock", () => {
    expect(
      filterSaleCatalog(products, stock, { ...none, categoryId: "c1" }),
    ).toHaveLength(1);
    expect(
      filterSaleCatalog(products, stock, { ...none, inStockOnly: true }).map(
        (p) => p.id,
      ),
    ).toEqual(["p1", "p3"]);
  });
  it("con Genéricos prendido muestra sólo los medicamentos genéricos", () => {
    const conGenerico = [
      product("g1", "Omeprazol genérico", {
        isMedication: true,
        isGeneric: true,
      }),
      ...products,
    ];
    expect(
      filterSaleCatalog(conGenerico, stock, { ...none, genericOnly: true }).map(
        (p) => p.id,
      ),
    ).toEqual(["g1"]);
    expect(filterSaleCatalog(conGenerico, stock, none)).toHaveLength(4);
  });
  it("shows only concentration and presentation, and only for medicines", () => {
    const medicine = product("m", "Amoxicilina", {
      isMedication: true,
      activeIngredient: "Amoxicilina",
      concentration: "500 mg",
      pharmaceuticalForm: "Cápsulas",
      presentation: "Caja x 12",
    });
    expect(saleProductDetail(medicine)).toBe("500 mg · Caja x 12");
    expect(saleProductDetail({ ...medicine, concentration: null })).toBe(
      "Caja x 12",
    );
    // El resto conserva el detalle completo.
    expect(saleProductDetail({ ...medicine, isMedication: false })).toBe(
      "Amoxicilina · 500 mg · Cápsulas · Caja x 12",
    );
    expect(
      saleProductDetail(product("a", "Algodón", { presentation: "100 g" })),
    ).toBe("100 g");
    // Sin marca explícita, la droga indica que es medicamento.
    expect(saleProductDetail({ ...medicine, isMedication: undefined })).toBe(
      "500 mg · Caja x 12",
    );
    expect(saleProductDetail(products[2]!)).toBe("");
  });
  it("lists each category once, sorted, after Todas", () => {
    expect(saleCategoryOptions([...products, products[0]!])).toEqual([
      { value: "", label: "Todas las categorías" },
      { value: "c2", label: "Analgésicos" },
      { value: "c1", label: "Gastro" },
    ]);
  });
  it("moves the selection within bounds", () => {
    const rows = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(nextSaleCatalogSelection(rows, undefined, 1)).toBe("a");
    expect(nextSaleCatalogSelection(rows, undefined, -1)).toBe("c");
    expect(nextSaleCatalogSelection(rows, "a", 1)).toBe("b");
    expect(nextSaleCatalogSelection(rows, "c", 1)).toBe("c");
    expect(nextSaleCatalogSelection(rows, "a", -1)).toBe("a");
    expect(nextSaleCatalogSelection([], "a", 1)).toBeUndefined();
  });
});

it("la búsqueda local por tandas conserva el orden, los filtros y el total", async () => {
  const muchos = Array.from({ length: 1500 }, () => products).flat();
  for (const filtros of [
    none,
    { ...none, query: "OMEPRA" },
    { ...none, inStockOnly: true, query: "ibu" },
    { ...none, categoryId: "c1" },
  ]) {
    const filas = await filtrarVentaPorTandas(
      muchos,
      stock,
      filtros,
      new AbortController().signal,
    );
    expect(filas).toEqual(filterSaleCatalog(muchos, stock, filtros));
  }
});
it("una búsqueda local reemplazada no entrega resultados parciales", async () => {
  const ctrl = new AbortController();
  const muchos = Array.from({ length: 1500 }, () => products).flat();
  const cancelar = (id: string) => {
    ctrl.abort();
    return stock(id);
  };
  await expect(
    filtrarVentaPorTandas(
      muchos,
      cancelar,
      { ...none, inStockOnly: true },
      ctrl.signal,
    ),
  ).rejects.toMatchObject({ name: "AbortError" });
});
