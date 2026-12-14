import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { hash } from "@node-rs/argon2";
import { CODIGOS_ROL_CONTADOR } from "../finanzas/contador-reglas";
import { randomBytes } from "node:crypto";
import {
  ajustesDesde,
  fijarPermisos,
  permisosEfectivos,
} from "../roles/permisos-ajustados";
import {
  datosParaGuardar,
  nombreVisible,
  type DatosPersonales,
} from "./datos-personales";
import { Prisma } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import { assertQuotaAvailable } from "../platform/subscription-quota";
import { EnvironmentService } from "../config/environment.service";
import { inactividadMs } from "../auth/sesion-vigencia";
import {
  filtroDeAbiertas,
  sesionesAbiertasDe,
} from "../auth/sesiones-abiertas";

const SOLO_DUENO =
  "Sólo un dueño puede dar o quitar el rol de dueño, o cambiar el acceso de otro dueño.";

/** ¿El usuario es dueño activo de la farmacia? */
async function esDueno(
  db: Pick<Prisma.TransactionClient, "userOrganization">,
  userId: string,
  organizationId: string,
) {
  return (
    (await db.userOrganization.count({
      where: {
        userId,
        organizationId,
        active: true,
        roles: { some: { role: { code: "OWNER" } } },
      },
    })) > 0
  );
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly environment?: EnvironmentService,
  ) {}

  private get inactividadMs() {
    return inactividadMs(this.environment?.sessionInactivityDays);
  }

  /**
   * Sesiones abiertas de un usuario de la farmacia (SISTEMA-93): para cortarle
   * el acceso a alguien que dejó de trabajar, por ejemplo.
   */
  async listarSesiones(
    actorId: string,
    organizationId: string,
    userId: string,
  ) {
    await this.assertPermission(actorId, organizationId, "USER_READ");
    const membership = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId, organizationId } },
      select: { id: true },
    });
    if (!membership)
      throw new NotFoundException("Ese usuario no es de esta farmacia.");
    return sesionesAbiertasDe(
      this.prisma,
      userId,
      new Date(),
      this.inactividadMs,
    );
  }

  /**
   * Cierra una sesión de un usuario de la farmacia, o todas si `sesion` no
   * viene. Mismas reglas que restablecer la contraseña: no las propias (van
   * por el menú de la cuenta), las de un dueño sólo otro dueño, y no a quien
   * también entra a otra farmacia. Lo hecho sin conexión en esa PC no se
   * pierde: se sincroniza con su dueño cuando vuelve a entrar.
   */
  async cerrarSesiones(
    actorId: string,
    organizationId: string,
    userId: string,
    sesion?: string,
  ) {
    await this.assertPermission(actorId, organizationId, "USER_MANAGE");
    if (actorId === userId)
      throw new ForbiddenException(
        "Tus sesiones las cerrás desde el menú de tu cuenta.",
      );
    const ahora = new Date();
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.userOrganization.findUnique({
        where: { userId_organizationId: { userId, organizationId } },
        include: { roles: { include: { role: true } } },
      });
      if (!target)
        throw new NotFoundException("Ese usuario no es de esta farmacia.");
      if (
        target.roles.some(({ role }) => role.code === "OWNER") &&
        !(await esDueno(tx, actorId, organizationId))
      )
        throw new ForbiddenException(
          "Las sesiones de un dueño sólo las cierra otro dueño.",
        );
      if ((await tx.userOrganization.count({ where: { userId } })) > 1)
        throw new ForbiddenException(
          "Este usuario también ingresa a otra farmacia. Pedí el cambio a soporte.",
        );
      const abiertas = await tx.authSession.findMany({
        where: {
          ...filtroDeAbiertas(userId, ahora, this.inactividadMs),
          ...(sesion ? { id: sesion } : {}),
        },
        select: { id: true },
      });
      if (sesion && !abiertas.length)
        throw new NotFoundException("Esa sesión ya no está abierta.");
      const ids = abiertas.map(({ id }) => id);
      const { count } = await tx.authSession.updateMany({
        where: { id: { in: ids } },
        data: { revokedAt: ahora },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "USER",
          entityId: userId,
          action: "SESSION_REVOKED_BY_ADMIN",
          after: { sessionIds: ids },
        },
      });
      return { cerradas: count };
    });
  }

  async list(actorId: string, organizationId: string) {
    const membership = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actorId, organizationId } },
      include: {
        roles: {
          include: {
            role: {
              include: { permissions: { include: { permission: true } } },
            },
          },
        },
      },
    });
    const allowed =
      membership?.active &&
      membership.roles.some(({ role }) =>
        role.permissions.some(
          ({ permission }) => permission.code === "USER_READ",
        ),
      );
    if (!allowed)
      throw new ForbiddenException(
        "No tenés permiso para ver los usuarios. Pedíselo al dueño de la farmacia.",
      );
    const memberships = await this.prisma.userOrganization.findMany({
      where: { organizationId },
      select: {
        displayName: true,
        active: true,
        user: {
          select: {
            id: true,
            email: true,
            active: true,
            username: true,
            firstName: true,
            lastName: true,
            documentNumber: true,
            branches: {
              where: { branch: { organizationId } },
              select: { branch: { select: { id: true, name: true } } },
            },
          },
        },
        roles: {
          select: {
            role: {
              select: {
                id: true,
                code: true,
                name: true,
                personal: true,
                agregados: true,
                quitados: true,
                basadoEn: { select: { id: true, code: true, name: true } },
              },
            },
          },
        },
        userId: true,
      },
    });
    // Permisos ajustados (SISTEMA-152): la persona sigue siendo de su rol base.
    return memberships.map(({ user, roles, ...membership }) => ({
      ...membership,
      roles: roles.map(({ role }) => ({
        role:
          role.personal && role.basadoEn
            ? role.basadoEn
            : { id: role.id, code: role.code, name: role.name },
      })),
      ajustes:
        roles
          .filter(({ role }) => role.personal)
          .map(({ role }) => ({
            agregados: role.agregados,
            quitados: role.quitados,
          }))[0] ?? null,
      isCurrentUser: user.id === actorId,
      user: {
        id: user.id,
        email: user.email,
        active: user.active,
        username: user.username,
        firstName: user.firstName,
        lastName: user.lastName,
        documentNumber: user.documentNumber,
      },
      branches: user.branches,
    }));
  }

  async setDisplayName(
    actorId: string,
    organizationId: string,
    userId: string,
    displayName: string,
  ) {
    await this.assertPermission(actorId, organizationId, "USER_MANAGE");
    return this.prisma.$transaction(async (tx) => {
      const membership = await tx.userOrganization.findUnique({
        where: { userId_organizationId: { userId, organizationId } },
      });
      if (!membership)
        throw new ForbiddenException("El usuario no es de esta farmacia.");
      const name = displayName.trim() || null;
      await tx.userOrganization.update({
        where: { id: membership.id },
        data: { displayName: name },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "USER",
          entityId: userId,
          action: "DISPLAY_NAME_UPDATED",
          after: { displayName: name },
        },
      });
      return { displayName: name };
    });
  }

  /**
   * Edita nombre, estado, roles y sucursales de un usuario de la farmacia en una
   * sola transacción, con auditoría. Cada uno puede cambiarse el nombre, pero no
   * sus propios roles, sucursales ni estado. La farmacia nunca se queda sin dueño.
   */
  async update(
    actorId: string,
    organizationId: string,
    userId: string,
    input: {
      active: boolean;
      branchIds: string[];
      roleIds: string[];
      displayName?: string;
      datos?: DatosPersonales;
    },
  ) {
    await this.assertPermission(actorId, organizationId, "USER_MANAGE");
    const datos = datosParaGuardar(input.datos ?? {});
    const branchIds = [...new Set(input.branchIds)];
    let roleIds = [...new Set(input.roleIds)];
    return this.prisma.$transaction(async (tx) => {
      const membership = await tx.userOrganization.findUnique({
        where: { userId_organizationId: { userId, organizationId } },
        include: {
          roles: { include: { role: true } },
          user: {
            select: {
              branches: {
                where: { branch: { organizationId } },
                select: { branchId: true },
              },
            },
          },
        },
      });
      if (!membership)
        throw new NotFoundException("El usuario no pertenece a la farmacia.");
      await tx.$queryRaw`SELECT id FROM "UserOrganization" WHERE id=${membership.id}::uuid FOR UPDATE`;
      // Con permisos ajustados (SISTEMA-152), elegir de nuevo su rol base deja
      // los ajustes; elegir otro rol los descarta.
      const personal = membership.roles.find(({ role }) => role.personal);
      if (
        personal &&
        roleIds.length === 1 &&
        roleIds[0] === personal.role.basadoEnId
      )
        roleIds = [personal.roleId];
      const [branches, roles] = await Promise.all([
        tx.branch.findMany({
          where: { id: { in: branchIds }, organizationId, active: true },
        }),
        tx.role.findMany({ where: { id: { in: roleIds }, organizationId } }),
      ]);
      if (branches.length !== branchIds.length)
        throw new BadRequestException("Revisá las sucursales elegidas.");
      if (roles.length !== roleIds.length)
        throw new BadRequestException("Revisá los roles elegidos.");
      const before = {
        displayName: membership.displayName,
        active: membership.active,
        roleIds: membership.roles.map(({ roleId }) => roleId).sort(),
        branchIds: membership.user.branches
          .map(({ branchId }) => branchId)
          .sort(),
      };
      const displayName =
        input.displayName === undefined
          ? membership.displayName
          : input.displayName.trim() || null;
      const after = {
        displayName,
        active: input.active,
        roleIds: [...roleIds].sort(),
        branchIds: [...branchIds].sort(),
      };
      const accessChanged =
        before.active !== after.active ||
        before.roleIds.join() !== after.roleIds.join() ||
        before.branchIds.join() !== after.branchIds.join();
      if (actorId === userId && accessChanged)
        throw new ForbiddenException(
          "No podés cambiar tus propios roles, sucursales ni estado. Pedíselo a otro administrador.",
        );
      const wasOwner = membership.roles.some(
        ({ role }) => role.code === "OWNER",
      );
      const getsOwner = roles.some((role) => role.code === "OWNER");
      // Igual que la contraseña de un dueño: un administrador que no es dueño
      // no puede crear dueños ni sacarle el acceso a uno (si no, podría dar
      // el rol a otra cuenta suya y desplazar al dueño real).
      if (
        ((wasOwner && accessChanged) || (getsOwner && !wasOwner)) &&
        !(await esDueno(tx, actorId, organizationId))
      )
        throw new ForbiddenException(SOLO_DUENO);
      const retainsOwner = input.active && getsOwner;
      if (wasOwner && membership.active && !retainsOwner) {
        const owners = await tx.userOrganization.count({
          where: {
            organizationId,
            active: true,
            roles: { some: { role: { code: "OWNER" } } },
          },
        });
        if (owners <= 1)
          throw new ForbiddenException(
            "La farmacia tiene que conservar al menos un dueño activo.",
          );
      }
      if (input.active && !membership.active)
        await assertQuotaAvailable(tx, organizationId, "users");
      await tx.userOrganization.update({
        where: { id: membership.id },
        data: { active: input.active, displayName },
      });
      if (Object.keys(datos).length) await this.guardarDatos(tx, userId, datos);
      if (accessChanged) {
        await tx.userBranch.deleteMany({
          where: { userId, branch: { organizationId } },
        });
        await tx.userBranch.createMany({
          data: branchIds.map((branchId) => ({ userId, branchId })),
        });
        await tx.userOrganizationRole.deleteMany({
          where: { membershipId: membership.id },
        });
        await tx.userOrganizationRole.createMany({
          data: roleIds.map((roleId) => ({
            membershipId: membership.id,
            roleId,
          })),
        });
        if (personal && !roleIds.includes(personal.roleId))
          await borrarRolPersonal(tx, personal.roleId);
      }
      // Desactivado y sin otra farmacia activa: se le cortan las sesiones al
      // momento, no sólo los permisos (SISTEMA-93).
      let revokedSessions = 0;
      if (
        membership.active &&
        !input.active &&
        !(await tx.userOrganization.count({
          where: {
            userId,
            active: true,
            organizationId: { not: organizationId },
          },
        }))
      )
        ({ count: revokedSessions } = await tx.authSession.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        }));
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "USER",
          entityId: userId,
          action: "USER_UPDATED",
          before,
          after: revokedSessions ? { ...after, revokedSessions } : after,
        },
      });
      return { id: userId, ...after };
    });
  }

  async create(
    actorId: string,
    organizationId: string,
    email: string,
    password: string,
    branchIds: string[],
    roleIds: string[],
    displayName?: string,
    datosPersonales: DatosPersonales = {},
  ) {
    await this.assertPermission(actorId, organizationId, "USER_MANAGE");
    const normalizedEmail = email.trim().toLowerCase();
    const datos = datosParaGuardar(datosPersonales);
    if (
      datos.username &&
      (await this.prisma.user.findUnique({
        where: { username: datos.username },
        select: { id: true },
      }))
    )
      throw new ConflictException("Ese usuario ya está en uso. Elegí otro.");
    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existing) throw new ConflictException("Ese email ya está en uso.");
    const branches = await this.prisma.branch.findMany({
      where: { id: { in: branchIds }, organizationId, active: true },
    });
    const roles = await this.prisma.role.findMany({
      where: { id: { in: roleIds }, organizationId },
    });
    if (branches.length !== branchIds.length || roles.length !== roleIds.length)
      throw new ForbiddenException(
        "Revisá las sucursales y los roles: alguno no es de esta farmacia.",
      );
    if (
      roles.some((role) => role.code === "OWNER") &&
      !(await esDueno(this.prisma, actorId, organizationId))
    )
      throw new ForbiddenException(SOLO_DUENO);
    const passwordHash = await hash(password);
    return this.prisma.$transaction(async (tx) => {
      await assertQuotaAvailable(tx, organizationId, "users");
      const user = await tx.user.create({
        data: { email: normalizedEmail, passwordHash, ...datos },
      });
      const membership = await tx.userOrganization.create({
        data: {
          userId: user.id,
          organizationId,
          displayName: nombreVisible(displayName, datosPersonales),
        },
      });
      await tx.userBranch.createMany({
        data: branchIds.map((branchId) => ({ userId: user.id, branchId })),
      });
      await tx.userOrganizationRole.createMany({
        data: roleIds.map((roleId) => ({
          membershipId: membership.id,
          roleId,
        })),
      });
      return { id: user.id, email: user.email };
    });
  }

  /**
   * Permisos de una persona (SISTEMA-152): sigue siendo de su rol, con lo que
   * se le suma y se le saca. `null` (o los mismos del rol) vuelve a los del rol.
   */
  async ajustarPermisos(
    actorId: string,
    organizationId: string,
    userId: string,
    codigos: string[] | null,
  ) {
    await this.assertPermission(actorId, organizationId, "USER_MANAGE");
    await this.assertPermission(actorId, organizationId, "ROLE_MANAGE");
    if (actorId === userId)
      throw new ForbiddenException(
        "No podés cambiar tus propios permisos. Pedíselo a otro administrador.",
      );
    return this.prisma.$transaction(async (tx) => {
      const membership = await tx.userOrganization.findUnique({
        where: { userId_organizationId: { userId, organizationId } },
        include: {
          roles: {
            include: {
              role: {
                include: {
                  permissions: { include: { permission: true } },
                  basadoEn: {
                    include: { permissions: { include: { permission: true } } },
                  },
                },
              },
            },
          },
        },
      });
      if (!membership)
        throw new NotFoundException("El usuario no pertenece a la farmacia.");
      await tx.$queryRaw`SELECT id FROM "UserOrganization" WHERE id=${membership.id}::uuid FOR UPDATE`;
      if (membership.roles.some(({ role }) => role.code === "OWNER"))
        throw new ForbiddenException(
          "El dueño tiene siempre todos los permisos.",
        );
      const personal = membership.roles.find(({ role }) => role.personal);
      const base = personal?.role.basadoEn ?? membership.roles[0]?.role;
      if (!base || (!personal && membership.roles.length !== 1))
        throw new BadRequestException(
          "Para ajustar sus permisos, la persona tiene que tener un solo rol.",
        );
      // El contador tiene sus permisos fijos: se cambian en Finanzas → Contador.
      if (CODIGOS_ROL_CONTADOR.includes(base.code))
        throw new ForbiddenException(
          "Los permisos del contador se cambian en Tesorería o Contabilidad, botón Contador.",
        );
      const codigosBase = base.permissions.map(
        ({ permission }) => permission.code,
      );
      const antes = personal
        ? permisosEfectivos(
            codigosBase,
            personal.role.agregados,
            personal.role.quitados,
          )
        : [...codigosBase].sort();
      const ajustes = ajustesDesde(codigosBase, codigos ?? codigosBase);
      const sinAjustes = !ajustes.agregados.length && !ajustes.quitados.length;
      if (codigos) {
        const existentes = await tx.permission.count({
          where: { code: { in: codigos } },
        });
        if (existentes !== new Set(codigos).size)
          throw new BadRequestException("Revisá los permisos elegidos.");
      }
      if (sinAjustes) {
        if (personal) {
          await tx.userOrganizationRole.deleteMany({
            where: { membershipId: membership.id },
          });
          await tx.userOrganizationRole.create({
            data: { membershipId: membership.id, roleId: base.id },
          });
          await borrarRolPersonal(tx, personal.roleId);
        }
      } else if (personal) {
        await tx.role.update({
          where: { id: personal.roleId },
          data: ajustes,
        });
        await fijarPermisos(
          tx,
          personal.roleId,
          permisosEfectivos(codigosBase, ajustes.agregados, ajustes.quitados),
        );
      } else {
        // Mismo nombre que su rol: en todo el sistema sigue diciendo "Cajero".
        const rol = await tx.role.create({
          data: {
            organizationId,
            code: `${base.code.slice(0, 20)}_P${randomBytes(4).toString("hex").toUpperCase()}`,
            name: base.name,
            description: "Permisos ajustados para una persona.",
            personal: true,
            basadoEnId: base.id,
            ...ajustes,
          },
        });
        await fijarPermisos(
          tx,
          rol.id,
          permisosEfectivos(codigosBase, ajustes.agregados, ajustes.quitados),
        );
        await tx.userOrganizationRole.deleteMany({
          where: { membershipId: membership.id },
        });
        await tx.userOrganizationRole.create({
          data: { membershipId: membership.id, roleId: rol.id },
        });
      }
      const despues = permisosEfectivos(
        codigosBase,
        ajustes.agregados,
        ajustes.quitados,
      );
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "USER",
          entityId: userId,
          action: sinAjustes
            ? "USER_PERMISSIONS_RESET"
            : "USER_PERMISSIONS_ADJUSTED",
          before: { rol: base.code, permisos: antes },
          after: { rol: base.code, permisos: despues, ...ajustes },
        },
      });
      return { rol: base.name, ...ajustes };
    });
  }

  /** Datos del empleado; un usuario repetido se avisa en castellano. */
  private async guardarDatos(
    tx: Prisma.TransactionClient,
    userId: string,
    datos: ReturnType<typeof datosParaGuardar>,
  ) {
    try {
      await tx.user.update({ where: { id: userId }, data: datos });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException("Ese usuario ya está en uso. Elegí otro.");
      throw error;
    }
  }

  /**
   * Restablece la contrasena de otro usuario de la organizacion y cierra sus
   * sesiones. El usuario es global: solo se permite si pertenece unicamente a esta
   * organizacion, para no afectar su acceso a otra. La de un dueno solo la cambia
   * otro dueno. La auditoria no guarda la contrasena.
   */
  async resetPassword(
    actorId: string,
    organizationId: string,
    userId: string,
    password: string,
  ) {
    await this.assertPermission(actorId, organizationId, "USER_MANAGE");
    if (actorId === userId)
      throw new ForbiddenException(
        "No podés restablecer tu propia contraseña desde Usuarios.",
      );
    const passwordHash = await hash(password);
    return this.prisma.$transaction(async (tx) => {
      const [target, actor] = await Promise.all(
        [userId, actorId].map((id) =>
          tx.userOrganization.findUnique({
            where: { userId_organizationId: { userId: id, organizationId } },
            include: { roles: { include: { role: true } } },
          }),
        ),
      );
      if (!target)
        throw new ForbiddenException("El usuario no pertenece a la farmacia.");
      const isOwner = (
        membership: { roles: { role: { code: string } }[] } | null | undefined,
      ) => membership?.roles.some(({ role }) => role.code === "OWNER") ?? false;
      if (isOwner(target) && !isOwner(actor))
        throw new ForbiddenException(
          "La contraseña de un dueño solo la puede restablecer otro dueño.",
        );
      if ((await tx.userOrganization.count({ where: { userId } })) > 1)
        throw new ForbiddenException(
          "Este usuario también ingresa a otra farmacia. Pedí el cambio a soporte.",
        );
      const now = new Date();
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash, mustChangePassword: true },
      });
      const revoked = await tx.authSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "USER",
          entityId: userId,
          action: "PASSWORD_RESET_BY_ADMIN",
          after: { revokedSessions: revoked.count },
        },
      });
      return { revokedSessions: revoked.count };
    });
  }

  async getCreateOptions(actorId: string, organizationId: string) {
    await this.assertPermission(actorId, organizationId, "USER_MANAGE");
    const [branches, roles] = await this.prisma.$transaction([
      this.prisma.branch.findMany({
        where: { organizationId, active: true },
        select: { id: true, name: true, code: true },
        orderBy: { name: "asc" },
      }),
      this.prisma.role.findMany({
        where: { organizationId, personal: false },
        select: { id: true, code: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);
    return { branches, roles };
  }

  private async assertPermission(
    actorId: string,
    organizationId: string,
    permissionCode: string,
  ): Promise<void> {
    const membership = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actorId, organizationId } },
      include: {
        roles: {
          include: {
            role: {
              include: { permissions: { include: { permission: true } } },
            },
          },
        },
      },
    });
    const allowed =
      membership?.active &&
      membership.roles.some(({ role }) =>
        role.permissions.some(
          ({ permission }) => permission.code === permissionCode,
        ),
      );
    if (!allowed)
      throw new ForbiddenException(
        "No tenés permiso para esta operación. Pedíselo al dueño de la farmacia.",
      );
  }
}

/** Un rol personal que quedó sin persona se borra: no es un registro comercial. */
async function borrarRolPersonal(tx: Prisma.TransactionClient, roleId: string) {
  const enUso = await tx.userOrganizationRole.count({ where: { roleId } });
  if (enUso) return;
  await tx.rolePermission.deleteMany({ where: { roleId } });
  await tx.role.delete({ where: { id: roleId } });
}
