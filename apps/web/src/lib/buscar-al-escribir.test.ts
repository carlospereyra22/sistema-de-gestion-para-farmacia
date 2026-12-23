import { expect, it } from "vitest";
import {
  seguidorDeBusqueda,
  type EstadoDeBusqueda,
} from "./buscar-al-escribir";

/** Una respuesta que llega cuando la prueba quiere. */
const respuesta = () => {
  let listo = () => {};
  let fallo = () => {};
  const promesa = new Promise<void>((si, no) => {
    listo = si;
    fallo = () => no(new Error("sin conexión"));
  });
  return { promesa, listo, fallo };
};
const turno = () => new Promise((r) => setTimeout(r, 0));

it("hasta que contesta el servidor no se sabe si hay coincidencias", async () => {
  const dichos: EstadoDeBusqueda[] = [];
  const seguir = seguidorDeBusqueda((estado) => dichos.push(estado));
  const una = respuesta();
  seguir(una.promesa);
  expect(dichos).toEqual(["buscando"]);
  una.listo();
  await turno();
  expect(dichos).toEqual(["buscando", "lista"]);
});

it("la respuesta de una letra vieja no vale por la última", async () => {
  const dichos: EstadoDeBusqueda[] = [];
  const seguir = seguidorDeBusqueda((estado) => dichos.push(estado));
  const vieja = respuesta();
  const nueva = respuesta();
  seguir(vieja.promesa);
  seguir(nueva.promesa);
  vieja.listo();
  await turno();
  expect(dichos.at(-1)).toBe("buscando");
  nueva.fallo();
  await turno();
  expect(dichos.at(-1)).toBe("fallo");
});

it("sin conexión busca en la PC: la respuesta es inmediata", () => {
  const dichos: EstadoDeBusqueda[] = [];
  seguidorDeBusqueda((estado) => dichos.push(estado))(undefined);
  expect(dichos).toEqual(["lista"]);
});
