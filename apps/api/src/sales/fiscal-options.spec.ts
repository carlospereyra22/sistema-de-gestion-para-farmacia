import { ConfiguracionFiscalService } from "../fiscal/configuracion-fiscal.service";
import { SalesService } from "./sales.service";

function setup() {
  const profile = {
    legalName: "Comercio",
    cuit: "20247237837",
    vatCondition: "MONOTAX",
    address: "Calle 123",
    city: "Posadas",
    province: "Misiones",
    activityStart: "2020-01-01",
    grossIncomeId: "20247237837",
  };
  const credential = {
    id: "credencial",
    version: 1,
    certificate: "fixture",
    expiresAt: new Date("2099-01-01"),
    representedCuit: profile.cuit,
    verifiedAt: null as Date | null,
  };
  const vinculo = {
    id: "vinculo",
    mode: "DELEGATED",
    approvedCuit: profile.cuit as string | null,
    suspendedAt: null as Date | null,
    suspendedReason: null as string | null,
    connection: "CONNECTED",
    connectedAt: new Date() as Date | null,
    checkedAt: new Date(),
    provider: {
      suspendedAt: null as Date | null,
      certificates: [{ id: "uno", expiresAt: new Date("2099-01-01") }],
    },
  };
  const prisma = {
    userOrganization: {
      findUnique: jest.fn().mockResolvedValue({
        active: true,
        roles: [
          {
            role: { permissions: [{ permission: { code: "SALE_MANAGE" } }] },
          },
        ],
      }),
    },
    branch: {
      findFirst: jest.fn().mockResolvedValue({ id: "branch" }),
      findFirstOrThrow: jest
        .fn()
        .mockResolvedValue({ invoiceByDefault: false }),
    },
    organization: {
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue({ fiscalProfile: profile }),
    },
    fiscalProductionConfiguration: {
      findFirst: jest.fn().mockResolvedValue(null),
    },
    fiscalPoint: { findMany: jest.fn().mockResolvedValue([{ number: 1 }]) },
    fiscalCredential: { findUnique: jest.fn().mockResolvedValue(credential) },
    fiscalLink: { findUnique: jest.fn().mockResolvedValue(null) },
  };
  return {
    prisma,
    profile,
    credential,
    vinculo,
    service: new SalesService(
      prisma as never,
      {} as never,
      undefined,
      new ConfiguracionFiscalService(
        prisma as never,
        {} as never,
        {} as never,
        {
          provider: () => "AES256_GCM",
        } as never,
      ),
    ),
  };
}
describe("invoice selector readiness", () => {
  it("enables configured homologation", async () => {
    const { service } = setup();
    expect(await service.fiscalOptions("actor", "org", "branch")).toMatchObject(
      {
        environment: "HOMOLOGATION",
        voucherTypes: [{ code: 11 }],
        facturaPorDefecto: false,
        reason: null,
      },
    );
  });

  it("cada sucursal dice con qué comprobante empieza a cobrar", async () => {
    const { service, prisma } = setup();
    prisma.branch.findFirstOrThrow.mockResolvedValue({
      invoiceByDefault: true,
    });
    expect(await service.fiscalOptions("actor", "org", "branch")).toMatchObject(
      { facturaPorDefecto: true },
    );
    expect(prisma.branch.findFirstOrThrow).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "branch", organizationId: "org" },
      }),
    );
  });
  it.each([
    ["certificate", "certificado vigente"],
    ["expiry", "certificado vigente"],
    ["cuit", "Cambió el CUIT"],
    ["point", "punto"],
    ["profile", "perfil fiscal"],
  ])("disables incomplete %s configuration", async (missing, motivo) => {
    const { service, prisma, credential, profile } = setup();
    if (missing === "certificate")
      prisma.fiscalCredential.findUnique.mockResolvedValue(null);
    if (missing === "expiry")
      prisma.fiscalCredential.findUnique.mockResolvedValue({
        ...credential,
        expiresAt: new Date("2000-01-01"),
      });
    if (missing === "cuit")
      prisma.fiscalCredential.findUnique.mockResolvedValue({
        ...credential,
        representedCuit: "other",
      });
    if (missing === "point") prisma.fiscalPoint.findMany.mockResolvedValue([]);
    if (missing === "profile")
      prisma.organization.findUniqueOrThrow.mockResolvedValue({
        fiscalProfile: { ...profile, address: "" },
      });
    expect(await service.fiscalOptions("actor", "org", "branch")).toMatchObject(
      { voucherTypes: [], reason: expect.stringContaining(motivo) },
    );
  });

  it("con la autorización no hace falta certificado de la empresa", async () => {
    const { service, prisma, vinculo } = setup();
    prisma.fiscalLink.findUnique.mockResolvedValue(vinculo);
    prisma.fiscalCredential.findUnique.mockResolvedValue(null);
    expect(await service.fiscalOptions("actor", "org", "branch")).toMatchObject(
      { voucherTypes: [{ code: 11 }], reason: null },
    );
  });
  it.each([
    ["sin aprobar", { approvedCuit: null }, "Todavía no está aprobada"],
    ["aprobada con otro CUIT", { approvedCuit: "30999999995" }, "Cambió"],
    [
      "sin comprobar",
      { connectedAt: null, connection: "PENDING" },
      "verificar",
    ],
    ["negada por ARCA", { connection: "DENIED" }, "ARCA no reconoce"],
    [
      "pausada",
      { suspendedAt: new Date(), suspendedReason: "falta un dato" },
      "falta un dato",
    ],
  ])("con la autorización %s explica por qué no", async (_, cambio, motivo) => {
    const { service, prisma, vinculo } = setup();
    prisma.fiscalLink.findUnique.mockResolvedValue({ ...vinculo, ...cambio });
    // El certificado propio sigue cargado: nunca se pasa solo a usarlo.
    expect(await service.fiscalOptions("actor", "org", "branch")).toMatchObject(
      { voucherTypes: [], reason: expect.stringContaining(motivo) },
    );
  });

  it("si el problema es de quien firma se vende igual: la factura espera", async () => {
    const { service, prisma, vinculo } = setup();
    prisma.fiscalLink.findUnique.mockResolvedValue({
      ...vinculo,
      provider: { suspendedAt: null, certificates: [] },
    });
    expect(await service.fiscalOptions("actor", "org", "branch")).toMatchObject(
      { voucherTypes: [{ code: 11 }], reason: null },
    );
  });

  it("does not fall back to homologation when production fails validation", async () => {
    const { service, prisma } = setup();
    prisma.fiscalProductionConfiguration.findFirst.mockResolvedValue({
      enabled: true,
    });
    expect(await service.fiscalOptions("actor", "org", "branch")).toMatchObject(
      {
        environment: "PRODUCTION",
        voucherTypes: [],
        reason: expect.stringContaining("no está activada"),
      },
    );
    expect(prisma.fiscalCredential.findUnique).not.toHaveBeenCalled();
  });
});
