import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./api-fetch";
import { marcarEnLinea } from "./conectividad";
import {
  conTokenVigente,
  empezarSesionDeToken,
  registrarTokenRenovado,
  renovarTrasRechazo,
  tokenVigente,
  usarRenovador,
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

describe("permiso vencido con la sesión abierta (SISTEMA-194)", () => {
  const con = (token: string) => ({ Authorization: `Bearer ${token}` });
  let dejar = () => {};

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    marcarEnLinea();
    empezarSesionDeToken("t1");
    vi.advanceTimersByTime(16 * 60_000);
  });
  afterEach(() => {
    dejar();
    empezarSesionDeToken(undefined);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** La API sólo acepta `bueno`; los demás permisos están vencidos. */
  const api = (bueno: string) => {
    const fetch = vi.fn((_url: string, init?: RequestInit) =>
      Promise.resolve(
        new Headers(init?.headers).get("authorization") === `Bearer ${bueno}`
          ? Response.json({ ok: true })
          : Response.json({ message: "Tu sesión venció." }, { status: 401 }),
      ),
    );
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };

  it("renueva una vez y repite el pedido: la pantalla no ve el error", async () => {
    const fetch = api("t2");
    const renovar = vi.fn(() => {
      registrarTokenRenovado("t2");
      return Promise.resolve();
    });
    dejar = usarRenovador(renovar);

    const venta = await apiFetch("/ventas", {
      method: "POST",
      body: "{}",
      headers: con("t1"),
    });

    expect(venta.status).toBe(200);
    expect(renovar).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1]![1]).toMatchObject({
      method: "POST",
      body: "{}",
    });
  });

  it("si otro pedido ya la renovó, sólo se repite", async () => {
    const renovar = vi.fn(() => Promise.resolve());
    dejar = usarRenovador(renovar);
    registrarTokenRenovado("t2");
    const headers = await renovarTrasRechazo(con("t1"));
    expect(headers?.get("authorization")).toBe("Bearer t2");
    expect(renovar).not.toHaveBeenCalled();
  });

  it("con la sesión cerrada de verdad no insiste", async () => {
    const fetch = api("ninguno");
    // Lo que hace la app cuando la renovación contesta «vencida»: va al ingreso.
    dejar = usarRenovador(() => {
      empezarSesionDeToken(undefined);
      return Promise.resolve();
    });
    const respuesta = await apiFetch("/x", { headers: con("t1") });
    expect(respuesta.status).toBe(401);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("un permiso recién renovado o de otra sesión no se renueva", async () => {
    const renovar = vi.fn(() => Promise.resolve());
    dejar = usarRenovador(renovar);
    expect(await renovarTrasRechazo(con("soporte"))).toBeUndefined();
    expect(await renovarTrasRechazo(undefined)).toBeUndefined();
    registrarTokenRenovado("t2");
    expect(await renovarTrasRechazo(con("t2"))).toBeUndefined();
    expect(renovar).not.toHaveBeenCalled();
  });
});
