import { ForbiddenException } from "@nestjs/common";
import type { PrismaService } from "../prisma/prisma.service";
import { AsistenteGestionService } from "./asistente-gestion.service";

/** Un usuario con estos roles en una farmacia con el asistente prendido. */
function servicio(roles: { code: string; permisos: string[] }[]) {
  const prisma = {
    userOrganization: {
      findUnique: () =>
        Promise.resolve({
          active: true,
          roles: roles.map((rol) => ({
            role: {
              code: rol.code,
              permissions: rol.permisos.map((code) => ({
                permission: { code },
              })),
            },
          })),
        }),
    },
    organization: {
      findUniqueOrThrow: () =>
        Promise.resolve({
          name: "Farmacia",
          iaGestionEnabled: true,
          asistenteGestionActivo: true,
        }),
    },
  } as unknown as PrismaService;
  // Sólo se usa la base: los demás servicios no se tocan en estos casos.
  const Servicio = AsistenteGestionService as unknown as new (
    ...dependencias: unknown[]
  ) => AsistenteGestionService;
  const asistente = new Servicio(prisma, ...Array<undefined>(16));
  asistente.configuracionIa = () => null;
  return asistente;
}

const CONTADOR = {
  code: "CONTADOR",
  permisos: [
    "TREASURY_READ",
    "TREASURY_MANAGE",
    "ACCOUNTING_READ",
    "ACCOUNTING_MANAGE",
  ],
};

describe("Asistente con IA y el contador", () => {
  it("al contador el asistente no le aparece", async () => {
    await expect(
      servicio([CONTADOR]).estado("contador", "org"),
    ).resolves.toMatchObject({ habilitado: false, activo: false });
  });

  it("el contador no puede conversar con la IA", async () => {
    await expect(
      servicio([CONTADOR]).conversar("contador", "org", {
        mensaje: "¿cuánto vendimos hoy?",
      } as never),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("quien además tiene otro rol en la farmacia lo sigue viendo", async () => {
    await expect(
      servicio([
        CONTADOR,
        { code: "VENDEDOR", permisos: ["SALES_READ"] },
      ]).estado("usuario", "org"),
    ).resolves.toMatchObject({ habilitado: true, activo: true });
  });
});
