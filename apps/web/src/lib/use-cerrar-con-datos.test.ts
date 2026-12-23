import { afterEach, expect, it, vi } from "vitest";

import { crearEsperaDeConsultas } from "./use-cerrar-con-datos";

afterEach(() => vi.useRealTimers());

/** Deja correr lo pendiente sin adelantar el reloj. */
const unMomento = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

it("espera a que contesten todas las consultas", async () => {
  const { consulta, alDia } = crearEsperaDeConsultas();
  let cerrada = false;
  const terminan: (() => void)[] = [];
  void alDia(() => terminan.push(consulta(), consulta())).then(() => {
    cerrada = true;
  });
  terminan[0]!();
  terminan[0]!(); // Avisar dos veces no cuenta doble.
  await unMomento();
  expect(cerrada).toBe(false);
  terminan[1]!();
  await unMomento();
  expect(cerrada).toBe(true);
});

it("una consulta descartada que se reemplaza en el momento no cierra antes", async () => {
  const { consulta, alDia } = crearEsperaDeConsultas();
  let cerrada = false;
  const vieja = consulta();
  let nueva = () => {};
  void alDia(() => {
    vieja();
    nueva = consulta();
  }).then(() => {
    cerrada = true;
  });
  await unMomento();
  expect(cerrada).toBe(false);
  nueva();
  await unMomento();
  expect(cerrada).toBe(true);
});

it("si la respuesta no llega, la ventana no queda abierta para siempre", async () => {
  vi.useFakeTimers();
  const { consulta, alDia } = crearEsperaDeConsultas(5000);
  const lista = alDia(() => void consulta());
  await vi.advanceTimersByTimeAsync(5000);
  await expect(lista).resolves.toBeUndefined();
});
