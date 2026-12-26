import type { PrismaService } from "../prisma/prisma.service";
import { ReportFarmaciaData } from "./report-farmacia-data";

describe("informe de crédito: clientes eliminados (SISTEMA-200)", () => {
  const cliente = (id: string, active: boolean) => ({
    id,
    name: id,
    active,
    creditEnabled: true,
    creditLimitMinor: 1000n,
    allowCreditWithOverdueDebt: false,
  });

  it("un eliminado sin saldo no cuenta; con saldo, sí", async () => {
    const prisma = {
      customer: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            cliente("activo", true),
            cliente("eliminado", false),
            cliente("eliminado-con-deuda", false),
          ]),
      },
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce([{ id: "eliminado-con-deuda", balance: 500n }])
        .mockResolvedValueOnce([]),
    } as unknown as PrismaService;
    const filas = await new ReportFarmaciaData(prisma).credito("org");
    expect(filas.map(({ id }) => id)).toEqual([
      "activo",
      "eliminado-con-deuda",
    ]);
  });
});
