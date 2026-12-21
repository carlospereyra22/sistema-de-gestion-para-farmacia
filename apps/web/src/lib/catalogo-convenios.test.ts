import { describe, expect, it } from "vitest";

import {
  convenioParaGuardar,
  estadoDeConvenio,
  formularioVacio,
  resumenDeConvenio,
  type Convenio,
} from "./catalogo-convenios";

describe("convenios del catálogo", () => {
  const base = { ...formularioVacio("2026-12-01"), entity: "Banco de prueba" };

  it("arma un reintegro con porcentaje y tope en centavos", () => {
    expect(
      convenioParaGuardar({ ...base, porcentaje: "20", tope: "10.000" }),
    ).toMatchObject({
      datos: { type: "REINTEGRO", percentBps: 2000, capMinor: "1000000" },
    });
  });

  it("pide lo que falta", () => {
    expect(convenioParaGuardar({ ...base, entity: " " })).toEqual({
      problema: "Escribí el banco o la entidad.",
    });
    expect(convenioParaGuardar(base)).toMatchObject({
      problema: expect.stringMatching(/porcentaje/),
    });
    expect(
      convenioParaGuardar({ ...base, type: "CUOTAS_SIN_INTERES", cuotas: "1" }),
    ).toMatchObject({ problema: expect.stringMatching(/cuotas/) });
    expect(
      convenioParaGuardar({
        ...base,
        porcentaje: "10",
        validTo: "2026-11-30",
      }),
    ).toMatchObject({ problema: expect.stringMatching(/posterior/) });
  });

  it("con MODO o billetera no guarda marca ni tipo de tarjeta", () => {
    const resultado = convenioParaGuardar({
      ...base,
      porcentaje: "15",
      channel: "MODO",
      cardBrand: "visa",
      cardType: "credit_card",
    });
    expect(resultado).toMatchObject({
      datos: { channel: "MODO", cardBrand: null, cardType: null },
    });
  });

  it("resume y muestra el estado", () => {
    const convenio = {
      id: "1",
      entity: "Banco",
      type: "REINTEGRO",
      channel: "TARJETA",
      cardBrand: "naranja",
      percentBps: 2000,
      capMinor: "1000000",
      weekdays: [3],
      issuerName: null,
      vencido: false,
      status: "ACTIVO",
    } as unknown as Convenio;
    expect(resumenDeConvenio(convenio)).toBe(
      "20 % de reintegro · tope $10.000 · Naranja X · Mié",
    );
    expect(estadoDeConvenio(convenio).texto).toBe("Activo");
    expect(estadoDeConvenio({ ...convenio, vencido: true }).texto).toBe(
      "Vencido",
    );
  });
});
