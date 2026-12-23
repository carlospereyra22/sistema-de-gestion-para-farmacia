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

describe("etiquetas de códigos internos", () => {
  beforeEach(() => vi.resetAllMocks());

  it("trae todas las páginas, sólo con código interno", async () => {
    vi.mocked(buscarProductos).mockImplementation((_t, _o, _b, _f, pagina) =>
      Promise.resolve({
        items: Array.from({ length: pagina === 1 ? 100 : 20 }, (_, i) =>
          producto((pagina - 1) * 100 + i),
        ),
        stock: [],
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
  });

  it("sin conexión deja afuera los archivados y los que no tienen código", () => {
    const { productos } = etiquetasDeLaPc([
      producto(2),
      producto(1),
      producto(3, { active: false }),
      producto(4, { barcodes: [{ code: "779" }] }),
    ]);
    expect(productos.map((p) => p.id)).toEqual(["1", "2"]);
  });

  it("filtra por palabras sin tildes, marca o código", () => {
    const { productos } = etiquetasDeLaPc([
      producto(1, { name: "Óleo calcáreo" }),
      producto(2),
    ]);
    expect(filtrarEtiquetas(productos, "calcareo oleo")).toHaveLength(1);
    expect(filtrarEtiquetas(productos, "pampers")).toHaveLength(2);
    expect(filtrarEtiquetas(productos, "sg000000000002")).toHaveLength(1);
  });
});
