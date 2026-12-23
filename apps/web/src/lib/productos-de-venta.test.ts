import { expect, it } from "vitest";
import type { CatalogProduct } from "./api";
import {
  mismosPrecios,
  productosDeVenta,
  productosDeVentaLocal,
} from "./productos-de-venta";

const producto = {
  id: "p",
  name: "Producto",
  prices: [{ amountMinor: "500" }],
  barcodes: [{ code: "A1" }],
} as CatalogProduct;
const datos = {
  listName: "General",
  prices: [{ productId: "p", amountMinor: "200", source: "General" }],
};
it("separa el precio de la ficha del efectivo, conserva el orden de códigos repetidos y admite cero", async () => {
  const catalogo = [producto, { ...producto, id: "otro" }];
  expect(productosDeVenta(catalogo).productos[0]?.prices).toEqual([]);
  const precioCero = {
    listName: "Especial",
    prices: [{ productId: "p", amountMinor: "0", source: "Especial" }],
  };
  const control = productosDeVenta(catalogo, precioCero);
  const local = await productosDeVentaLocal(
    catalogo,
    precioCero,
    new AbortController().signal,
  );
  expect(local).toEqual(control);
  expect(local.productos.map((p) => p.prices)).toEqual([
    [{ amountMinor: "0" }],
    [],
  ]);
  expect(local.codigos.get("a1")).toEqual(["p", "otro"]);
  expect(producto.prices[0]?.amountMinor).toBe("500");
});
it("redondea el precio de Ventas sin tocar el del producto (SISTEMA-184)", () => {
  const generales: boolean[] = [];
  const { productos, importes } = productosDeVenta(
    [producto, { ...producto, id: "q" }, { ...producto, id: "sin-precio" }],
    {
      listName: "Mayorista",
      prices: [
        { productId: "p", amountMinor: "700100", source: "Precio general" },
        { productId: "q", amountMinor: "612300", source: "Mayorista" },
      ],
    },
    (_, precio, general) => {
      generales.push(general);
      return general ? "700000" : precio;
    },
  );
  expect(productos.map((p) => p.prices[0]?.amountMinor)).toEqual([
    "700000",
    "612300",
    undefined,
  ]);
  expect(importes?.get("p")).toBe("700000");
  expect(generales).toEqual([true, false]);
  expect(producto.prices[0]?.amountMinor).toBe("500");
});
it("una vuelta cancelada no publica importes parciales", async () => {
  const ctrl = new AbortController();
  ctrl.abort();
  await expect(
    productosDeVentaLocal([producto], datos, ctrl.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
});
it("distingue cambio de cliente, precio efectivo y procedencia", () => {
  const a = { key: "a", data: datos };
  expect(mismosPrecios(a, structuredClone(a))).toBe(true);
  expect(mismosPrecios(a, { ...a, key: "b" })).toBe(false);
  for (const cambio of [
    { amountMinor: "100" },
    { source: "especial" },
    { productId: "otro" },
  ]) {
    expect(
      mismosPrecios(a, {
        ...a,
        data: { ...datos, prices: [{ ...datos.prices[0]!, ...cambio }] },
      }),
    ).toBe(false);
  }
});

it("un cambio de lista reutiliza los códigos del catálogo local y renueva los importes", async () => {
  const catalogo = Array.from({ length: 4001 }, (_, i) => ({
    ...producto,
    id: String(i),
    barcodes: [{ code: "EAN" + i }],
  }));
  const primero = productosDeVenta(catalogo);
  const segundo = await productosDeVentaLocal(
    catalogo,
    { ...datos, prices: [{ ...datos.prices[0]!, productId: "4000" }] },
    new AbortController().signal,
  );
  expect(segundo.codigos).toBe(primero.codigos);
  expect(segundo.codigos.get("ean4000")).toEqual(["4000"]);
  expect(segundo.codigos.get("inexistente")).toBeUndefined();
  expect(primero.productos[4000]?.prices).toEqual([]);
  expect(segundo.productos[4000]?.prices).toEqual([{ amountMinor: "200" }]);
});
