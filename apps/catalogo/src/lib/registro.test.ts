import { describe, expect, it } from "vitest";

import {
  conVolver,
  destinoTrasIngresar,
  errorDeContrasenaNueva,
  errorDeRegistro,
} from "./registro";

describe("registro del catálogo (SISTEMA-172)", () => {
  const bien = {
    name: "Ana",
    email: "ana@correo.com",
    password: "secreta123",
    repetida: "secreta123",
  };

  it("deja enviar un formulario completo", () => {
    expect(errorDeRegistro(bien)).toBeNull();
  });

  it("avisa qué falta, en orden", () => {
    expect(errorDeRegistro({ ...bien, name: "  " })).toBe("Escribí tu nombre.");
    expect(errorDeRegistro({ ...bien, email: "ana@correo" })).toBe(
      "Revisá el correo.",
    );
    expect(
      errorDeRegistro({ ...bien, password: "corta", repetida: "corta" }),
    ).toBe("La contraseña lleva al menos 8 caracteres.");
    expect(errorDeRegistro({ ...bien, repetida: "otra1234" })).toBe(
      "Las dos contraseñas no coinciden.",
    );
  });

  it("una contraseña de espacios no sirve", () => {
    expect(errorDeContrasenaNueva("        ", "        ")).toBe(
      "La contraseña no puede ser sólo espacios.",
    );
  });

  it("vuelve al carrito si venía de ahí", () => {
    expect(destinoTrasIngresar("sol", "carrito")).toBe("/sol/carrito");
    expect(destinoTrasIngresar("sol", null)).toBe("/sol");
    expect(conVolver("/sol/registrarme", "carrito")).toBe(
      "/sol/registrarme?volver=carrito",
    );
    expect(conVolver("/sol/registrarme", "otra")).toBe("/sol/registrarme");
  });
});
