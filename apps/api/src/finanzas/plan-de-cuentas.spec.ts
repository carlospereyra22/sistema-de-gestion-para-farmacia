import type { Prisma } from "@prisma/client";
import { ContabilidadService } from "./contabilidad.service";
import { PLAN_INICIAL, codigoLibre, esImputable } from "./plan-de-cuentas";

type Cuenta = {
  id: string;
  codigo: string;
  sistema: string | null;
  imputable: boolean;
};

/** Un tx de mentira que guarda el plan en memoria. */
function planEnMemoria(inicial: Cuenta[]) {
  const cuentas = [...inicial];
  const creadas: string[] = [];
  const tx = {
    cuentaContable: {
      findMany: () => Promise.resolve(cuentas.map((cuenta) => ({ ...cuenta }))),
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: { sistema: string };
      }) => {
        const cuenta = cuentas.find((item) => item.id === where.id)!;
        cuenta.sistema = data.sistema;
        return Promise.resolve(cuenta);
      },
      create: ({
        data,
      }: {
        data: { codigo: string; sistema: string | null; imputable: boolean };
      }) => {
        const cuenta = { id: `nueva-${data.codigo}`, ...data };
        cuentas.push(cuenta);
        creadas.push(data.codigo);
        return Promise.resolve(cuenta);
      },
    },
  } as unknown as Prisma.TransactionClient;
  return { tx, cuentas, creadas };
}

describe("Plan de cuentas de una farmacia que ya lo tenía", () => {
  // El plan de antes de agregar amortizaciones, préstamos, retiros y lo que
  // pasa entre empresas.
  const NUEVAS = new Set([
    "1.1.02.04",
    "1.1.05",
    "1.1.05.01",
    "1.2.01.03",
    "1.2.01.04",
    "1.2.01.90",
    "2.1.01.02",
    "2.1.04",
    "2.1.04.01",
    "2.1.04.02",
    "2.2",
    "2.2.01",
    "3.1.02",
    "4.2.02",
    "5.2.05",
    "5.3.09",
    "5.3.10",
    "5.3.11",
    "5.5",
    "5.5.01",
  ]);
  const anterior = (): Cuenta[] =>
    PLAN_INICIAL.filter((cuenta) => !NUEVAS.has(cuenta.codigo)).map(
      (cuenta) => ({
        id: cuenta.codigo,
        codigo: cuenta.codigo,
        sistema: cuenta.sistema ?? null,
        imputable: esImputable(cuenta.codigo, PLAN_INICIAL),
      }),
    );

  it("recibe las cuentas nuevas, con madres que agrupan e hijas imputables", async () => {
    const { tx, cuentas, creadas } = planEnMemoria(anterior());
    await ContabilidadService.asegurarPlan(tx, "org");
    expect(new Set(creadas)).toEqual(NUEVAS);
    expect(cuentas.find((cuenta) => cuenta.codigo === "5.5")?.imputable).toBe(
      false,
    );
    expect(
      cuentas.find((cuenta) => cuenta.codigo === "5.5.01")?.imputable,
    ).toBe(true);
  });

  it("no duplica nada si se vuelve a preparar", async () => {
    const memoria = planEnMemoria(anterior());
    await ContabilidadService.asegurarPlan(memoria.tx, "org");
    const antes = memoria.creadas.length;
    await ContabilidadService.asegurarPlan(memoria.tx, "org");
    expect(memoria.creadas.length).toBe(antes);
  });

  it("no cuelga cuentas de una que la farmacia usa para imputar", async () => {
    // La farmacia ya había creado su propia "2.2" para imputar.
    const conHojaPropia = anterior();
    conHojaPropia.push({
      id: "propia",
      codigo: "2.2",
      sistema: null,
      imputable: true,
    });
    const otra = planEnMemoria(conHojaPropia);
    await ContabilidadService.asegurarPlan(otra.tx, "org");
    expect(otra.creadas).not.toContain("2.2");
    expect(otra.creadas).not.toContain("2.2.01");
  });

  it("si el código ya es de una cuenta propia, la del sistema va al siguiente libre", async () => {
    // El alta de cuentas sugiere justo el número que después usó el sistema.
    const propias: Cuenta[] = [
      { id: "cheques", codigo: "1.1.02.04", sistema: null, imputable: true },
      { id: "convenios", codigo: "1.1.02.05", sistema: null, imputable: false },
    ];
    const { tx, cuentas } = planEnMemoria([...anterior(), ...propias]);
    // La segunda vez no la repite.
    for (let vez = 0; vez < 2; vez += 1) {
      await ContabilidadService.asegurarPlan(tx, "org");
      expect(cuentas).toEqual(expect.arrayContaining(propias));
      const codigos = (sistema: string) =>
        cuentas
          .filter((cuenta) => cuenta.sistema === sistema)
          .map((cuenta) => cuenta.codigo);
      expect(codigos("CREDITOS_EMPRESAS")).toEqual(["1.1.02.06"]);
      expect(codigos("DEUDAS_EMPRESAS")).toEqual(["2.1.01.02"]);
    }
  });
});

describe("codigoLibre", () => {
  it("busca entre las hermanas, con el mismo ancho", () => {
    const ocupados = new Set(["1.1.02.04", "1.1.02.09", "1.1.02.10", "3.99"]);
    expect(codigoLibre("1.1.02.03", ocupados)).toBe("1.1.02.03");
    expect(codigoLibre("1.1.02.04", ocupados)).toBe("1.1.02.05");
    expect(codigoLibre("1.1.02.09", ocupados)).toBe("1.1.02.11");
    expect(codigoLibre("3.99", ocupados)).toBe("3.100");
  });
});
