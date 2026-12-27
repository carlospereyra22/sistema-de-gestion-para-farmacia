import { CashService } from "./cash.service";

function setup(roleCode = "CASHIER") {
  const member = {
    active: true,
    roles: [
      {
        role: {
          code: roleCode,
          permissions: [{ permission: { code: "CASH_READ" } }],
        },
      },
    ],
  };
  const prisma = {
    userOrganization: {
      findUnique: jest.fn().mockResolvedValue(member),
      findUniqueOrThrow: jest.fn().mockResolvedValue(member),
      findMany: jest.fn().mockResolvedValue([
        { userId: "opener", displayName: "Ana" },
        { userId: "closer", displayName: "Juan" },
      ]),
    },
    branch: { findFirst: jest.fn().mockResolvedValue({ id: "branch" }) },
    cashRegister: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ id: "register", name: "Central" }]),
    },
    cashSession: {
      findFirst: jest.fn().mockResolvedValue({
        id: "session",
        cashRegisterId: "register",
        openedById: "opener",
        openedAt: new Date(),
        closedAt: new Date(),
        archivedAt: null,
        openingAmountMinor: 10000n,
        closingAmountMinor: 15000n,
        movements: [
          {
            id: "movement",
            type: "IN",
            amountMinor: 2000n,
            actorId: "opener",
            reason: "Fondo extra",
            createdAt: new Date(),
          },
        ],
      }),
    },
    cashPendingCollection: { groupBy: jest.fn().mockResolvedValue([]) },
    customerAccountMovement: { findMany: jest.fn().mockResolvedValue([]) },
    salePayment: {
      groupBy: jest.fn().mockResolvedValue([
        {
          cashSessionId: "session",
          method: "CASH",
          _sum: { amountMinor: 4000n },
        },
      ]),
      findMany: jest.fn().mockResolvedValue([
        {
          id: "payment",
          saleId: "sale",
          amountMinor: 4000n,
          createdAt: new Date(),
        },
      ]),
    },
    auditLog: {
      // Quién hizo cada venta de la lista (SISTEMA-67).
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue({
        actorId: "closer",
        after: {
          expectedAmountMinor: "18000",
          differenceMinor: "-3000",
          reason: "Faltante de prueba",
        },
      }),
    },
  };
  return { prisma, service: new CashService(prisma as never, {} as never) };
}
describe("closure detail", () => {
  it("uses the recorded closing balance and reason, and serializes money", async () => {
    const { prisma, service } = setup();
    const result = await service.closureDetail(
      "user",
      "org",
      "branch",
      "session",
    );
    expect(result).toMatchObject({
      expectedAmountMinor: "18000",
      closingAmountMinor: "15000",
      differenceMinor: "-3000",
      snapshotAvailable: true,
      closedBy: "Juan",
      openedBy: "Ana",
      reason: "Faltante de prueba",
    });
    expect(result.movements[0]).toMatchObject({
      amountMinor: "2000",
      actorName: "Ana",
    });
    expect(() => JSON.stringify(result)).not.toThrow();
    expect(prisma.cashSession.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          cashRegisterId: { in: ["register"] },
          archivedAt: null,
          closedAt: { not: null },
        }),
      }),
    );
    expect(prisma.salePayment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          method: "CASH",
          sale: {
            organizationId: "org",
            branchId: "branch",
            status: "COMPLETED",
          },
        }),
      }),
    );
  });
  it("marks a historical balance as reconstructed without inventing a closer", async () => {
    const { prisma, service } = setup();
    prisma.auditLog.findFirst.mockResolvedValue(null);
    expect(
      await service.closureDetail("user", "org", "branch", "session"),
    ).toMatchObject({
      expectedAmountMinor: "16000",
      differenceMinor: "-1000",
      snapshotAvailable: false,
      closedBy: null,
      reason: null,
    });
  });
  it("rejects inaccessible or non-closed sessions before querying financial details", async () => {
    const { prisma, service } = setup();
    prisma.cashSession.findFirst.mockResolvedValue(null);
    await expect(
      service.closureDetail("user", "org", "branch", "missing"),
    ).rejects.toThrow("Cierre no disponible");
    expect(prisma.salePayment.findMany).not.toHaveBeenCalled();
  });
  it("requires cash read permission", async () => {
    const { prisma, service } = setup();
    prisma.userOrganization.findUnique.mockResolvedValue(null);
    await expect(
      service.closureDetail("user", "org", "branch", "session"),
    ).rejects.toThrow();
    expect(prisma.cashSession.findFirst).not.toHaveBeenCalled();
  });
  it.each(["ADMIN", "OWNER"])(
    "permite consultar cierres archivados al rol %s",
    async (roleCode) => {
      const { prisma, service } = setup(roleCode);
      await service.closureDetail("user", "org", "branch", "session");
      expect(
        prisma.cashSession.findFirst.mock.calls[0]![0].where,
      ).not.toHaveProperty("archivedAt");
    },
  );
});

describe("movimientos de caja para imprimir", () => {
  const abierta = {
    id: "session",
    cashRegisterId: "register",
    openedById: "opener",
    openedAt: new Date("2026-12-26T12:00:00Z"),
    closedAt: null,
    archivedAt: null,
    openingAmountMinor: 10000n,
    closingAmountMinor: null,
    movements: [
      {
        id: "movement",
        type: "IN",
        amountMinor: 2000n,
        actorId: "opener",
        reason: "Fondo extra",
        createdAt: new Date("2026-12-26T13:00:00Z"),
      },
    ],
  };
  function preparar() {
    const { prisma, service } = setup();
    const buscar = jest.fn().mockResolvedValue([abierta]);
    Object.assign(prisma.cashSession, { findMany: buscar });
    prisma.userOrganization.findMany.mockResolvedValue([
      { userId: "opener", displayName: "Ana", user: { email: "a@a" } },
    ]);
    prisma.salePayment.findMany.mockResolvedValue([
      {
        id: "payment",
        saleId: "sale",
        cashSessionId: "session",
        amountMinor: 4000n,
        createdAt: new Date("2026-12-26T14:00:00Z"),
      },
    ]);
    return { prisma, service, buscar };
  }

  it("trae también la caja abierta, con quién movió y sus ventas", async () => {
    const { service, buscar } = preparar();
    const [sesion] = await service.paraImprimir(
      "user",
      "org",
      "branch",
      "2026-12-27",
      "2026-12-27",
    );
    expect(sesion).toMatchObject({
      cashRegisterName: "Central",
      openedBy: "Ana",
      closedBy: null,
      expectedAmountMinor: "16000",
      differenceMinor: null,
      movements: [
        { actorName: "Ana", category: "MANUAL", amountMinor: "2000" },
      ],
      cashPayments: [{ id: "payment", amountMinor: "4000" }],
    });
    expect(() => JSON.stringify(sesion)).not.toThrow();
    // Los días son de Argentina y entra la que se abrió antes y sigue abierta.
    expect(buscar.mock.calls[0]![0].where).toMatchObject({
      archivedAt: null,
      openedAt: { lte: new Date("2026-12-28T02:59:59.999Z") },
      OR: [
        { closedAt: null },
        { closedAt: { gte: new Date("2026-12-27T03:00:00.000Z") } },
      ],
    });
  });

  it("a quien no cargó su nombre lo muestra por su correo, también en cierres viejos", async () => {
    const { prisma, service, buscar } = preparar();
    buscar.mockResolvedValue([
      {
        ...abierta,
        closedAt: new Date("2026-12-27T21:00:00Z"),
        closingAmountMinor: 16000n,
      },
    ]);
    prisma.userOrganization.findMany.mockResolvedValue([
      { userId: "opener", displayName: null, user: { email: "ana@local" } },
      { userId: "closer", displayName: null, user: { email: "juan@local" } },
    ]);
    prisma.auditLog.findMany.mockResolvedValue([
      {
        entityId: "session",
        actorId: "closer",
        after: {
          openedByName: "Usuario sin nombre configurado",
          closedByName: "Usuario sin nombre configurado",
        },
      },
    ]);
    expect(
      await service.paraImprimir(
        "user",
        "org",
        "branch",
        "2026-12-27",
        "2026-12-27",
      ),
    ).toMatchObject([{ openedBy: "ana@local", closedBy: "juan@local" }]);
  });

  it("no acepta más de un año ni a quien no puede ver la caja", async () => {
    const { prisma, service, buscar } = preparar();
    await expect(
      service.paraImprimir("user", "org", "branch", "2025-01-01", "2026-12-27"),
    ).rejects.toThrow("hasta un año");
    prisma.userOrganization.findUnique.mockResolvedValue(null);
    await expect(
      service.paraImprimir("user", "org", "branch", "2026-12-27", "2026-12-27"),
    ).rejects.toThrow();
    expect(buscar).not.toHaveBeenCalled();
  });
});
