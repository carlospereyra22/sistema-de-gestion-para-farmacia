import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogProduct } from "./api";
import {
  etiquetasDeLaPc,
  etiquetasDelServidor,
  filtrarEtiquetas,
} from "./etiquetas-internas";
import { buscarProductos } from "./productos-api";

vi.mock("./productos-api", () => ({ buscarProductos: vi.fn() }));

const producto = (n: number, extra: Partial<CatalogProduct> = {}) =>
  ({
    id: String(n),
    name: `Producto ${n}`,
    active: true,
    presentation: "x 30",
    laboratory: { id: "l", name: "Pampers" },
    barcodes: [
      { code: "7790000000001", kind: "PACKAGE", primary: true },
      { code: `SG${String(n).padStart(12, "0")}`, kind: "INTERNAL" },
    ],
    ...extra,
  }) as unknown as CatalogProduct;

const sinStock = () => 0;

describe("etiquetas de códigos internos", () => {
  beforeEach(() => vi.resetAllMocks());

  it("trae todas las páginas, sólo con código interno", async () => {
    vi.mocked(buscarProductos).mockImplementation((_t, _o, _b, _f, pagina) =>
      Promise.resolve({
        items: Array.from({ length: pagina === 1 ? 100 : 20 }, (_, i) =>
          producto((pagina - 1) * 100 + i),
        ),
        // Sólo el primero de cada página tiene unidades.
        stock: [
          { productId: String((pagina - 1) * 100), fisico: 3, vendible: 0 },
        ],
        total: 120,
        pagina,
        porPagina: 100,
      }),
    );
    const { productos, total } = await etiquetasDelServidor({
      token: "t",
      organizationId: "o",
      branchId: "b",
    });
    expect(total).toBe(120);
    expect(productos).toHaveLength(120);
    expect(productos[5]!.codigo).toBe("SG000000000005");
    expect(vi.mocked(buscarProductos).mock.calls[0]![3]).toEqual({
      codigo: "internal",
      estado: "active",
    });
    expect(buscarProductos).toHaveBeenCalledTimes(2);
    expect(productos.filter((p) => p.conStock).map((p) => p.id)).toEqual([
      "0",
      "100",
    ]);
  });

  it("«Con stock» se lo pide a la base", async () => {
    vi.mocked(buscarProductos).mockResolvedValue({
      items: [producto(1)],
      stock: [{ productId: "1", fisico: 1, vendible: 1 }],
      total: 1,
      pagina: 1,
      porPagina: 100,
    });
    await etiquetasDelServidor({
      token: "t",
      organizationId: "o",
      branchId: "b",
      conStock: true,
    });
    expect(vi.mocked(buscarProductos).mock.calls[0]![3]).toEqual({
      codigo: "internal",
      estado: "active",
      stock: "available",
    });
  });

  it("sin conexión sabe cuáles tienen stock", () => {
    const catalogo = [producto(1), producto(2)];
    const unidades = (id: string) => (id === "2" ? 4 : 0);
    expect(
      etiquetasDeLaPc(catalogo, unidades).productos.map((p) => p.conStock),
    ).toEqual([false, true]);
    expect(
      etiquetasDeLaPc(catalogo, unidades, { conStock: true }),
    ).toMatchObject({
      productos: [{ id: "2" }],
      total: 1,
    });
  });

  it("la categoría se la pide a la base", async () => {
    vi.mocked(buscarProductos).mockResolvedValue({
      items: [producto(1, { category: { id: "hija", name: "Hija" } } as never)],
      stock: [],
      total: 1,
      pagina: 1,
      porPagina: 100,
    });
    const { productos } = await etiquetasDelServidor({
      token: "t",
      organizationId: "o",
      branchId: "b",
      categoryId: "madre",
    });
    expect(vi.mocked(buscarProductos).mock.calls[0]![3]).toEqual({
      codigo: "internal",
      estado: "active",
      categoryId: "madre",
    });
    expect(productos[0]!.categoriaId).toBe("hija");
  });

  it("sin conexión filtra por la categoría y las que tiene adentro", () => {
    const { productos, total } = etiquetasDeLaPc(
      [
        producto(1, { category: { id: "madre", name: "Madre" } } as never),
        producto(2, { category: { id: "hija", name: "Hija" } } as never),
        producto(3, { category: { id: "otra", name: "Otra" } } as never),
        producto(4, { category: null }),
      ],
      sinStock,
      { categorias: new Set(["madre", "hija"]) },
    );
    expect(productos.map((p) => p.id)).toEqual(["1", "2"]);
    expect(total).toBe(2);
  });

  it("sin conexión deja afuera los archivados y los que no tienen código", () => {
    const { productos } = etiquetasDeLaPc(
      [
        producto(2),
        producto(1),
        producto(3, { active: false }),
        producto(4, { barcodes: [{ code: "779" }] }),
      ],
      sinStock,
    );
    expect(productos.map((p) => p.id)).toEqual(["1", "2"]);
  });

  it("filtra por palabras sin tildes, marca o código", () => {
    const { productos } = etiquetasDeLaPc(
      [producto(1, { name: "Óleo calcáreo" }), producto(2)],
      sinStock,
    );
    expect(filtrarEtiquetas(productos, "calcareo oleo")).toHaveLength(1);
    expect(filtrarEtiquetas(productos, "pampers")).toHaveLength(2);
    expect(filtrarEtiquetas(productos, "sg000000000002")).toHaveLength(1);
  });
});
