import { BadRequestException, NotFoundException } from "@nestjs/common";
import type { AuditService } from "../audit/audit.service";
import type { LimiteDeLogin } from "../auth/limite-login";
import type { PrismaService } from "../prisma/prisma.service";
import { ContadorService } from "./contador.service";

type Rol = { roleId: string; role: { code: string } };

/**
 * Base de mentira: el administrador (USER_MANAGE) y la membresÃ­a del usuario
 * a quitar, con sus roles. Registra lo que se borra.
 */
function servicio(roles: Rol[] | null) {
  const hecho = {
    rolesBorrados: [] as string[],
    sucursalesBorradas: false,
    membresiaBorrada: false,
    auditoria: [] as unknown[],
  };
  const admin = {
    active: true,
    user: { active: true, email: "admin@farmacia" },
    roles: [
      {
        role: { permissions: [{ permission: { code: "USER_MANAGE" } }] },
      },
    ],
  };
  const tx = {
    $queryRaw: () => Promise.resolve([]),
    userOrganization: {
      findUnique: () =>
        Promise.resolve(
          roles && { id: "membresia", active: true, roles: [...roles] },
        ),
      delete: () => {
        hecho.membresiaBorrada = true;
        return Promise.resolve({});
      },
    },
    userOrganizationRole: {
      deleteMany: ({ where }: { where: { roleId: { in: string[] } } }) => {
        hecho.rolesBorrados.push(...where.roleId.in);
        return Promise.resolve({ count: where.roleId.in.length });
      },
    },
    userBranch: {
      deleteMany: () => {
        hecho.sucursalesBorradas = true;
        return Promise.resolve({ count: 1 });
      },
    },
  };
  const prisma = {
    userOrganization: { findUnique: () => Promise.resolve(admin) },
    userBranch: { findMany: () => Promise.resolve([]) },
    $transaction: <T>(trabajo: (cliente: typeof tx) => Promise<T>) =>
      trabajo(tx),
  } as unknown as PrismaService;
  const audit = {
    recordInTransaction: (_tx: unknown, registro: unknown) => {
      hecho.auditoria.push(registro);
      return Promise.resolve();
    },
  } as unknown as AuditService;
  const contador = new ContadorService(
    prisma,
    audit,
    {} as unknown as LimiteDeLogin,
  );
  return { contador, hecho };
}

const CONTADOR: Rol = { roleId: "rol-contador", role: { code: "CONTADOR" } };

describe("Quitar al contador de la farmacia", () => {
  it("borra su acceso a la farmacia y deja constancia", async () => {
    const { contador, hecho } = servicio([CONTADOR]);
    await expect(
      contador.quitar("admin", "org", "contador"),
    ).resolves.toMatchObject({ quitado: true, conservaOtrosRoles: false });
    expect(hecho.rolesBorrados).toEqual(["rol-contador"]);
    expect(hecho.sucursalesBorradas).toBe(true);
    expect(hecho.membresiaBorrada).toBe(true);
    expect(hecho.auditoria).toEqual([
      expect.objectContaining({ entityType: "CONTADOR", action: "REMOVED" }),
    ]);
  });

  it("si ademÃ¡s es empleado, sÃ³lo pierde lo de contador", async () => {
    const { contador, hecho } = servicio([
      CONTADOR,
      { roleId: "rol-vendedor", role: { code: "VENDEDOR" } },
    ]);
    await expect(
      contador.quitar("admin", "org", "contador"),
    ).resolves.toMatchObject({ conservaOtrosRoles: true });
    expect(hecho.rolesBorrados).toEqual(["rol-contador"]);
    expect(hecho.membresiaBorrada).toBe(false);
    expect(hecho.sucursalesBorradas).toBe(false);
  });

  it("no quita a quien no es contador", async () => {
    const { contador, hecho } = servicio([
      { roleId: "rol-vendedor", role: { code: "VENDEDOR" } },
    ]);
    await expect(
      contador.quitar("admin", "org", "empleado"),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(hecho.membresiaBorrada).toBe(false);
  });

  it("nadie se quita a sÃ­ mismo", async () => {
    const { contador } = servicio([CONTADOR]);
    await expect(
      contador.quitar("admin", "org", "admin"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
