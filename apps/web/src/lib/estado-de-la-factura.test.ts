import { describe, expect, it } from "vitest";
import { avisoDeLaFactura } from "./estado-de-la-factura";

describe("qué se dice de la factura que no salió", () => {
  it("autorizada no avisa nada", () => {
    expect(avisoDeLaFactura({ status: "AUTHORIZED", detail: null })).toBeNull();
  });
  it.each(["QUEUED", "PENDING", "UNCERTAIN", "REVIEW"] as const)(
    "%s aclara que el cobro quedó registrado y que no se cobre otra vez",
    (status) => {
      const aviso = avisoDeLaFactura({ status, detail: null })!;
      expect(aviso.texto).toContain("El cobro quedó registrado");
      expect(aviso.texto.toLowerCase()).toContain("no vuelvas a cobrar");
    },
  );
  it("rechazada por el receptor dice qué revisar", () => {
    expect(
      avisoDeLaFactura({
        status: "REJECTED",
        detail: "10243: Condicion IVA receptor no valida para la clase",
      })!.texto,
    ).toContain("Revisá la condición frente al IVA");
    expect(
      avisoDeLaFactura({ status: "REJECTED", detail: "10048: importes" })!
        .texto,
    ).not.toContain("condición frente al IVA");
  });
  it("en espera de caja dice dónde se destraba", () => {
    expect(avisoDeLaFactura({ status: "HELD", detail: null })!.texto).toContain(
      "Cobros pendientes",
    );
  });
});
