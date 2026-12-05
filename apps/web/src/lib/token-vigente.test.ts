import { afterEach, describe, expect, it } from "vitest";
import {
  conTokenVigente,
  empezarSesionDeToken,
  registrarTokenRenovado,
  tokenVigente,
} from "./token-vigente";

describe("token vigente (SISTEMA-133: sin recargas al renovar)", () => {
  afterEach(() => empezarSesionDeToken(undefined));

  it("un token anterior de la sesión se cambia por el último renovado", () => {
    empezarSesionDeToken("t1");
    registrarTokenRenovado("t2");
    registrarTokenRenovado("t3");
    expect(tokenVigente("t1")).toBe("t3");
    expect(tokenVigente("t2")).toBe("t3");
    expect(tokenVigente("t3")).toBe("t3");
  });

  it("no toca tokens de otra sesión (soporte, otro usuario)", () => {
    empezarSesionDeToken("t1");
    registrarTokenRenovado("t2");
    expect(tokenVigente("soporte")).toBe("soporte");
  });

  it("una sesión nueva olvida los tokens de la anterior", () => {
    empezarSesionDeToken("t1");
    registrarTokenRenovado("t2");
    empezarSesionDeToken("otro");
    expect(tokenVigente("t1")).toBe("t1");
  });

  it("cambia el encabezado Authorization sin perder los demás", () => {
    empezarSesionDeToken("t1");
    registrarTokenRenovado("t2");
    const headers = new Headers(
      conTokenVigente({
        Authorization: "Bearer t1",
        "Content-Type": "application/json",
      }),
    );
    expect(headers.get("authorization")).toBe("Bearer t2");
    expect(headers.get("content-type")).toBe("application/json");
  });

  it("sin nada que cambiar devuelve los mismos encabezados", () => {
    const propios = { Authorization: "Bearer t1" };
    empezarSesionDeToken("t1");
    expect(conTokenVigente(propios)).toBe(propios);
    registrarTokenRenovado("t2");
    const otros = { Authorization: "Bearer t2" };
    expect(conTokenVigente(otros)).toBe(otros);
    expect(conTokenVigente(undefined)).toBeUndefined();
  });
});
