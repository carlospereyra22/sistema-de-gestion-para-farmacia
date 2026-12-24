import { RUBROS } from "@gestion/contracts";

import {
  mismoCuit,
  motivoParaNoRecibir,
  nombreDeEmpresa,
} from "./empresas-del-dueno";

const AHORA = new Date("2026-12-24T15:00:00.000Z");
const dia = (texto: string) => new Date(`${texto}T00:00:00.000Z`);
const abono = {
  exempt: false,
  suspendedAt: null,
  cancelledAt: null,
  trialEndsAt: null,
  paidThrough: dia("2026-12-31"),
  extendedUntil: null,
};

describe("empresas del mismo dueño (SISTEMA-203)", () => {
  // Recorre los rubros del sistema: uno que se sume mañana entra solo.
  it.each(RUBROS.map(({ codigo }) => codigo))(
    "una empresa nueva del rubro %s puede recibir sin configurar nada",
    (rubro) => {
      const nueva = RUBROS.find(({ codigo }) => codigo === rubro)!;
      expect(
        motivoParaNoRecibir(
          { rubro, modulosApagados: nueva.apagados, subscription: abono },
          AHORA,
        ),
      ).toBeNull();
    },
  );

  it("con Transferencias apagado o el abono vencido dice por qué no puede", () => {
    const empresa = { rubro: "PANALERA" as const, subscription: abono };
    expect(
      motivoParaNoRecibir(
        { ...empresa, modulosApagados: ["TRANSFERENCIAS"] },
        AHORA,
      ),
    ).toBe("Tiene apagado el módulo Transferencias.");
    expect(
      motivoParaNoRecibir(
        {
          ...empresa,
          modulosApagados: [],
          subscription: { ...abono, paidThrough: dia("2026-11-30") },
        },
        AHORA,
      ),
    ).toBe("No tiene el abono al día.");
  });

  it("sin abono cargado, exenta o en los días de gracia puede recibir", () => {
    const empresa = { rubro: "FARMACIA" as const, modulosApagados: [] };
    for (const subscription of [
      null,
      { ...abono, paidThrough: null, exempt: true },
      { ...abono, paidThrough: dia("2026-12-20") },
    ])
      expect(
        motivoParaNoRecibir({ ...empresa, subscription }, AHORA),
      ).toBeNull();
  });

  it("compara el CUIT sólo si las dos lo tienen cargado", () => {
    const una = { cuit: "20111111112" };
    expect(mismoCuit(una, { cuit: "20111111112" })).toBe(true);
    expect(mismoCuit(una, { cuit: "27222222223" })).toBe(false);
    expect(mismoCuit(una, { cuit: "" })).toBeNull();
    expect(mismoCuit(una, null)).toBeNull();
    expect(mismoCuit(null, null)).toBeNull();
  });

  it("usa el nombre comercial si lo cargó", () => {
    expect(nombreDeEmpresa({ name: "Juncos SRL" })).toBe("Juncos SRL");
    expect(
      nombreDeEmpresa({
        name: "Juncos SRL",
        ticketHeader: { name: "Farmacia Juncos" },
      }),
    ).toBe("Farmacia Juncos");
  });
});
