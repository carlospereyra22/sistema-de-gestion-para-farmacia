import { describe, expect, it } from "vitest";

import type { Seguimiento } from "./fichas-api";
import {
  armarMensaje,
  filtrarSeguimientos,
  resumenDeSeguimientos,
  textoDelAviso,
  variablesDesconocidas,
} from "./seguimientos";

const seguimiento = (cambios: Partial<Seguimiento>): Seguimiento => ({
  id: "s1",
  customer: { id: "c1", name: "Rosa Pérez", phone: null, whatsapp: false },
  productId: "p1",
  name: "LOSARTAN",
  presentation: null,
  imageUpdatedAt: null,
  everyDays: 30,
  quantity: 1,
  startsOn: "2026-01-01",
  endsOn: null,
  notes: null,
  message: null,
  autoNotify: false,
  mensaje: "Hola",
  ultimaCompra: null,
  stock: 5,
  estado: "AL_DIA",
  proxima: "2026-12-30",
  dias: 13,
  ultimoAviso: null,
  avisado: false,
  ...cambios,
});

describe("seguimientos", () => {
  it("arma la vista previa como la API", () => {
    expect(
      armarMensaje("Hola {cliente}! Te toca {producto} el {fecha}.", {
        cliente: "PEREZ, ROSA",
        producto: "LOSARTAN",
        farmacia: "Central",
        fecha: "2026-12-31",
      }),
    ).toBe("Hola Rosa! Te toca LOSARTAN el 31/12.");
  });

  it("marca las llaves que no existen", () => {
    expect(variablesDesconocidas("{cliente} {nombre} {nombre}")).toEqual([
      "nombre",
    ]);
  });

  it("para avisar deja los que se acercan o se pasaron, sin avisar todavía", () => {
    const lista = [
      seguimiento({ id: "a", estado: "AL_DIA", dias: 10 }),
      seguimiento({ id: "b", estado: "PRONTO", dias: 2 }),
      seguimiento({ id: "c", estado: "ATRASADO", dias: -5 }),
      seguimiento({ id: "d", estado: "ATRASADO", dias: -9, avisado: true }),
    ];
    expect(filtrarSeguimientos(lista, "avisar", "").map((s) => s.id)).toEqual([
      "c",
      "b",
    ]);
    expect(filtrarSeguimientos(lista, "todos", "rosa losar")).toHaveLength(4);
    expect(filtrarSeguimientos(lista, "todos", "ibuprofeno")).toHaveLength(0);
    expect(resumenDeSeguimientos(lista)).toMatchObject({
      paraAvisar: 2,
      atrasados: 2,
      activos: 4,
      clientes: 1,
    });
  });

  it("cuenta el último aviso", () => {
    expect(textoDelAviso(null)).toEqual({
      texto: "Nunca se le avisó",
      tono: "gris",
    });
    expect(
      textoDelAviso({
        canal: "AUTOMATICO",
        estado: "ENVIADO",
        fecha: "2026-12-15T14:00:00Z",
        error: null,
      }),
    ).toEqual({ texto: "Aviso automático el 15/12", tono: "verde" });
    expect(
      textoDelAviso({
        canal: "DIRECTO",
        estado: "FALLIDO",
        fecha: "2026-12-15T14:00:00Z",
        error: "x",
      }).tono,
    ).toBe("rojo");
  });
});
