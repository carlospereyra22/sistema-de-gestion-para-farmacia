import { beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getCategoriasCatalogo: vi.fn(),
  getLaboratoriosCatalogo: vi.fn(),
  getOfertasCatalogo: vi.fn(),
}));
vi.mock("./api", () => api);

import {
  ofertasDeLaUltimaVez,
  pedirOpcionesDeFiltro,
} from "./usar-opciones-de-filtro";

beforeEach(() => {
  api.getCategoriasCatalogo.mockResolvedValue([{ id: "c", name: "Bebés" }]);
  api.getLaboratoriosCatalogo.mockResolvedValue([
    { id: "l", name: "Lab", productos: 2 },
  ]);
  api.getOfertasCatalogo.mockResolvedValue([{ id: "o", name: "2x1" }]);
});

it("las tres listas llegan juntas (SISTEMA-194)", async () => {
  let soltar: (valor: unknown[]) => void = () => undefined;
  api.getLaboratoriosCatalogo.mockReturnValue(
    new Promise((listo) => (soltar = listo)),
  );
  let llegaron = false;
  const pedido = pedirOpcionesDeFiltro("uno", undefined).then((r) => {
    llegaron = true;
    return r;
  });
  await new Promise((listo) => setTimeout(listo, 5));
  expect(llegaron).toBe(false);
  soltar([]);
  expect(await pedido).toEqual({
    categorias: [{ id: "c", name: "Bebés" }],
    laboratorios: [],
    ofertas: [{ id: "o", name: "2x1" }],
  });
});

it("si una falla queda la última que se vio, de ese catálogo", async () => {
  await pedirOpcionesDeFiltro("dos", "a@b.c");
  api.getOfertasCatalogo.mockRejectedValue(new Error("sin respuesta"));
  expect((await pedirOpcionesDeFiltro("dos", "a@b.c")).ofertas).toHaveLength(1);
  expect((await pedirOpcionesDeFiltro("tres", "a@b.c")).ofertas).toEqual([]);
});

it("recuerda cuántas ofertas había para guardarles el lugar", async () => {
  expect(ofertasDeLaUltimaVez("cuatro")).toBe(3);
  const guardado = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (clave: string) => guardado.get(clave) ?? null,
    setItem: (clave: string, valor: string) => guardado.set(clave, valor),
  });
  api.getOfertasCatalogo.mockResolvedValue(
    Array.from({ length: 7 }, (_, i) => ({ id: `${i}`, name: `O${i}` })),
  );
  await pedirOpcionesDeFiltro("cuatro", undefined);
  expect(ofertasDeLaUltimaVez("cuatro")).toBe(7);
  expect(ofertasDeLaUltimaVez("cinco")).toBe(3);
  vi.unstubAllGlobals();
});
