import { expect, it } from "vitest";
import { crearAvance } from "./avance-copia";

it("espera las confirmaciones de cada almacén y avisa si no se pudo escribir", async () => {
  const estado = crearAvance(true, true);
  const avisos: number[] = [];
  const salir = estado.suscribir(() => avisos.push(estado.porcentaje()!));
  await estado.seguir("stock", async () => {});
  expect(estado.porcentaje()).toBe(33);
  await estado.seguir("catálogo", async () => {});
  await expect(
    estado.seguir("fichas", async (informar) => {
      informar(4, 4);
      expect(estado.porcentaje()).toBe(99);
      throw new Error("disco");
    }),
  ).rejects.toThrow("disco");
  expect(estado.porcentaje()).toBe(-1);
  await estado.seguir("fichas", async () => {});
  expect(avisos.at(-1)).toBe(100);
  salir();
  expect(crearAvance(false, false).porcentaje()).toBeNull();
  expect(crearAvance(false, true).porcentaje()).toBe(0);
});
