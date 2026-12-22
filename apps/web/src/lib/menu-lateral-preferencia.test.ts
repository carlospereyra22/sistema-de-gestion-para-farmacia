import { afterEach, describe, expect, it, vi } from "vitest";
import {
  guardarPreferenciaMenu,
  leerPreferenciaMenu,
  menuAbiertoAlEntrar,
} from "./menu-lateral-preferencia";

describe("preferencia del menú lateral", () => {
  afterEach(() => vi.unstubAllGlobals());

  const almacen = () => {
    const datos = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => datos.get(k) ?? null,
        setItem: (k: string, v: string) => void datos.set(k, v),
      },
    });
  };

  it("recuerda lo que eligió cada usuario", () => {
    almacen();
    guardarPreferenciaMenu("Ana@Farmacia.com", "cerrado");
    guardarPreferenciaMenu("luis@farmacia.com", "abierto");
    expect(leerPreferenciaMenu("ana@farmacia.com")).toBe("cerrado");
    expect(leerPreferenciaMenu("luis@farmacia.com")).toBe("abierto");
    expect(leerPreferenciaMenu("otra@farmacia.com")).toBeUndefined();
  });

  it("si el navegador no deja guardar, no rompe", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("bloqueado");
        },
        setItem: () => {
          throw new Error("bloqueado");
        },
      },
    });
    expect(() => guardarPreferenciaMenu("ana", "abierto")).not.toThrow();
    expect(leerPreferenciaMenu("ana")).toBeUndefined();
  });

  it("arranca como lo dejó; en pantallas chicas siempre cerrado", () => {
    const grande = { grande: true, chica: false };
    const mediana = { grande: false, chica: false };
    const chica = { grande: false, chica: true };
    expect(menuAbiertoAlEntrar(undefined, grande)).toBe(true);
    expect(menuAbiertoAlEntrar(undefined, mediana)).toBe(false);
    expect(menuAbiertoAlEntrar("cerrado", grande)).toBe(false);
    expect(menuAbiertoAlEntrar("abierto", mediana)).toBe(true);
    // Aunque lo haya dejado abierto, en una pantalla chica arranca replegado
    // (SISTEMA-182).
    expect(menuAbiertoAlEntrar("abierto", chica)).toBe(false);
  });
});
