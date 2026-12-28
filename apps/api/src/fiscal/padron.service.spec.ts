import { BadGatewayException } from "@nestjs/common";
import type { PrismaService } from "../prisma/prisma.service";
import type { ArcaSoap } from "./arca-soap";
import type { Firmante } from "./conexion-fiscal";
import type { CredentialVault } from "./credential-vault";
import { PadronService } from "./padron.service";
import type { PermisosArcaService } from "./permisos-arca.service";

const CUIT_BUSCADO = "20123456786";
const mañana = new Date(Date.now() + 86_400_000);

/** Los tres certificados cargados; cada caso saca los que no usa. */
function armar({
  plataforma = true,
  propio = true,
  proveedor = true,
  permisos: codigos = ["PARTY_MANAGE"],
} = {}) {
  const prisma = {
    userOrganization: {
      findUnique: jest.fn().mockResolvedValue({
        active: true,
        roles: [
          {
            role: {
              permissions: codigos.map((code) => ({ permission: { code } })),
            },
          },
        ],
      }),
    },
    platformPadronCredential: {
      findFirst: jest.fn(
        async ({ where }: { where: { environment: string } }) =>
          plataforma && where.environment === "PRODUCTION"
            ? {
                id: "padron",
                cuit: "20111111112",
                version: 1,
                certificate: "certificado",
                encryptedPrivateKey: "clave",
              }
            : null,
      ),
    },
    organization: {
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue({ fiscalProfile: { cuit: "27111111117" } }),
    },
    fiscalLink: { findUnique: jest.fn().mockResolvedValue(null) },
    fiscalCredential: {
      findUnique: jest.fn(
        async ({
          where,
        }: {
          where: { organizationId_environment: { environment: string } };
        }) =>
          propio &&
          where.organizationId_environment.environment === "PRODUCTION"
            ? {
                id: "propio",
                version: 3,
                certificate: "certificado",
                representedCuit: "27111111117",
                encryptedPrivateKey: "clave",
                expiresAt: mañana,
              }
            : null,
      ),
    },
    fiscalProviderCertificate: {
      findFirst: jest.fn(
        async ({ where }: { where: { provider: { environment: string } } }) =>
          proveedor && where.provider.environment === "PRODUCTION"
            ? {
                id: "proveedor",
                certificate: "certificado",
                encryptedPrivateKey: "clave",
                provider: { cuit: "20222222223" },
              }
            : null,
      ),
    },
  };
  const permisos = {
    obtener: jest.fn(async (firmante: Firmante) => ({
      token: `ficha-${firmante.deQuien}`,
      sign: "firma",
    })),
    /** De qué certificado contestó mal ARCA la última vez. */
    problema: jest.fn<Promise<{ codigo: string | null } | null>, [Firmante]>(
      async () => null,
    ),
  };
  const soap = {
    call: jest.fn().mockResolvedValue({
      datosGenerales: { razonSocial: "FARMACIA SRL", estadoClave: "ACTIVO" },
      datosMonotributo: { categoriaMonotributo: {} },
    }),
  };
  const service = new PadronService(
    prisma as unknown as PrismaService,
    { provider: () => "AES256_GCM" } as CredentialVault,
    soap as unknown as ArcaSoap,
    permisos as unknown as PermisosArcaService,
  );
  return {
    permisos,
    soap,
    consultar: () => service.consultar("ana", "org", CUIT_BUSCADO),
    disponible: () => service.disponible("org"),
    conQue: () => String(soap.call.mock.calls[0]?.[2]),
  };
}
const negado = () =>
  Object.assign(new BadGatewayException("ARCA rechazó la conexión."), {
    arcaFault: "coe.notAuthorized",
  });

describe("con qué certificado se consulta el padrón", () => {
  const anterior = process.env.FISCAL_LOCAL_TESTING;
  beforeAll(() => {
    delete process.env.FISCAL_LOCAL_TESTING;
  });
  afterAll(() => {
    if (anterior !== undefined) process.env.FISCAL_LOCAL_TESTING = anterior;
  });

  it("primero el de la plataforma, después el propio y después el del proveedor", async () => {
    const todos = armar();
    await expect(todos.consultar()).resolves.toMatchObject({
      nombre: "FARMACIA SRL",
      environment: "PRODUCTION",
    });
    expect(todos.conQue()).toContain("ficha-padron");
    expect(todos.conQue()).toContain(
      "<cuitRepresentada>20111111112</cuitRepresentada>",
    );

    const sinPlataforma = armar({ plataforma: false });
    await sinPlataforma.consultar();
    expect(sinPlataforma.conQue()).toContain("ficha-empresa");

    const sóloProveedor = armar({ plataforma: false, propio: false });
    await sóloProveedor.consultar();
    expect(sóloProveedor.conQue()).toContain("ficha-proveedor");
    expect(sóloProveedor.conQue()).toContain(
      "<cuitRepresentada>20222222223</cuitRepresentada>",
    );
  });

  it("si uno no está habilitado prueba el siguiente", async () => {
    const caso = armar();
    caso.permisos.obtener
      .mockRejectedValueOnce(negado())
      .mockRejectedValueOnce(negado());
    await caso.consultar();
    expect(caso.permisos.obtener).toHaveBeenCalledTimes(3);
    expect(caso.conQue()).toContain("ficha-proveedor");
  });

  it("si ninguno sirve cuenta el problema del primero, sin parecer un corte de internet", async () => {
    const caso = armar();
    caso.permisos.obtener.mockRejectedValue(negado());
    await expect(caso.consultar()).rejects.toMatchObject({
      status: 422,
      response: {
        error: "ARCA_RECHAZO",
        message: "La búsqueda en ARCA no está habilitada en este momento.",
        details: {
          codigo: expect.stringContaining("coe.notAuthorized [padron"),
        },
      },
    });
    expect(caso.soap.call).not.toHaveBeenCalled();
  });

  it("se ofrece sólo si hay un certificado que ARCA no haya rechazado", async () => {
    const caso = armar({ propio: false });
    await expect(caso.disponible()).resolves.toBe(true);
    // El de la plataforma falla: queda el del proveedor.
    caso.permisos.problema.mockImplementation(async ({ deQuien }) =>
      deQuien === "padron" ? { codigo: "coe.notAuthorized" } : null,
    );
    await expect(caso.disponible()).resolves.toBe(true);
    expect(caso.permisos.obtener).not.toHaveBeenCalled();
    caso.permisos.problema.mockResolvedValue({ codigo: "coe.notAuthorized" });
    await expect(caso.disponible()).resolves.toBe(false);
    await expect(
      armar({
        plataforma: false,
        propio: false,
        proveedor: false,
      }).disponible(),
    ).resolves.toBe(false);
  });

  it("que ARCA esté caída o haya dado un permiso recién no esconde el botón (SISTEMA-219)", async () => {
    const caso = armar();
    for (const codigo of [
      null,
      "",
      "ns1:wsaa.unavailable",
      "ns1:wsn.unavailable",
      "ns1:coe.alreadyAuthenticated",
    ]) {
      caso.permisos.problema.mockResolvedValue({ codigo });
      await expect(caso.disponible()).resolves.toBe(true);
    }
    expect(caso.permisos.obtener).not.toHaveBeenCalled();
  });

  it("si ARCA negó el permiso vuelve a probar por atrás, sin mostrar el error (SISTEMA-219)", async () => {
    const caso = armar({ plataforma: false, proveedor: false });
    caso.permisos.problema.mockResolvedValueOnce({
      codigo: "ns1:coe.notAuthorized",
    });
    caso.permisos.obtener.mockRejectedValueOnce(negado());
    await expect(caso.disponible()).resolves.toBe(false);
    expect(caso.permisos.obtener).toHaveBeenCalledTimes(1);
    // Ya lo autorizaron: el problema se borró solo y el botón vuelve.
    await expect(caso.disponible()).resolves.toBe(true);
  });

  it("sin ningún certificado lo dice; sin permiso no consulta", async () => {
    await expect(
      armar({ plataforma: false, propio: false, proveedor: false }).consultar(),
    ).rejects.toThrow("todavía no está configurada");
    const sinPermiso = armar({ permisos: ["SALE_READ"] });
    await expect(sinPermiso.consultar()).rejects.toMatchObject({ status: 403 });
    expect(sinPermiso.permisos.obtener).not.toHaveBeenCalled();
    // Quien configura la facturación también puede completar sus datos.
    await armar({ permisos: ["FISCAL_MANAGE"] }).consultar();
  });
});
