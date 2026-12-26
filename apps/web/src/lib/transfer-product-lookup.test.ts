import { describe, expect, it } from "vitest";
import type { CatalogProduct, StockLot } from "./api";
import {
  prepararTransferenciaLocal,
  findTransferProductsByBarcode,
} from "./transfer-product-lookup";

const products = [
  { id: "a", barcodes: [{ code: "7791234567895" }, { code: "SG123" }] },
  { id: "b", barcodes: [{ code: "7791234567895" }] },
  { id: "c", barcodes: [{ code: "7799876543210" }] },
] as CatalogProduct[];
const stock = [
  { productId: "a", quantity: 3 },
  { productId: "b", quantity: 2 },
  { productId: "c", quantity: 0 },
] as StockLot[];

describe("findTransferProductsByBarcode", () => {
  it("busca códigos exactos y conserva todas las coincidencias con stock", () => {
    expect(
      findTransferProductsByBarcode(products, stock, " 7791234567895 ").map(
        (p) => p.id,
      ),
    ).toEqual(["a", "b"]);
    expect(
      findTransferProductsByBarcode(products, stock, "sg123").map((p) => p.id),
    ).toEqual(["a"]);
  });

  it("no propone productos sin stock ni coincidencias parciales", () => {
    expect(
      findTransferProductsByBarcode(products, stock, "7799876543210"),
    ).toEqual([]);
    expect(findTransferProductsByBarcode(products, stock, "7791234")).toEqual(
      [],
    );
  });
});

it("prepara las opciones locales en orden y no duplica coincidencias del mismo producto", async () => {
  const filas = products.map((p) => ({
    ...p,
    name: p.id,
    barcodes: [...p.barcodes, { code: "sg123" }, { code: " SG123 " }],
  }));
  const opciones = await prepararTransferenciaLocal(
    filas,
    stock,
    new AbortController().signal,
  );
  expect(opciones.opciones.map((o) => o.value)).toEqual(["a", "b"]);
  for (const codigo of ["7791234567895", "SG123", "7799876543210", "7791234"]) {
    expect(opciones.porCodigo.get(codigo) ?? []).toEqual(
      findTransferProductsByBarcode(filas, stock, codigo),
    );
  }
});
it("no entrega resultados si se cancela la preparación de otra sucursal", async () => {
  const control = new AbortController();
  control.abort();
  await expect(
    prepararTransferenciaLocal(products, stock, control.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
});
