import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogProduct } from "./api";
import type { FiltrosDeProductos } from "./productos-api";

const buscarProductos = vi.fn();
vi.mock("./productos-api", () => ({
  buscarProductos: (...args: unknown[]) => buscarProductos(...args),
}));

const {
  cargarDeLaPc,
  cargarDelServidor,
  renglonDeProducto,
  unirRenglones,
  MAXIMO_A_IMPRIMIR,
} = await import("./productos-para-imprimir");

const producto = (
  id: string,
  name: string,
  extra: Partial<CatalogProduct> = {},
) =>
  ({
    id,
    name,
    active: true,
    presentation: null,
    pharmaceuticalForm: null,
    concentration: null,
    laboratory: null,
    brand: null,
    barcodes: [],
    ...extra,
  }) as unknown as CatalogProduct;

describe("productos para imprimir (SISTEMA-178)", () => {
  // Con llaves: si devuelve el simulacro, vitest lo llama como limpieza.
  beforeEach(() => {
    buscarProductos.mockReset();
  });

  it("toma presentación, laboratorio y el código principal", () => {
    expect(
      renglonDeProducto(
        producto("a", "Ibuprofeno", {
          pharmaceuticalForm: "Comprimidos",
          concentration: "400 mg",
          laboratory: { id: "l", name: "Bagó" },
          barcodes: [{ code: "1" }, { code: "2", primary: true }],
        }),
        4,
      ),
    ).toEqual({
      id: "a",
      nombre: "Ibuprofeno",
      detalle: "Comprimidos 400 mg",
      marca: "Bagó",
      codigo: "2",
      stock: 4,
      cantidad: null,
    });
    expect(
      renglonDeProducto(producto("b", "Pañal", { brand: "Huggies" }), 0).marca,
    ).toBe("Huggies");
  });

  it("sin conexión elige de la PC: sin stock, stock bajo o lo que se ve", () => {
    const productos = [
      producto("sin", "Sin"),
      producto("bajo", "Bajo"),
      producto("bien", "Bien"),
      producto("archivado", "Archivado", { active: false }),
    ];
    const tonos: Record<string, string> = {
      sin: "out",
      bajo: "low",
      bien: "ok",
      archivado: "out",
    };
    const cargar = (fuente: "out" | "low" | "vista") =>
      cargarDeLaPc({
        fuente,
        productos,
        vista: [productos[2]!],
        stockDe: (id) => (id === "bajo" ? 2 : 0),
        tonoDe: (id) => tonos[id]!,
      });
    expect(cargar("out").renglones.map((r) => r.id)).toEqual(["sin"]);
    expect(cargar("low").renglones.map((r) => [r.id, r.stock])).toEqual([
      ["bajo", 2],
    ]);
    expect(cargar("vista").renglones.map((r) => r.id)).toEqual(["bien"]);
  });

  it("con conexión pide al servidor de a 100 y no pasa del máximo", async () => {
    // 750 sin stock: se traen 500, en cinco páginas.
    buscarProductos.mockImplementation((...args: unknown[]) => {
      const pagina = args[4] as number;
      return Promise.resolve({
        items: Array.from({ length: 100 }, (_, i) =>
          producto(`o${pagina}-${i}`, `Producto ${pagina}-${i}`),
        ),
        stock: [{ productId: `o${pagina}-0`, fisico: 3, vendible: 3 }],
        total: 750,
      });
    });
    const carga = await cargarDelServidor({
      token: "t",
      organizationId: "o",
      branchId: "b",
      fuente: "out",
      vista: {},
    });
    expect(carga.total).toBe(750);
    expect(carga.renglones).toHaveLength(MAXIMO_A_IMPRIMIR);
    expect(buscarProductos).toHaveBeenCalledTimes(5);
    expect(buscarProductos.mock.calls[0]![3]).toEqual({ stock: "out" });
    expect(carga.renglones[0]!.stock).toBe(3);
    expect(carga.renglones[1]!.stock).toBe(0);
  });

  it("une varias opciones sin repetir y por nombre", () => {
    const r = (id: string, nombre: string) => ({
      ...renglonDeProducto(producto(id, nombre), 0),
    });
    expect(
      unirRenglones([
        [r("z", "Zinc"), r("a", "Aspirina")],
        [r("a", "Aspirina"), r("b", "Bicarbonato")],
      ]).map((x) => x.id),
    ).toEqual(["a", "b", "z"]);
    // Una sola opción queda en el orden del servidor.
    expect(
      unirRenglones([[r("z", "Zinc"), r("a", "Aspirina")]]).map((x) => x.id),
    ).toEqual(["z", "a"]);
  });

  it("lo que se ve usa los filtros de la pantalla", async () => {
    buscarProductos.mockResolvedValue({ items: [], stock: [], total: 0 });
    const vista: FiltrosDeProductos = { categoryId: "c", conOferta: true };
    await cargarDelServidor({
      token: "t",
      organizationId: "o",
      branchId: "b",
      fuente: "vista",
      vista,
    });
    expect(buscarProductos).toHaveBeenCalledWith(
      "t",
      "o",
      "b",
      vista,
      1,
      100,
      undefined,
    );
  });
});
