import { describe, expect, it } from "vitest";
import { FiscalCertificateSetup } from "./fiscal-certificate-setup";
import type { FiscalCredentialStatus } from "./lib/api";
import { dibujar } from "./lib/vinculo-de-ejemplo";

const guardado = (
  cambios: Partial<FiscalCredentialStatus> = {},
): FiscalCredentialStatus => ({
  environment: "PRODUCTION",
  storage: "AES256_GCM",
  issuanceEnabled: false,
  version: 0,
  hasRequest: false,
  hasCertificate: false,
  holderCuit: "",
  representedCuit: "30711111118",
  profileMatches: true,
  fingerprint: null,
  expiresAt: null,
  status: "EMPTY",
  ...cambios,
});
const pantalla = (
  estado?: FiscalCredentialStatus,
  ambiente: "PRODUCTION" | "HOMOLOGATION" = "PRODUCTION",
) =>
  dibujar(
    <FiscalCertificateSetup
      token="t"
      organizationId="o"
      environment={ambiente}
    />,
    {
      leido: estado ? { [`certificado|${ambiente}`]: estado } : {},
      puesto: { [`certificado.cuit.${ambiente}`]: "30711111118" },
    },
  );
const boton = (html: string, texto: string) =>
  html.match(new RegExp(`<button[^>]*>(?:(?!</button>).)*${texto}`))?.[0];
const PEDIDO = {
  version: 1,
  hasRequest: true,
  holderCuit: "30711111118",
  status: "REQUEST_PREPARED" as const,
};

describe("conseguir el certificado de la empresa (SISTEMA-97 y SISTEMA-207)", () => {
  it("sin haber leído la configuración no deja tocar nada", () => {
    const html = pantalla();
    expect(html).toContain("Cargando la configuración");
    expect(html).not.toContain('type="file"');
  });

  it("en la real guía por los certificados digitales de ARCA, no por WSASS", () => {
    const html = pantalla(guardado());
    for (const dato of [
      "«Administración de Certificados Digitales»",
      "«Agregar Alias»",
      "«Nueva Relación»",
      "«Facturación Electrónica»",
      "30-71111111-8",
      "«Agregar Certificado»",
      "wsaa_obtener_certificado_produccion.pdf",
    ])
      expect(html).toContain(dato);
    expect(html).not.toContain("WSASS");
    expect(boton(html, "Descargar el pedido")).not.toContain("disabled=");
    // El certificado se sube recién cuando hay un pedido.
    expect(html).toContain("Primero descargá el pedido (paso 1).");
    expect(html).not.toContain("Reemplazar");
  });

  it("en la de prueba guía por WSASS", () => {
    const html = pantalla(
      guardado({ environment: "HOMOLOGATION" }),
      "HOMOLOGATION",
    );
    expect(html).toContain("WSASS");
    expect(html).toContain("gestion-pruebas");
    expect(html).toContain("wsfe");
    expect(html).not.toContain("Administración de Certificados Digitales");
  });

  it("con el pedido hecho lo baja de nuevo y espera el archivo de ARCA", () => {
    const html = pantalla(guardado(PEDIDO));
    expect(boton(html, "Volver a descargar el pedido")).toBeDefined();
    expect(html).toContain("Todavía no elegiste ninguno.");
    expect(boton(html, "Guardar el certificado")).toContain('disabled=""');
    // Es el mismo pedido: no se reemplaza nada.
    expect(html).not.toContain("Reemplazar");
  });

  it("si ya hay uno cargado, o el pedido era de otro CUIT, pide confirmar", () => {
    expect(
      pantalla(guardado({ ...PEDIDO, version: 2, hasCertificate: true })),
    ).toContain("Reemplazar el certificado que está cargado.");
    const otro = pantalla(guardado({ ...PEDIDO, holderCuit: "20111111112" }));
    expect(otro).toContain("Reemplazar el pedido anterior.");
    expect(boton(otro, "Descargar el pedido")).toContain('disabled=""');
  });
});
