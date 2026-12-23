import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogProduct, StockLot } from "./api";
import { buscarParaInicio, buscarParaInicioEnLaPc } from "./buscador-de-inicio";
import { buscarProductos, preciosEfectivosDe } from "./productos-api";

vi.mock("./productos-api", () => ({
  buscarProductos: vi.fn(),
  preciosEfectivosDe: vi.fn(),
}));

const producto = (id: string, name: string, general = "100") =>
  ({
    id,
    name,
    active: true,
    barcodes: [{ code: `779${id}` }],
    prices: [{ amountMinor: general }],
  }) as unknown as CatalogProduct;
const lote = (productId: string, quantity: number, expiresAt: string | null) =>
  ({
    id: `${productId}-${quantity}`,
    productId,
    quantity,
    expiresAt,
  }) as unknown as StockLot;
const signal = () => new AbortController().signal;

describe("buscador de Inicio sin medicamentos", () => {
  beforeEach(() => vi.resetAllMocks());

  it("muestra el precio con el que se cobra y lo vendible, sólo de activos", async () => {
    vi.mocked(buscarProductos).mockResolvedValue({
      items: [producto("1", "Pañal G"), producto("2", "Pañal XG")],
      stock: [{ productId: "1", fisico: 9, vendible: 7 }],
      total: 40,
      pagina: 1,
      porPagina: 8,
    });
    vi.mocked(preciosEfectivosDe).mockResolvedValue({
      listName: "Mostrador",
      prices: [{ productId: "1", amountMinor: "250", source: "LIST" }],
    });
    const { filas, total } = await buscarParaInicio(
      "t",
      "o",
      "s",
      "pañal",
      signal(),
    );
    expect(vi.mocked(buscarProductos).mock.calls[0]?.[3]).toEqual({
      texto: "pañal",
      estado: "active",
    });
    expect(total).toBe(40);
    expect(filas.map((f) => [f.precioMinor, f.disponible])).toEqual([
      ["250", 7],
      [null, 0],
    ]);
    expect(filas[0]?.producto.prices).toEqual([{ amountMinor: "250" }]);
    expect(filas[1]?.producto.prices).toEqual([]);
  });

  it("sin resultados no pide precios", async () => {
    vi.mocked(buscarProductos).mockResolvedValue({
      items: [],
      stock: [],
      total: 0,
      pagina: 1,
      porPagina: 8,
    });
    expect(await buscarParaInicio("t", "o", "s", "zz", signal())).toEqual({
      filas: [],
      total: 0,
    });
    expect(preciosEfectivosDe).not.toHaveBeenCalled();
  });

  it("sin conexión busca en la PC, por nombre o código, sin contar lo vencido", async () => {
    const productos = [producto("1", "Pañal G"), producto("2", "Toallitas")];
    const stock = [lote("1", 3, null), lote("1", 5, "2020-01-01T00:00:00Z")];
    for (const texto of ["panal", "7791"]) {
      const { filas, total } = await buscarParaInicioEnLaPc(
        productos,
        stock,
        texto,
        signal(),
      );
      expect(total).toBe(1);
      expect(filas[0]).toMatchObject({ precioMinor: "100", disponible: 3 });
    }
  });
});
