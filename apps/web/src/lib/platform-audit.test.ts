import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  platformActionLabel,
  platformActorLabel,
  platformAuditDetail,
  platformAuditGroup,
  platformDateLabel,
} from "./platform-audit";

const NO_SON_REGISTROS =
  /_REQUIRED$|_CREDENTIAL$|_(IA_CATALOGO|IA_GESTION|MERCADO_PAGO|MODO|PAYWAY)$|^FISCAL_(PROVIDER|LINK)$/;

describe("auditoría de plataforma", () => {
  it("traduce las acciones conocidas", () => {
    expect(platformActionLabel("PLATFORM_TOTP_ENROLLED")).toBe(
      "Código configurado",
    );
    expect(platformActionLabel("SOPORTE_ENTRO")).toBe(
      "Entró como usuario (soporte)",
    );
  });

  it("tiene un nombre para todo lo que registra la API (SISTEMA-194)", () => {
    const carpeta = new URL("../../../api/src/platform/", import.meta.url);
    const acciones = readdirSync(carpeta)
      .filter((archivo) => /(?<!\.spec)\.ts$/.test(archivo))
      .flatMap((archivo) =>
        [
          ...readFileSync(new URL(archivo, carpeta), "utf8").matchAll(
            /"((?:PLATFORM|SOPORTE|PADRON|FISCAL)_[A-Z_]+)"/g,
          ),
        ].map(([, accion]) => accion!),
      )
      // Errores, claves de cifrado y prefijos: no son registros.
      .filter((accion) => !NO_SON_REGISTROS.test(accion));
    expect(acciones.length).toBeGreaterThan(25);
    for (const accion of [
      ...acciones,
      "PLATFORM_IA_CATALOGO_ENABLED",
      "PLATFORM_IA_GESTION_DISABLED",
      "PLATFORM_MERCADO_PAGO_ENABLED",
      "PLATFORM_MODO_ENABLED",
      "PLATFORM_PAYWAY_DISABLED",
      "FISCAL_EMPRESA_PASOS",
      "FISCAL_EMPRESA_APROBADA",
      "FISCAL_EMPRESA_CORRECCION_PEDIDA",
      "FISCAL_EMPRESA_PAUSADA",
      "FISCAL_EMPRESA_REANUDADA",
    ])
      expect(platformActionLabel(accion)).not.toBe(accion);
    expect(platformActionLabel("PLATFORM_JUEGOS_DISABLED")).toBe(
      "Juegos: deshabilitado",
    );
  });

  it("muestra tal cual una acción nueva, sin perderla", () => {
    expect(platformActionLabel("OTRA_ACCION")).toBe("OTRA_ACCION");
  });

  it("identifica a quien actuó, o al comando del servidor", () => {
    expect(platformActorLabel("dani@example.com")).toBe("dani@example.com");
    expect(platformActorLabel(null)).toBe("Comando del servidor");
  });

  it("muestra la hora de Argentina", () => {
    expect(platformDateLabel("2026-11-07T02:30:00.000Z")).toContain("23:30");
  });
});

describe("filtro y detalle de la auditoría (SISTEMA-89)", () => {
  it("agrupa cada acción por tipo", () => {
    expect(platformAuditGroup("SOPORTE_ENTRO")).toBe("soporte");
    expect(platformAuditGroup("PLATFORM_PAYMENT_REGISTERED")).toBe("cobros");
    expect(platformAuditGroup("PLATFORM_PLAN_UPDATED")).toBe("cobros");
    expect(platformAuditGroup("PLATFORM_TOTP_VERIFIED")).toBe("accesos");
    expect(platformAuditGroup("PLATFORM_TOKEN_ISSUED")).toBe("accesos");
    expect(platformAuditGroup("PLATFORM_PROMOCION_UPDATED")).toBe("cobros");
    expect(platformAuditGroup("PADRON_CERTIFICADO_CARGADO")).toBe("arca");
    expect(platformAuditGroup("FISCAL_EMPRESA_APROBADA")).toBe("arca");
    expect(platformAuditGroup("PLATFORM_USER_CREATED")).toBe("farmacias");
  });

  it("en facturación muestra el motivo, o de qué certificado o CUIT se trata", () => {
    const detalle = (after: object) =>
      platformAuditDetail({ action: "FISCAL_EMPRESA_APROBADA", after });
    expect(detalle({ cuit: "20111111112", motivo: "Me la mandó." })).toBe(
      "Motivo: Me la mandó.",
    );
    expect(detalle({ nota: "Es de otro CUIT." })).toBe(
      "Se le pidió: Es de otro CUIT.",
    );
    expect(detalle({ alias: "facturacion", cuit: "20111111112" })).toBe(
      "Computador Fiscal facturacion",
    );
    expect(detalle({ cuit: "20111111112" })).toBe("CUIT 20-11111111-2");
    expect(detalle({ environment: "PRODUCTION" })).toBeUndefined();
  });

  it("en soporte muestra a qué usuario se entró", () => {
    expect(
      platformAuditDetail({
        action: "SOPORTE_ENTRO",
        after: { email: "ana@farmacia.com", sessionId: "s1" },
      }),
    ).toBe("Como ana@farmacia.com");
    expect(
      platformAuditDetail({ action: "PLATFORM_USER_CREATED", after: {} }),
    ).toBeUndefined();
    expect(
      platformAuditDetail({
        action: "PLATFORM_ORGANIZATION_SUSPENDED",
        after: { reason: "No paga hace meses" },
      }),
    ).toBe("Motivo: No paga hace meses");
    expect(platformAuditGroup("PLATFORM_ORGANIZATION_SUSPENDED")).toBe(
      "farmacias",
    );
  });
});
