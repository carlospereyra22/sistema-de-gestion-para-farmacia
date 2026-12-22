import type { AuthenticatedRequest } from "../auth/auth.types";
import type { InventoryService } from "./inventory.service";
import type { CatalogService } from "../catalog/catalog.service";
import { PaginaInventarioController } from "./pagina-inventario.controller";

const consulta = (ids: string[]) => {
  const items = ids.map((id) => ({ id }));
  const buscarProductos = jest.fn().mockResolvedValue({ items, total: 23 });
  const stock = jest.fn().mockResolvedValue([]);
  const controlador = new PaginaInventarioController(
    { buscarProductos } as unknown as CatalogService,
    { stock } as unknown as InventoryService,
  );
  const cargar = () =>
    controlador.pagina(
      { auth: { sub: "operador" } } as AuthenticatedRequest,
      "org",
      "suc",
      { pagina: 2, lote: "ABC", stock: "low" },
    );
  return { buscarProductos, stock, cargar, items };
};

it("limita el pedido de lotes a la página filtrada de la misma sucursal", async () => {
  const { buscarProductos, stock, cargar, items } = consulta(["a", "b"]);
  expect(await cargar()).toEqual({ productos: items, total: 23, lotes: [] });
  expect(buscarProductos).toHaveBeenCalledWith("operador", "org", {
    branchId: "suc",
    inventario: true,
    pagina: 2,
    porPagina: 10,
    lote: "ABC",
    stock: "low",
  });
  expect(stock).toHaveBeenCalledWith("operador", "org", "suc", ["a", "b"]);
});
it("también exige permiso de inventario sin filas y no devuelve una respuesta parcial", async () => {
  const { stock, cargar } = consulta([]);
  stock.mockRejectedValue(new Error("Falta permiso"));
  await expect(cargar()).rejects.toThrow("Falta permiso");
  expect(stock).toHaveBeenCalledWith("operador", "org", "suc", []);
});
