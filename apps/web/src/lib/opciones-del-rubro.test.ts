import { beforeEach, expect, it, vi } from "vitest";

const pedidos = vi.hoisted(() => ({
  ensureDefaultCatalogCategories: vi.fn(),
  getCatalogOptions: vi.fn(),
}));
vi.mock("./api", () => pedidos);

import { SinConexionError } from "./api-fetch";
import { opcionesDelRubro } from "./opciones-del-rubro";

const opciones = { categories: [{ id: "c", name: "Pañales" }] };

beforeEach(() => {
  pedidos.ensureDefaultCatalogCategories
    .mockReset()
    .mockResolvedValue(undefined);
  pedidos.getCatalogOptions.mockReset().mockResolvedValue(opciones);
});

it("crea las categorías del rubro antes de pedirlas", async () => {
  let creadas = false;
  pedidos.ensureDefaultCatalogCategories.mockImplementation(async () => {
    await Promise.resolve();
    creadas = true;
  });
  pedidos.getCatalogOptions.mockImplementation(() => {
    expect(creadas).toBe(true);
    return Promise.resolve(opciones);
  });
  expect(await opcionesDelRubro("t", "o", true)).toBe(opciones);
});

it("quien sólo consulta no intenta crearlas", async () => {
  expect(await opcionesDelRubro("t", "o", false)).toBe(opciones);
  expect(pedidos.ensureDefaultCatalogCategories).not.toHaveBeenCalled();
});

it("sin conexión usa las de la copia; otro problema se avisa", async () => {
  pedidos.ensureDefaultCatalogCategories.mockRejectedValueOnce(
    new SinConexionError(),
  );
  expect(await opcionesDelRubro("t", "o", true)).toBe(opciones);
  pedidos.ensureDefaultCatalogCategories.mockRejectedValueOnce(
    new Error("No se pudieron preparar las categorías."),
  );
  await expect(opcionesDelRubro("t", "o", true)).rejects.toThrow("preparar");
});

it("Productos, Categorías y la carga de compras usan la misma", async () => {
  const { readFileSync } = await import("node:fs");
  for (const archivo of [
    "../workspace-shell.tsx",
    "../productos-workspace.tsx",
    "../catalog-options-manager.tsx",
    "./purchase-bulk-products.ts",
  ]) {
    const fuente = readFileSync(new URL(archivo, import.meta.url), "utf8");
    expect(fuente).toContain("opcionesDelRubro(");
    expect(fuente).not.toContain("ensureDefaultCatalogCategories");
  }
});
