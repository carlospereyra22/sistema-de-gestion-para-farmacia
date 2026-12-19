import { HttpException } from "@nestjs/common";

import {
  CORREOS_POR_DIRECCION,
  LimiteDeCorreos,
  VENTANA_CORREOS_MS,
  clavesDeCorreo,
} from "./limite-correos";
import { hashDelSecreto } from "./portal-sesion";
import {
  decisionGoogle,
  errorDeContrasena,
  hashDelToken,
  linkDelCatalogo,
  notaDelClienteRegistrado,
  nuevoToken,
  validarRegistro,
} from "./registro-portal";

describe("registro del catálogo (SISTEMA-172)", () => {
  it("valida y limpia el formulario", () => {
    expect(
      validarRegistro({
        name: "  Ana   Pérez ",
        email: " Ana@Correo.COM ",
        password: "12345678",
      }),
    ).toEqual({ ok: true, name: "Ana Pérez", email: "ana@correo.com" });
    expect(
      validarRegistro({ name: " ", email: "a@b.com", password: "12345678" }),
    ).toEqual({ ok: false, error: "Escribí tu nombre." });
    expect(
      validarRegistro({ name: "Ana", email: "a@b", password: "12345678" }),
    ).toEqual({ ok: false, error: "Revisá el correo." });
    expect(
      validarRegistro({ name: "Ana", email: "a@b.com", password: "1234567" }),
    ).toEqual({
      ok: false,
      error: "La contraseña lleva al menos 8 caracteres.",
    });
  });

  it("una contraseña de puros espacios no sirve", () => {
    expect(errorDeContrasena("        ")).toBe(
      "La contraseña no puede ser sólo espacios.",
    );
    expect(errorDeContrasena("x".repeat(201))).toBe(
      "La contraseña es demasiado larga.",
    );
    expect(errorDeContrasena("contraseña")).toBeNull();
  });

  it("el link lleva un secreto largo y a la base va sólo su hash", () => {
    const { token, hash } = nuevoToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).toBe(hashDelSecreto(token));
    expect(hashDelToken(token)).toBe(hash);
    expect(hashDelToken("corto")).toBeNull();
    expect(hashDelToken(123)).toBeNull();
  });

  it("arma el link con el origen del servidor", () => {
    expect(
      linkDelCatalogo("https://catalogo.test/", "sol", "confirmar", "abc"),
    ).toBe("https://catalogo.test/sol/confirmar?token=abc");
    expect(linkDelCatalogo("http://localhost:5175", "sol", "ingresar")).toBe(
      "http://localhost:5175/sol/ingresar",
    );
  });

  it("anota en el cliente cuándo se registró, con la fecha de Argentina", () => {
    // 02:00 UTC del 20/12 todavía es 19/12 en Argentina.
    const fecha = new Date("2026-12-20T02:00:00Z");
    expect(notaDelClienteRegistrado(fecha, "EMAIL")).toBe(
      "Se registró en el catálogo el 19/12/2026.",
    );
    expect(notaDelClienteRegistrado(fecha, "GOOGLE")).toBe(
      "Se registró en el catálogo con Google el 19/12/2026.",
    );
  });

  describe("ingreso con Google", () => {
    it("ya vinculado: ingresa aunque el registro esté cerrado", () => {
      expect(
        decisionGoogle({
          porCuenta: { id: "u1" },
          porCorreo: { id: "u1", googleSub: "g1" },
          registroAbierto: false,
        }),
      ).toEqual({ tipo: "INGRESAR", portalUserId: "u1" });
    });

    it("usuario de la farmacia con ese correo: se vincula", () => {
      expect(
        decisionGoogle({
          porCuenta: null,
          porCorreo: { id: "u2", googleSub: null },
          registroAbierto: false,
        }),
      ).toEqual({ tipo: "VINCULAR", portalUserId: "u2" });
    });

    it("no pisa otra cuenta de Google ya vinculada", () => {
      expect(
        decisionGoogle({
          porCuenta: null,
          porCorreo: { id: "u2", googleSub: "otra" },
          registroAbierto: true,
        }),
      ).toEqual({ tipo: "OTRA_CUENTA" });
    });

    it("nadie con ese correo: se crea sólo con el registro abierto", () => {
      const base = { porCuenta: null, porCorreo: null };
      expect(decisionGoogle({ ...base, registroAbierto: true })).toEqual({
        tipo: "CREAR",
      });
      expect(decisionGoogle({ ...base, registroAbierto: false })).toEqual({
        tipo: "CERRADO",
      });
    });
  });

  describe("tope de correos", () => {
    it("corta al llegar al tope por dirección y vuelve a dejar pasada la ventana", () => {
      const limite = new LimiteDeCorreos();
      const claves = clavesDeCorreo("registro", "org", "a@b.com");
      for (let i = 0; i < CORREOS_POR_DIRECCION; i++) limite.contar(claves, 0);
      expect(() => limite.contar(claves, 1000)).toThrow(HttpException);
      // Otra dirección de la misma farmacia sigue pudiendo.
      expect(() =>
        limite.contar(clavesDeCorreo("registro", "org", "c@d.com"), 1000),
      ).not.toThrow();
      expect(() => limite.contar(claves, VENTANA_CORREOS_MS + 1)).not.toThrow();
    });

    it("corta a la farmacia entera aunque cada dirección sea distinta", () => {
      const limite = new LimiteDeCorreos();
      const tope = clavesDeCorreo("recuperar", "org", "x")[1]!.tope;
      for (let i = 0; i < tope; i++)
        limite.contar(clavesDeCorreo("recuperar", "org", `${i}@b.com`), 0);
      expect(() =>
        limite.contar(clavesDeCorreo("recuperar", "org", "otro@b.com"), 0),
      ).toThrow("Ya te mandamos varios correos");
      // Un pedido rechazado no se cuenta.
      expect(() =>
        limite.contar(clavesDeCorreo("recuperar", "otra", "otro@b.com"), 0),
      ).not.toThrow();
    });
  });
});
