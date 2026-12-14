import {
  buscarPorIdentificador,
  datosParaGuardar,
  nombreVisible,
  normalizarDocumento,
  normalizarUsuario,
} from "./datos-personales";

describe("datos del empleado (SISTEMA-152)", () => {
  it("el usuario va en minúsculas y sin espacios ni arroba", () => {
    expect(normalizarUsuario(" JPerez ")).toBe("jperez");
    expect(() => normalizarUsuario("juan perez")).toThrow();
    expect(() => normalizarUsuario("juan@farmacia")).toThrow();
    expect(() => normalizarUsuario("jp")).toThrow();
  });

  it("el documento queda sin puntos", () => {
    expect(normalizarDocumento("30.123.456")).toBe("30123456");
    expect(normalizarDocumento("  ")).toBeNull();
    expect(() => normalizarDocumento("12")).toThrow();
  });

  it("guarda sólo los campos que vinieron", () => {
    expect(datosParaGuardar({ firstName: " Juan ", username: "" })).toEqual({
      firstName: "Juan",
      username: null,
    });
  });

  it("sin nombre visible usa nombre y apellido", () => {
    expect(
      nombreVisible(undefined, { firstName: "Juan", lastName: "Pérez" }),
    ).toBe("Juan Pérez");
    expect(nombreVisible("Juancito", { firstName: "Juan" })).toBe("Juancito");
  });

  it("al entrar, con arroba busca el correo y sin arroba el usuario", () => {
    expect(buscarPorIdentificador("Juan@Farmacia.com")).toEqual({
      email: "juan@farmacia.com",
    });
    expect(buscarPorIdentificador(" JPerez ")).toEqual({ username: "jperez" });
  });
});
