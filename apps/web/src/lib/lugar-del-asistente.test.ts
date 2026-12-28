import { describe, expect, it } from "vitest";
import {
  BOTON,
  esArrastre,
  estaEnElRincon,
  guardarLugar,
  leerLugar,
  lugarDe,
  lugarDeLaVentanita,
  puntoDe,
} from "./lugar-del-asistente";

const pc = { ancho: 1280, alto: 720 };
const celular = { ancho: 390, alto: 844 };
const chat = { ancho: 368, alto: 576 };

describe("botón del asistente que se corre de lugar (SISTEMA-191)", () => {
  it("un click con pulso no lo mueve; mantenerlo apretado y correrlo, sí", () => {
    expect(esArrastre({ x: 100, y: 100 }, { x: 103, y: 102 })).toBe(false);
    expect(esArrastre({ x: 100, y: 100 }, { x: 100, y: 110 })).toBe(true);
  });

  it("sabe qué taparía en su rincón (SISTEMA-216)", () => {
    // «Guardar y continuar», abajo a la derecha.
    expect(estaEnElRincon({ right: 1260, bottom: 700 }, pc)).toBe(true);
    // A la izquierda o más arriba no molesta.
    expect(estaEnElRincon({ right: 900, bottom: 700 }, pc)).toBe(false);
    expect(estaEnElRincon({ right: 1260, bottom: 600 }, pc)).toBe(false);
  });

  it("queda donde se lo suelta", () => {
    const punto = { x: 640, y: 300 };
    expect(puntoDe(lugarDe(punto, pc), pc)).toEqual(punto);
  });

  it("nunca se sale de la ventana, aunque se lo suelte afuera", () => {
    for (const punto of [
      { x: -500, y: -500 },
      { x: 5000, y: 5000 },
    ]) {
      const { x, y } = puntoDe(lugarDe(punto, pc), pc);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + BOTON.ancho).toBeLessThanOrEqual(pc.ancho);
      expect(y + BOTON.alto).toBeLessThanOrEqual(pc.alto);
    }
  });

  it("si la ventana se achica sigue en el mismo rincón", () => {
    const abajoDerecha = lugarDe({ x: 1208, y: 648 }, pc);
    const chica = { ancho: 800, alto: 600 };
    expect(puntoDe(abajoDerecha, chica)).toEqual({ x: 728, y: 528 });
  });

  it("la ventanita se abre hacia donde hay lugar y entra entera", () => {
    const derecha = lugarDeLaVentanita({ x: 1208, y: 648 }, chat, pc);
    expect(derecha.x + chat.ancho).toBeLessThanOrEqual(1208);
    const izquierda = lugarDeLaVentanita({ x: 12, y: 12 }, chat, pc);
    expect(izquierda.x).toBeGreaterThanOrEqual(12 + BOTON.ancho);
    for (const [ventana, ancho] of [
      [pc, 368],
      [celular, 358],
    ] as const)
      for (const h of [0, 0.3, 0.5, 1])
        for (const v of [0, 0.5, 1]) {
          const tamano = { ancho, alto: chat.alto };
          const { x, y } = lugarDeLaVentanita(
            puntoDe({ h, v }, ventana),
            tamano,
            ventana,
          );
          expect(x).toBeGreaterThanOrEqual(0);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(x + ancho).toBeLessThanOrEqual(ventana.ancho);
          expect(y + tamano.alto).toBeLessThanOrEqual(ventana.alto);
        }
  });

  it("recuerda el lugar en la PC y no se rompe con un dato inválido", () => {
    const datos = new Map<string, string>();
    const almacen = {
      getItem: (clave: string) => datos.get(clave) ?? null,
      setItem: (clave: string, valor: string) => void datos.set(clave, valor),
    };
    expect(leerLugar(almacen)).toBeUndefined();
    guardarLugar({ h: 0.25, v: 1 }, almacen);
    expect(leerLugar(almacen)).toEqual({ h: 0.25, v: 1 });
    for (const malo of ["{", "7", '{"h":"x"}', "null"])
      expect(leerLugar({ getItem: () => malo })).toBeUndefined();
    const bloqueado = () => {
      throw new Error("sin permiso");
    };
    expect(leerLugar({ getItem: bloqueado })).toBeUndefined();
    expect(() =>
      guardarLugar({ h: 0, v: 0 }, { setItem: bloqueado }),
    ).not.toThrow();
  });
});
