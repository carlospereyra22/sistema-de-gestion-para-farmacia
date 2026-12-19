import { describe, expect, it } from "vitest";

import { ayudaDelRegistro, origenDelUsuario } from "./catalogo-registro";

describe("registro de clientes del catálogo (SISTEMA-172)", () => {
  it("la ayuda dice con qué se pueden registrar", () => {
    expect(
      ayudaDelRegistro({ correoConfigurado: true, googleConfigurado: true }),
    ).toContain("Con su correo (confirmándolo) o con Google.");
    expect(ayudaDelRegistro({ googleConfigurado: true })).toContain(
      "sólo con Google",
    );
    expect(ayudaDelRegistro({ correoConfigurado: true })).toContain(
      "Google todavía no está configurado",
    );
    expect(ayudaDelRegistro({})).toContain("en la PC de prueba");
  });

  it("muestra cómo se creó cada usuario", () => {
    expect(origenDelUsuario("PHARMACY", false)).toBe("Lo creó la farmacia");
    expect(origenDelUsuario(undefined, undefined)).toBe("Lo creó la farmacia");
    expect(origenDelUsuario("PHARMACY", true)).toBe(
      "Lo creó la farmacia · entra con Google",
    );
    expect(origenDelUsuario("EMAIL", false)).toBe("Se registró solo");
    expect(origenDelUsuario("GOOGLE", true)).toBe("Se registró con Google");
  });
});
