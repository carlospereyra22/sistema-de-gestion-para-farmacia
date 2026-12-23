import { beforeEach, expect, it, vi } from "vitest";
import type { CatalogProduct } from "./api";
import { emptyInventoryFilters as inicial } from "./inventory-products";
import {
  buscarInventario,
  buscarProductos,
  stockDeProductos,
} from "./productos-api";
import {
  claveDePagina,
  eleccionDeInventario,
  recordarInventario,
  type InicioInventario,
  demoraInventario,
  pedirPaginaInventario,
} from "./pagina-inventario";

vi.mock("./productos-api", () => ({
  buscarInventario: vi.fn(),
  buscarProductos: vi.fn(),
  stockDeProductos: vi.fn(),
}));

const productos = Array.from(
  { length: 10 },
  (_, i) => ({ id: "producto" + i }) as CatalogProduct,
);
const respuesta = {
  items: productos,
  total: 12000,
  stock: [],
  pagina: 1,
  porPagina: 10,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(buscarProductos).mockResolvedValue(respuesta);
  vi.mocked(stockDeProductos).mockResolvedValue([]);
});

it("al entrar, paginar o cambiar el estado no se demora la consulta", () => {
  expect(demoraInventario(undefined, inicial)).toBe(0);
  expect(demoraInventario(inicial, inicial)).toBe(0);
  expect(demoraInventario(inicial, { ...inicial, stock: "out" })).toBe(0);
  expect(demoraInventario(inicial, { ...inicial, lot: "1" })).toBe(200);
  expect(demoraInventario(inicial, { ...inicial, query: "ibu" })).toBe(200);
});
it("resuelve la página y sus lotes en un único viaje con filtros", async () => {
  const signal = new AbortController().signal;
  const datos = { productos, lotes: [], total: 12 };
  vi.mocked(buscarInventario).mockResolvedValueOnce(datos);
  expect(
    await pedirPaginaInventario(
      "t",
      "org",
      "s",
      { query: "vitamina", lot: "A1", stock: "low", expiry: "expired" },
      2,
      signal,
    ),
  ).toBe(datos);
  expect(buscarInventario).toHaveBeenCalledExactlyOnceWith(
    "t",
    "org",
    "s",
    { texto: "vitamina", lote: "A1", stock: "low", vencimiento: "expired" },
    2,
    signal,
  );
  expect(buscarProductos).not.toHaveBeenCalled();
  expect(stockDeProductos).not.toHaveBeenCalled();
});
it("no reintenta por otra ruta ante un rechazo", async () => {
  vi.mocked(buscarInventario).mockRejectedValueOnce(new Error("Sin permiso"));
  await expect(
    pedirPaginaInventario(
      "t",
      "org",
      "s",
      inicial,
      1,
      new AbortController().signal,
    ),
  ).rejects.toThrow("Sin permiso");
  expect(buscarProductos).not.toHaveBeenCalled();
});
it("con una API anterior pide sólo los lotes de los diez productos visibles en la sucursal", async () => {
  const { signal } = new AbortController();
  const pagina = await pedirPaginaInventario(
    "t",
    "org",
    "s",
    inicial,
    1,
    signal,
  );
  expect(buscarProductos).toHaveBeenCalledWith(
    "t",
    "org",
    "s",
    expect.objectContaining({ inventario: true }),
    1,
    10,
    signal,
  );
  expect(stockDeProductos).toHaveBeenCalledExactlyOnceWith(
    "t",
    "org",
    "s",
    productos.map((p) => p.id),
    signal,
  );
  expect(pagina).toEqual({ productos, lotes: [], total: 12000 });
});
it("si se cambia de pantalla mientras llega la página no se piden sus lotes", async () => {
  const ctrl = new AbortController();
  const pagina = pedirPaginaInventario(
    "t",
    "org",
    "s",
    inicial,
    1,
    ctrl.signal,
  );
  ctrl.abort();
  await expect(pagina).rejects.toMatchObject({ name: "AbortError" });
  expect(stockDeProductos).not.toHaveBeenCalled();
});

it("al volver recupera la última página confirmada y sus filtros, sin acumular consultas", () => {
  const inicio: InicioInventario = {};
  const filtros = { ...inicial, query: "vitamina" };
  const pagina = { productos, lotes: [], total: 123 };
  recordarInventario(inicio, inicial, 1, pagina, "1");
  recordarInventario(inicio, filtros, 3, pagina, "2");
  filtros.query = "otro texto pendiente";
  expect(inicio.ultima).toEqual({
    filtros: { ...inicial, query: "vitamina" },
    numero: 3,
    pagina,
    revision: "2",
  });
});

it("lo que se eligió sigue al volver aunque la API no haya contestado (SISTEMA-194)", () => {
  const inicio: InicioInventario = {};
  expect(eleccionDeInventario(inicio)).toEqual({ filtros: inicial, numero: 1 });
  const pagina = { productos, lotes: [], total: 123 };
  recordarInventario(inicio, inicial, 2, pagina, "1");
  expect(eleccionDeInventario(inicio)).toEqual({ filtros: inicial, numero: 2 });

  // Escribe y se va antes de la respuesta.
  const escrito = { ...inicial, query: "ibu" };
  inicio.elegido = { filtros: escrito, numero: 1 };

  const alVolver = eleccionDeInventario(inicio);
  expect(alVolver).toEqual({ filtros: escrito, numero: 1 });
  // Las filas de antes no pasan por ser las de lo recién escrito.
  expect(claveDePagina(inicio.ultima!.filtros, inicio.ultima!.numero)).not.toBe(
    claveDePagina(alVolver.filtros, alVolver.numero),
  );
});
