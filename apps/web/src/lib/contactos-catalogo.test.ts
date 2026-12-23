import { describe, expect, it } from "vitest";

import { fechaDeContacto, mailsEnCsv } from "./contactos-catalogo";

describe("contactos del catálogo (SISTEMA-189)", () => {
  it("muestra la fecha en hora argentina", () => {
    expect(fechaDeContacto("2026-12-24T01:30:00.000Z")).toMatch(
      /23\/12\/2026.*22:30/,
    );
  });

  it("no deja que un mail entre a la planilla como fórmula", () => {
    const fecha = "2026-12-23T15:00:00.000Z";
    const csv = mailsEnCsv([
      { mail: "ana@ejemplo.com", fecha },
      { mail: "=1+1@ejemplo.com", fecha },
    ]);
    expect(csv).toContain("\r\nana@ejemplo.com;");
    expect(csv).toContain("\r\n'=1+1@ejemplo.com;");
  });
});
