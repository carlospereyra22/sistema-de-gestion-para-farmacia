import { ConflictException, ForbiddenException } from "@nestjs/common";
import type { PrismaService } from "../prisma/prisma.service";
import { RolesService } from "./roles.service";

/** Prisma de mentira: el actor administra roles y el rol a editar es del contador. */
function servicio(rol: { code: string; permisos: string[] }) {
  const membresia = {
    active: true,
    roles: [
      {
        role: { permissions: [{ permission: { code: "ROLE_MANAGE" } }] },
      },
    ],
  };
  const tx = {
    $queryRaw: () => Promise.resolve([]),
    role: {
      findFirst: () =>
        Promise.resolve({
          id: "rol",
          code: rol.code,
          name: "Contador",
          description: null,
          permissions: rol.permisos.map((code) => ({ permission: { code } })),
        }),
      update: () => Promise.resolve({}),
      // Personas con permisos ajustados sobre este rol (SISTEMA-152): ninguna.
      findMany: () => Promise.resolve([]),
    },
    rolePermission: {
      deleteMany: () => Promise.resolve({}),
      createMany: () => Promise.resolve({}),
      findMany: () => Promise.resolve([]),
    },
    auditLog: { create: () => Promise.resolve({}) },
  };
  const prisma = {
    userOrganization: { findUnique: () => Promise.resolve(membresia) },
    permission: {
      findMany: ({ where }: { where: { code: { in: string[] } } }) =>
        Promise.resolve(where.code.in.map((code) => ({ id: code, code }))),
    },
    $transaction: <T>(trabajo: (cliente: typeof tx) => Promise<T>) =>
      trabajo(tx),
  } as unknown as PrismaService;
  return new RolesService(prisma);
}

const LECTURA = ["ACCOUNTING_READ", "TREASURY_READ"];

describe("Roles del contador", () => {
  it("no se les agregan permisos de otros módulos", async () => {
    await expect(
      servicio({ code: "CONTADOR_LECTURA", permisos: LECTURA }).update(
        "actor",
        "org",
        "rol",
        { permissionCodes: [...LECTURA, "SALES_READ"] },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("se pueden renombrar sin tocar los permisos", async () => {
    await expect(
      servicio({ code: "CONTADOR_LECTURA", permisos: LECTURA }).update(
        "actor",
        "org",
        "rol",
        { name: "Estudio contable", permissionCodes: [...LECTURA].reverse() },
      ),
    ).resolves.toMatchObject({ name: "Estudio contable" });
  });

  it("otro rol se edita como siempre", async () => {
    await expect(
      servicio({ code: "VENDEDOR", permisos: ["SALES_READ"] }).update(
        "actor",
        "org",
        "rol",
        { permissionCodes: ["SALES_READ", "CATALOG_READ"] },
      ),
    ).resolves.toMatchObject({
      permissionCodes: ["CATALOG_READ", "SALES_READ"],
    });
  });

  it("nadie crea un rol con el código del contador", async () => {
    await expect(
      servicio({ code: "X", permisos: [] }).create(
        "actor",
        "org",
        "Contador",
        "contador",
        LECTURA,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
