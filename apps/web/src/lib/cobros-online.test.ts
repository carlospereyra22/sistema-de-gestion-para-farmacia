import { describe, expect, it } from "vitest";

import {
  clavesGuardadas,
  clavesParaEnviar,
  faltaEnClaves,
  pasosDeCobro,
} from "./cobros-online";
import type { ConexionDeCobros } from "./cobros-online-api";

type Conexion = NonNullable<ConexionDeCobros["conexion"]>;

const conexion = (cambios: Partial<Conexion> = {}): Conexion => ({
  estado: "ACTIVA",
  cuenta: "comercio-1",
  procesador: "P-1",
  clavePublica: null,
  conectadaAt: "2026-12-28T12:00:00.000Z",
  verificadaAt: "2026-12-28T12:00:00.000Z",
  catalogo: false,
  ...cambios,
});
const datos = (cambios: Partial<ConexionDeCobros> = {}): ConexionDeCobros => ({
  proveedor: "MODO",
  habilitado: true,
  cobraEnLaTienda: true,
  entorno: "PRUEBA",
  conexion: null,
  primerCobro: false,
  ...cambios,
});
const estados = (cambios: Partial<ConexionDeCobros>) =>
  pasosDeCobro(datos(cambios)).pasos.map(({ estado }) => estado);

describe("pasos para cobrar con MODO", () => {
  it("lleva de a un paso, sin saltear", () => {
    expect(estados({})).toEqual(["pendiente", "bloqueado", "bloqueado"]);
    expect(estados({ conexion: conexion() })).toEqual([
      "completo",
      "pendiente",
      "bloqueado",
    ]);
    const prendida = conexion({ catalogo: true });
    expect(estados({ conexion: prendida })).toEqual([
      "completo",
      "completo",
      "pendiente",
    ]);
    expect(
      pasosDeCobro(datos({ conexion: prendida, primerCobro: true })).titulo,
    ).toBe("Tu tienda ya cobra con MODO");
  });

  it("si rechazaron las claves lo dice y no deja seguir", () => {
    const guia = pasosDeCobro(
      datos({ conexion: conexion({ estado: "REVINCULAR", catalogo: true }) }),
    );
    expect(guia.pasos.map(({ estado }) => estado)).toEqual([
      "problema",
      "bloqueado",
      "bloqueado",
    ]);
    expect(guia.proximo).toMatch(/rechazó las claves/);
  });

  it("Payway conectada no promete un cobro que todavía no está", () => {
    const guia = pasosDeCobro(
      datos({
        proveedor: "PAYWAY",
        cobraEnLaTienda: false,
        conexion: conexion(),
      }),
    );
    expect(guia.titulo).toBe("La cuenta de Payway está conectada");
    expect(guia.proximo).toMatch(/todavía no cobra con Payway/);
  });

  it("Payway avisa que no cobra antes de cargar las claves", () => {
    const guia = pasosDeCobro(
      datos({ proveedor: "PAYWAY", cobraEnLaTienda: false, conexion: null }),
    );
    expect(guia.titulo).toBe("La tienda todavía no cobra con Payway");
    expect(guia.proximo).toMatch(/dejar la cuenta conectada/);
  });
});

describe("claves de la cuenta", () => {
  it("la contraseña guardada no se pide otra vez, salvo que cambie la cuenta", () => {
    const guardada = conexion();
    const escritas = clavesGuardadas(guardada);
    expect(escritas).toMatchObject({ cuenta: "comercio-1", clave: "" });
    expect(faltaEnClaves("MODO", escritas, guardada)).toBeUndefined();
    expect(
      faltaEnClaves("MODO", { ...escritas, cuenta: "comercio-2" }, guardada),
    ).toBe("Completá «Contraseña».");
    expect(faltaEnClaves("MODO", clavesGuardadas(null), null)).toBe(
      "Completá «Usuario».",
    );
  });

  it("manda sólo los datos de ese proveedor y sin espacios", () => {
    expect(
      clavesParaEnviar("MODO", {
        cuenta: " comercio-1 ",
        clave: "",
        clavePublica: "no va",
        procesador: " P-1 ",
      }),
    ).toEqual({ cuenta: "comercio-1", procesador: "P-1" });
    expect(
      clavesParaEnviar("PAYWAY", {
        cuenta: "123",
        clave: " privada ",
        clavePublica: "publica",
        procesador: "no va",
      }),
    ).toEqual({ cuenta: "123", clave: "privada", clavePublica: "publica" });
  });
});
