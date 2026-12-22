import { beforeEach, describe, expect, it, vi } from "vitest";
import { consultarInicio } from "./lectura-de-inicio";
import { pedirPaginaProductos, type InicioProductos } from "./pagina-productos";
import {
  buscarProductos,
  costosDeProductos,
  stockDeProductos,
  preciosDeProductos,
} from "./productos-api";
import type { CatalogProduct, InventoryCosts } from "./api";
import { cambiarSesionDeCopias } from "./sesion-de-copias";

vi.mock("./productos-api", () => ({
  buscarProductos: vi.fn(),
  costosDeProductos: vi.fn(),
  stockDeProductos: vi.fn(),
  preciosDeProductos: vi.fn(),
}));

const productos = [{ id: "p1" }, { id: "p2" }] as CatalogProduct[];
const pagina = {
  items: productos,
  pagina: 1,
  porPagina: 10,
  total: 553,
  stock: [],
};
const costos: InventoryCosts = {
  products: [],
  lots: [],
  adjustments: [],
  suppliers: [],
};

describe("primera página de Productos", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(buscarProductos).mockResolvedValue(pagina);
    vi.mocked(stockDeProductos).mockResolvedValue([]);
    vi.mocked(costosDeProductos).mockResolvedValue(costos);
    vi.mocked(preciosDeProductos).mockResolvedValue(new Map());
  });

  it("comparte una consulta de diez productos con sus lotes y costos y conserva las filas al revalidar", async () => {
    const lectura: InicioProductos["pagina"] = {};
    const leer = () => pedirPaginaProductos("t", "o", "s", true);
    const fondo = consultarInicio(lectura, "a", leer);
    expect(consultarInicio(lectura, "a", leer)).toBe(fondo);
    const datos = await fondo;
    expect(buscarProductos).toHaveBeenCalledExactlyOnceWith(
      "t",
      "o",
      "s",
      {},
      1,
      10,
      undefined,
    );
    expect(stockDeProductos).toHaveBeenCalledExactlyOnceWith(
      "t",
      "o",
      "s",
      ["p1", "p2"],
      undefined,
    );
    expect(costosDeProductos).toHaveBeenCalledExactlyOnceWith(
      "t",
      "o",
      "s",
      ["p1", "p2"],
      undefined,
    );
    expect(datos.costos).toBe(costos);
    const renovar = consultarInicio(lectura, "a", leer);
    expect(lectura.datos).toBe(datos);
    await renovar;
    expect(buscarProductos).toHaveBeenCalledTimes(2);
  });

  it("no pide costos sin permiso y mantiene separadas las búsquedas con lista", async () => {
    const datos = await pedirPaginaProductos(
      "t",
      "o",
      "s",
      false,
      { texto: "ibu" },
      2,
      10,
      "lista",
    );
    expect(buscarProductos).toHaveBeenCalledWith(
      "t",
      "o",
      "s",
      { texto: "ibu" },
      2,
      10,
      undefined,
    );
    expect(costosDeProductos).not.toHaveBeenCalled();
    expect(datos.costos).toBeUndefined();
    expect(datos.precios?.listaId).toBe("lista");
  });

  it("una lectura anterior a un cambio de stock no reemplaza la nueva", async () => {
    const lectura: { datos?: number } = {};
    let terminar!: (cantidad: number) => void;
    const pendiente = new Promise<number>((resolve) => {
      terminar = resolve;
    });
    const anterior = consultarInicio(lectura, "a", () => pendiente);
    await consultarInicio(lectura, "b", async () => 8);
    terminar(10);
    await anterior;
    expect(lectura.datos).toBe(8);
  });

  it("una falla no borra la respuesta confirmada y permite reintentar", async () => {
    const lectura = { datos: 553 };
    await expect(
      consultarInicio(lectura, "a", async () => {
        throw new Error("red");
      }),
    ).rejects.toThrow("red");
    expect(lectura.datos).toBe(553);
    await consultarInicio(lectura, "a", async () => 554);
    expect(lectura.datos).toBe(554);
  });

  it("no continúa con lotes ni costos si cambió el usuario durante la consulta", async () => {
    const pedido = pedirPaginaProductos("t", "o", "s", true);
    cambiarSesionDeCopias();
    await expect(pedido).rejects.toMatchObject({ name: "AbortError" });
    expect(stockDeProductos).not.toHaveBeenCalled();
    expect(costosDeProductos).not.toHaveBeenCalled();
  });
});
