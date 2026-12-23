import { ConflictException } from "@nestjs/common";
import type { AuditService } from "../audit/audit.service";
import type { LimiteDeLogin } from "../auth/limite-login";
import type { PrismaService } from "../prisma/prisma.service";
import { ContadorService } from "./contador.service";

// Plan con todos sus usuarios ocupados.
jest.mock("../platform/subscription-quota", () => ({
  assertQuotaAvailable: () =>
    Promise.reject(new ConflictException("La empresa llegó al límite.")),
}));

function servicio(codigos: string[] = []) {
  const hecho = { invitaciones: 0, reactivado: false };
  const tx = {
    invitacionContador: {
      create: ({ data }: { data: { expiraAt: Date } }) => {
        hecho.invitaciones++;
        return Promise.resolve({ id: "invitacion", expiraAt: data.expiraAt });
      },
    },
    userOrganization: {
      findUnique: () =>
        Promise.resolve({
          id: "membresia",
          active: false,
          roles: codigos.map((code) => ({ roleId: code, role: { code } })),
        }),
      update: () => {
        hecho.reactivado = true;
        return Promise.resolve({});
      },
    },
    userOrganizationRole: {
      deleteMany: () => Promise.resolve({ count: 1 }),
      create: () => Promise.resolve({}),
    },
    permission: { findMany: () => Promise.resolve([]) },
    role: {
      findUnique: () => Promise.resolve(null),
      create: () => Promise.resolve({ id: "rol" }),
    },
  };
  const prisma = {
    userOrganization: {
      findUnique: () =>
        Promise.resolve({
          active: true,
          user: { active: true, email: "admin@farmacia" },
          roles: [
            {
              role: { permissions: [{ permission: { code: "USER_MANAGE" } }] },
            },
          ],
        }),
    },
    userBranch: { findMany: () => Promise.resolve([]) },
    $transaction: <T>(trabajo: (cliente: typeof tx) => Promise<T>) =>
      trabajo(tx),
  } as unknown as PrismaService;
  const audit = {
    recordInTransaction: () => Promise.resolve(),
  } as unknown as AuditService;
  return {
    hecho,
    contador: new ContadorService(
      prisma,
      audit,
      {} as unknown as LimiteDeLogin,
    ),
  };
}

describe("Contador con el cupo de usuarios lleno (SISTEMA-194)", () => {
  it("se le puede generar el link: no ocupa lugar en el plan", async () => {
    const { contador, hecho } = servicio();
    await expect(
      contador.invitar("admin", "org", "VER"),
    ).resolves.toMatchObject({ id: "invitacion", acceso: "VER" });
    expect(hecho.invitaciones).toBe(1);
  });

  it("se le puede devolver el acceso", async () => {
    const { contador, hecho } = servicio(["CONTADOR"]);
    await contador.cambiarAcceso("admin", "org", "contador", "VER");
    expect(hecho.reactivado).toBe(true);
  });

  it("quien vuelve también como empleado sí necesita lugar", async () => {
    const { contador, hecho } = servicio(["CONTADOR", "VENDEDOR"]);
    await expect(
      contador.cambiarAcceso("admin", "org", "empleado", "VER"),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(hecho.reactivado).toBe(false);
  });
});
