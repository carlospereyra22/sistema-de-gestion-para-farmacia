import {
  CODIGO_VALIDO,
  ROLES_CONTADOR,
  accesoDeRoles,
  estadoDeInvitacion,
  huellaDeCodigo,
  nuevoCodigo,
  vencimientoDesde,
} from "./contador-reglas";

describe("link del contador", () => {
  it("genera códigos largos, distintos y con el formato del link", () => {
    const uno = nuevoCodigo();
    const otro = nuevoCodigo();
    expect(uno).not.toBe(otro);
    expect(CODIGO_VALIDO.test(uno)).toBe(true);
    expect(CODIGO_VALIDO.test(`${uno}x`)).toBe(false);
  });

  it("guarda sólo la huella del código", () => {
    const codigo = nuevoCodigo();
    expect(huellaDeCodigo(codigo)).toMatch(/^[0-9a-f]{64}$/);
    expect(huellaDeCodigo(codigo)).not.toContain(codigo);
  });

  it("vale siete días y una sola vez", () => {
    const ahora = new Date("2026-12-14T12:00:00.000Z");
    const expiraAt = vencimientoDesde(ahora);
    expect(expiraAt.toISOString()).toBe("2026-12-21T12:00:00.000Z");
    const base = { usadaAt: null, revocadaAt: null, expiraAt };
    expect(estadoDeInvitacion(base, ahora)).toBe("VIGENTE");
    expect(estadoDeInvitacion(base, expiraAt)).toBe("VENCIDA");
    expect(estadoDeInvitacion({ ...base, usadaAt: ahora }, ahora)).toBe(
      "USADA",
    );
    expect(estadoDeInvitacion({ ...base, revocadaAt: ahora }, ahora)).toBe(
      "ANULADA",
    );
  });

  it("el contador sólo ve Finanzas; modificar suma los permisos de operar", () => {
    expect(ROLES_CONTADOR.VER.permisos).toEqual([
      "TREASURY_READ",
      "ACCOUNTING_READ",
    ]);
    expect(ROLES_CONTADOR.MODIFICAR.permisos).toEqual([
      "TREASURY_READ",
      "TREASURY_MANAGE",
      "ACCOUNTING_READ",
      "ACCOUNTING_MANAGE",
    ]);
    expect(accesoDeRoles(["CONTADOR_LECTURA"])).toBe("VER");
    expect(accesoDeRoles(["CONTADOR_LECTURA", "CONTADOR"])).toBe("MODIFICAR");
    expect(accesoDeRoles(["ADMIN"])).toBeNull();
  });
});
