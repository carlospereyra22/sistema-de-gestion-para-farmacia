import { expect, it, vi } from "vitest";

import { FOTOS_A_MANO, fotoGuardada, guardarFoto } from "./fotos-del-chat";
import type { MemoriaDePantallas } from "./memoria-de-pantallas";

const memoria = (): MemoriaDePantallas => ({
  inventario: {},
  compras: {},
  ofertas: {},
  productos: { pagina: {}, metricas: {} },
  pagar: { pagina: {}, opciones: {} },
});

it("la foto ya bajada está al volver a la conversación", () => {
  const datos = memoria();
  expect(fotoGuardada(datos, "m-1")).toBeNull();
  guardarFoto(datos, "m-1", "blob:1");
  expect(fotoGuardada(datos, "m-1")).toBe("blob:1");
  // Otra sesión, empresa o sucursal tiene otra memoria.
  expect(fotoGuardada(memoria(), "m-1")).toBeNull();
  expect(fotoGuardada(null, "m-1")).toBeNull();
});

it("no se acumulan: al pasar el tope se suelta la más vieja", () => {
  const datos = memoria();
  const soltar = vi.fn();
  for (let i = 0; i <= FOTOS_A_MANO; i++)
    guardarFoto(datos, `m-${i}`, `blob:${i}`, soltar);
  expect(soltar.mock.calls).toEqual([["blob:0"]]);
  expect(fotoGuardada(datos, "m-0")).toBeNull();
  expect(fotoGuardada(datos, `m-${FOTOS_A_MANO}`)).toBe(`blob:${FOTOS_A_MANO}`);
});
