import { expect, it } from "vitest";
import {
  buscarTextoPorTandas,
  matchesCatalogExtras,
} from "./product-catalog-filters";
const product = {
  id: "a",
  name: "Medicación",
  barcodes: [{ code: "779123", isPrimary: true }],
  laboratory: { id: "lab", name: "Laboratorio Sur" },
  externalReferenceSource: null,
  externalReferenceName: null,
};
const lots = [
  {
    productId: "a",
    quantity: 2,
    expiresAt: "2026-10-01",
    expiryStatus: "EXPIRED" as const,
  },
  {
    productId: "a",
    quantity: 3,
    expiresAt: "2026-11-01",
    expiryStatus: "EXPIRING_SOON" as const,
  },
];
it("searches names, barcodes and laboratories without accent sensitivity", () => {
  for (const query of ["medicacion", "779123", "laboratorio sur"])
    expect(matchesCatalogExtras(product, lots, query, "", "")).toBe(true);
  expect(matchesCatalogExtras(product, lots, "otro", "", "")).toBe(false);
});
it("busca por droga y por palabras en cualquier orden (SISTEMA-160)", () => {
  const fabamox = {
    id: "fabamox",
    name: "FABAMOX",
    barcodes: [{ code: "7798032936659" }],
    laboratory: { id: "lab", name: "Savant Generic" },
    externalReferenceSource: null,
    externalReferenceName: null,
    activeIngredient: "amoxicilina",
    concentration: null,
    presentation: "500 mg comp.x 80",
  };
  for (const query of [
    "amoxicilina",
    "Amoxicilina 500",
    "savant amoxicilina",
    "fabamox 80",
  ])
    expect(matchesCatalogExtras(fabamox, [], query, "", "")).toBe(true);
  expect(matchesCatalogExtras(fabamox, [], "ibuprofeno", "", "")).toBe(false);
  expect(matchesCatalogExtras(fabamox, [], "amoxicilina 875", "", "")).toBe(
    false,
  );
});
it("combines expiry and reference filters without treating expired stock as upcoming", () => {
  expect(matchesCatalogExtras(product, lots, "", "expired", "unlinked")).toBe(
    true,
  );
  expect(matchesCatalogExtras(product, lots, "", "expiring", "linked")).toBe(
    false,
  );
  expect(
    matchesCatalogExtras(product, lots.slice(0, 1), "", "expiring", ""),
  ).toBe(false);
  expect(
    matchesCatalogExtras(
      product,
      lots.map((l) => ({ ...l, quantity: 0 })),
      "",
      "expired",
      "",
    ),
  ).toBe(false);
  expect(
    matchesCatalogExtras(
      product,
      [
        {
          productId: "a",
          quantity: 2,
          expiresAt: null,
          expiryStatus: "AVAILABLE",
        },
      ],
      "",
      "undated",
      "",
    ),
  ).toBe(true);
});
it("acota próximos a vencer a 30 y 60 días sin incluir vencidos", () => {
  const hoy = new Date("2026-11-02T12:00:00Z");
  const lote = (expiresAt: string) => [
    {
      productId: "a",
      quantity: 1,
      expiresAt,
      expiryStatus: "EXPIRING_SOON" as const,
    },
  ];
  const filtra = (expiresAt: string, expiry: string) =>
    matchesCatalogExtras(product, lote(expiresAt), "", expiry, "", hoy);
  expect(filtra("2026-11-20", "expiring-30")).toBe(true);
  expect(filtra("2026-12-20", "expiring-30")).toBe(false);
  expect(filtra("2026-12-20", "expiring-60")).toBe(true);
  expect(filtra("2027-01-20", "expiring-60")).toBe(false);
  expect(filtra("2027-01-20", "expiring")).toBe(true);
  expect(
    matchesCatalogExtras(product, lots.slice(0, 1), "", "expiring-30", "", hoy),
  ).toBe(false);
});

it("sin búsqueda evita recorrer códigos y normalizar el catálogo", () => {
  const sinTexto = {
    ...product,
    get barcodes(): typeof product.barcodes {
      throw new Error("consultó el texto");
    },
  };
  expect(matchesCatalogExtras(sinTexto, lots, "", "", "")).toBe(true);
  expect(matchesCatalogExtras(sinTexto, lots, " ", "expired", "")).toBe(true);
});

it("la búsqueda local en tandas conserva orden y filtros, y permite cancelar", async () => {
  const datos = [
    product,
    ...Array(2200).fill({ ...product, name: "otro" }),
    { ...product, id: "z" },
  ] as (typeof product)[];
  const ctrl = new AbortController();
  const filas = await buscarTextoPorTandas(
    datos,
    "sur medicacion",
    ctrl.signal,
  );
  expect(filas.map((f) => f.id)).toEqual(["a", "z"]);
  ctrl.abort();
  await expect(
    buscarTextoPorTandas(datos, "sur", ctrl.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
});
