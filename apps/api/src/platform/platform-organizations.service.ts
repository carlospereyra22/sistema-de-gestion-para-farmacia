import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { type ModuloDeGestion, type Rubro } from "@gestion/contracts";
import { hash } from "@node-rs/argon2";
import { impideHabilitarMercadoPago } from "../mercado-pago/aplicacion";
import { sinContador } from "../finanzas/sin-contador";
import { ocultarEliminadosEnSucursalNueva } from "../catalog/eliminar-producto";
import { Prisma } from "@prisma/client";
import { randomBytes } from "node:crypto";

import {
  crearRolesPreventa,
  provisionOrganizationGraph,
} from "../organizations/organization-provisioning";
import { PrismaService } from "../prisma/prisma.service";
import { generateBranchCode } from "../organizations/branch-code";
import {
  existeEnElRubro,
  NOMBRE_DEL_MODULO,
  ordenarModulos,
} from "../organizations/modulos";
import { leerPaleta } from "../organizations/paleta";
import { recordPlatformAudit } from "./platform-audit";
import { PlatformBillingService } from "./platform-billing.service";
import { assertQuotaAvailable } from "./subscription-quota";
import {
  commercialToday,
  nextCut,
  resolveSubscriptionAccess,
} from "./subscription-access";
import {
  contractedQuota,
  extrasFor,
  feeLines,
  monthlyFeeMinor,
} from "./subscription-fee";
import { modulesForPlan, moduleOutsidePlan } from "./plan-modules";
import {
  PROMOCION_ALTA_KEY,
  leerPromocion,
  type PromocionAlta,
} from "./promocion-alta";

/** Sin plan elegido (clientes viejos de la API), el de antes. */
const DEFAULT_PLAN = "ESTANDAR";
const DAY_MS = 24 * 60 * 60 * 1000;
/** "Nuevas" y "usuarios nuevos" en el panel: los últimos 30 días. */
const NEW_DAYS = 30;

export type NewOrganizationUser = {
  email: string;
  displayName?: string;
  roleCode: string;
};

export type NewOrganizationInput = {
  organizationName: string;
  branchName: string;
  ownerEmail: string;
  trialDays: number;
  contactName?: string;
  contactPhone?: string;
  /** Alta paso a paso (SISTEMA-152). Todo opcional para no romper a nadie. */
  planId?: string;
  ownerName?: string;
  extraBranchNames?: string[];
  users?: NewOrganizationUser[];
  discountPercent?: number;
  discountedCharges?: number;
  /** Usuarios contratados de más, que el dueño crea después (SISTEMA-152). */
  extraUsers?: number;
  /** Rubro (SISTEMA-178): define los módulos con los que arranca. */
  rubro?: Rubro;
  /** El correo del dueño ya tiene cuenta: entra también a esta empresa. */
  usarCuentaExistente?: boolean;
};

export type SubscriptionChange = {
  extraUsers: number;
  extraBranches: number;
  agreedPriceMinor: string | null;
  /** Cambio de plan (SISTEMA-152): prende o apaga los módulos del plan. */
  planId?: string;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
};

export type PlanPrices = {
  baseMinor: string;
  extraUserMinor: string;
  extraBranchMinor: string;
  secondBranchMinor?: string | null;
  includedUsers?: number;
  usersPerExtraBranch?: number;
};

/** Lo que se audita al cambiar un plan. */
const planPrices = (plan: SubscriptionWithPlan["plan"]) => ({
  baseMinor: plan.baseMinor.toString(),
  extraUserMinor: plan.extraUserMinor.toString(),
  extraBranchMinor: plan.extraBranchMinor.toString(),
  secondBranchMinor: plan.secondBranchMinor?.toString() ?? null,
  includedUsers: plan.includedUsers,
  usersPerExtraBranch: plan.usersPerExtraBranch,
});

/** Roles que se pueden dar en el alta; el dueño ya es OWNER. */
const ALTA_ROLES = ["ADMIN", "EMPLEADO"];

const planView = (plan: SubscriptionWithPlan["plan"]) => ({
  ...plan,
  baseMinor: plan.baseMinor.toString(),
  extraUserMinor: plan.extraUserMinor.toString(),
  extraBranchMinor: plan.extraBranchMinor.toString(),
  secondBranchMinor: plan.secondBranchMinor?.toString() ?? null,
});

const subscriptionInclude = { plan: true } as const;

type SubscriptionWithPlan = Prisma.OrganizationSubscriptionGetPayload<{
  include: typeof subscriptionInclude;
}>;

const civilDate = (value: Date | null) =>
  value?.toISOString().slice(0, 10) ?? null;

/** La clave se muestra una sola vez y el sistema obliga a cambiarla al entrar. */
const temporaryPassword = () => randomBytes(12).toString("base64url");

function subscriptionView(subscription: SubscriptionWithPlan, now: Date) {
  const access = resolveSubscriptionAccess(subscription, now);
  return {
    ...access,
    nextCut: nextCut(access, now),
    exempt: subscription.exempt,
    trialEndsAt: civilDate(subscription.trialEndsAt),
    paidThrough: civilDate(subscription.paidThrough),
    extendedUntil: civilDate(subscription.extendedUntil),
    extendedReason: subscription.extendedReason,
    extraUsers: subscription.extraUsers,
    extraBranches: subscription.extraBranches,
    agreedPriceMinor: subscription.agreedPriceMinor?.toString() ?? null,
    contactName: subscription.contactName,
    contactPhone: subscription.contactPhone,
    contactEmail: subscription.contactEmail,
    feeMinor: monthlyFeeMinor(subscription.plan, subscription).toString(),
    // Renglones de lista; con precio acordado o exenta, el abono es otro.
    feeLines: feeLines(subscription.plan, subscription).map((line) => ({
      ...line,
      unitMinor: line.unitMinor.toString(),
      amountMinor: line.amountMinor.toString(),
    })),
    quota: contractedQuota(subscription.plan, subscription),
    discountPercent: subscription.discountPercent,
    discountedCharges: subscription.discountedCharges,
    plan: {
      id: subscription.plan.id,
      code: subscription.plan.code,
      name: subscription.plan.name,
      catalogIncluded: subscription.plan.catalogIncluded,
      iaIncluded: subscription.plan.iaIncluded,
      offered: subscription.plan.offered,
    },
  };
}

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

/** Solo datos comerciales: el panel nunca lee ventas, clientes ni stock de una farmacia. */
@Injectable()
export class PlatformOrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: PlatformBillingService,
  ) {}

  async list() {
    const now = new Date();
    const balances = await this.billing.balances();
    const organizations = await this.prisma.organization.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        rubro: true,
        createdAt: true,
        catalogEnabled: true,
        preventaEnabled: true,
        pointsEnabled: true,
        juegosEnabled: true,
        iaCatalogoEnabled: true,
        iaGestionEnabled: true,
        mercadoPagoEnabled: true,
        modoEnabled: true,
        paywayEnabled: true,
        subscription: { include: subscriptionInclude },
        // Para el selector de Soporte: farmacia o sucursal (SISTEMA-89).
        branches: {
          where: { active: true, deletedAt: null },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        },
        _count: {
          select: {
            branches: { where: { active: true, deletedAt: null } },
            userMemberships: { where: { active: true, ...sinContador } },
          },
        },
        // Usuarios sumados en los últimos 30 días (SISTEMA-152).
        userMemberships: {
          where: {
            active: true,
            createdAt: { gte: daysAgo(NEW_DAYS) },
            ...sinContador,
          },
          select: { id: true },
        },
      },
    });
    return organizations.map(
      ({ subscription, _count, userMemberships, ...organization }) => ({
        ...organization,
        balanceMinor: (balances.get(organization.id) ?? 0n).toString(),
        activeBranches: _count.branches,
        activeUsers: _count.userMemberships,
        newUsers: userMemberships.length,
        subscription: subscription ? subscriptionView(subscription, now) : null,
      }),
    );
  }

  async detail(organizationId: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        id: true,
        name: true,
        rubro: true,
        modulosApagados: true,
        createdAt: true,
        // Módulos aparte (SISTEMA-107): el switch del detalle lo muestra.
        catalogEnabled: true,
        preventaEnabled: true,
        pointsEnabled: true,
        juegosEnabled: true,
        // IA del catálogo y de la gestión, cada una aparte (DRO-46).
        iaCatalogoEnabled: true,
        iaGestionEnabled: true,
        mercadoPagoEnabled: true,
        modoEnabled: true,
        paywayEnabled: true,
        paleta: true,
        subscription: { include: subscriptionInclude },
        branches: {
          where: { deletedAt: null },
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            code: true,
            active: true,
            createdAt: true,
          },
        },
        userMemberships: {
          orderBy: { createdAt: "asc" },
          select: {
            active: true,
            displayName: true,
            // Desde cuándo está en la farmacia: el panel marca los nuevos.
            createdAt: true,
            user: {
              select: {
                id: true,
                email: true,
                mustChangePassword: true,
                branches: { select: { branchId: true } },
              },
            },
            roles: { select: { role: { select: { code: true, name: true } } } },
          },
        },
        // Los roles personales (SISTEMA-152) no se ofrecen al crear usuarios.
        roles: {
          where: { personal: false },
          orderBy: { name: "asc" },
          select: { code: true, name: true },
        },
      },
    });
    if (!organization) throw new NotFoundException("Empresa no encontrada.");
    const { subscription, userMemberships, ...rest } = organization;
    return {
      ...rest,
      billing: await this.billing.ledger(organizationId),
      subscription: subscription
        ? subscriptionView(subscription, new Date())
        : null,
      users: userMemberships.map(({ user, roles, ...membership }) => ({
        ...membership,
        id: user.id,
        email: user.email,
        mustChangePassword: user.mustChangePassword,
        // Sucursales de esta farmacia a las que tiene acceso.
        branchIds: user.branches
          .map(({ branchId }) => branchId)
          .filter((id) => rest.branches.some((branch) => branch.id === id)),
        roles: roles.map(({ role }) => role),
      })),
    };
  }

  /**
   * Alta completa (SISTEMA-152): farmacia, sucursales, roles, dueño, usuarios,
   * suscripción con su plan y la promoción. O se crea todo, o nada.
   */
  async create(actorId: string, input: NewOrganizationInput) {
    const email = input.ownerEmail.trim().toLowerCase();
    const users = (input.users ?? []).map((user) => ({
      email: user.email.trim().toLowerCase(),
      displayName: user.displayName?.trim() || null,
      roleCode: user.roleCode,
    }));
    const extraBranchNames = (input.extraBranchNames ?? []).map((name) =>
      name.trim(),
    );
    const emails = [email, ...users.map((user) => user.email)];
    if (new Set(emails).size !== emails.length)
      throw new BadRequestException(
        "Hay correos repetidos. Cada usuario necesita uno distinto.",
      );
    const branchNames = [input.branchName.trim(), ...extraBranchNames];
    if (
      new Set(branchNames.map((name) => name.toLocaleLowerCase("es-AR")))
        .size !== branchNames.length
    )
      throw new BadRequestException(
        "Hay sucursales con el mismo nombre. Poné uno distinto a cada una.",
      );
    if (users.some((user) => !ALTA_ROLES.includes(user.roleCode)))
      throw new BadRequestException("Elegí Administrador o Empleado.");
    const credentials = await Promise.all(
      emails.map(async () => {
        const password = temporaryPassword();
        return { password, passwordHash: await hash(password) };
      }),
    );
    const [ownerCredential, ...userCredentials] = credentials as [
      (typeof credentials)[number],
      ...typeof credentials,
    ];
    const trialEndsAt = new Date(
      Date.parse(`${commercialToday(new Date())}T00:00:00.000Z`) +
        input.trialDays * DAY_MS,
    );
    return this.prisma.$transaction(
      async (tx) => {
        // El dueño puede tener ya una cuenta en otra empresa (SISTEMA-178); los
        // demás usuarios del alta son siempre nuevos.
        const cuenta = await this.cuentaParaVincular(
          tx,
          email,
          input.usarCuentaExistente,
        );
        for (const { email: address } of users)
          await this.assertEmailAvailable(tx, address);
        const plan = input.planId
          ? await tx.subscriptionPlan.findUnique({
              where: { id: input.planId },
            })
          : await tx.subscriptionPlan.findUniqueOrThrow({
              where: { code: DEFAULT_PLAN },
            });
        if (!plan) throw new NotFoundException("Plan no encontrado.");
        if (input.planId && !plan.offered)
          throw new BadRequestException(
            "Ese plan ya no se ofrece. Elegí uno de los planes vigentes.",
          );
        const { organization, branch, owner } =
          await provisionOrganizationGraph(tx, {
            organizationName: input.organizationName.trim(),
            branchName: branchNames[0]!,
            ownerEmail: email,
            ownerPasswordHash: ownerCredential.passwordHash,
            ownerMustChangePassword: true,
            ownerUserId: cuenta?.id,
            rubro: input.rubro,
          });
        if (input.ownerName?.trim())
          await tx.userOrganization.update({
            where: {
              userId_organizationId: {
                userId: owner.id,
                organizationId: organization.id,
              },
            },
            data: { displayName: input.ownerName.trim() },
          });
        // Los módulos del plan quedan prendidos desde el primer día.
        if (input.planId)
          await tx.organization.update({
            where: { id: organization.id },
            data: modulesForPlan(plan),
          });
        const branchIds = [branch.id];
        for (const name of extraBranchNames) {
          const created = await tx.branch.create({
            data: {
              organizationId: organization.id,
              name,
              code: await generateBranchCode(tx, organization.id, name),
            },
            select: { id: true },
          });
          branchIds.push(created.id);
        }
        // El dueño ve todas las sucursales, como al crearlas desde el panel.
        await tx.userBranch.createMany({
          data: branchIds
            .slice(1)
            .map((branchId) => ({ userId: owner.id, branchId })),
        });
        const roles = await tx.role.findMany({
          where: { organizationId: organization.id, code: { in: ALTA_ROLES } },
          select: { id: true, code: true },
        });
        for (const [index, user] of users.entries()) {
          const role = roles.find(({ code }) => code === user.roleCode);
          if (!role) throw new NotFoundException("Rol no encontrado.");
          await tx.user.create({
            data: {
              email: user.email,
              passwordHash: userCredentials[index]!.passwordHash,
              mustChangePassword: true,
              organizations: {
                create: {
                  organizationId: organization.id,
                  displayName: user.displayName,
                  roles: { create: { roleId: role.id } },
                },
              },
              branches: {
                create: branchIds.map((branchId) => ({ branchId })),
              },
            },
          });
        }
        const necesarios = extrasFor(plan, {
          branches: branchIds.length,
          users: emails.length,
        });
        // El cupo contratado: lo que piden los usuarios creados, o más si se
        // contrataron para que el dueño los cree después.
        const extras = {
          ...necesarios,
          extraUsers: Math.max(necesarios.extraUsers, input.extraUsers ?? 0),
        };
        const promocion = {
          discountPercent: input.discountPercent ?? 0,
          discountedCharges: input.discountedCharges ?? 0,
        };
        await tx.organizationSubscription.create({
          data: {
            organizationId: organization.id,
            planId: plan.id,
            trialEndsAt,
            ...extras,
            ...promocion,
            contactName: input.contactName?.trim() || null,
            contactPhone: input.contactPhone?.trim() || null,
            contactEmail: email,
          },
        });
        const after = {
          name: organization.name,
          rubro: organization.rubro,
          ownerEmail: email,
          ...(cuenta ? { cuentaExistente: true } : {}),
          plan: plan.code,
          branches: branchNames,
          users: users.map(({ email: address, roleCode }) => ({
            email: address,
            roleCode,
          })),
          ...extras,
          trialDays: input.trialDays,
          ...promocion,
        };
        await tx.auditLog.create({
          data: {
            organizationId: organization.id,
            branchId: branch.id,
            actorId,
            entityType: "Organization",
            entityId: organization.id,
            action: "ORGANIZATION_CREATED_BY_PLATFORM",
            after,
          },
        });
        await recordPlatformAudit(tx, {
          actorId,
          action: "PLATFORM_ORGANIZATION_CREATED",
          entityType: "Organization",
          entityId: organization.id,
          organizationId: organization.id,
          after,
        });
        return {
          id: organization.id,
          name: organization.name,
          email: owner.email,
          // Con cuenta existente no hay clave nueva: entra con la de siempre.
          temporaryPassword: cuenta ? null : ownerCredential.password,
          // Las claves de todos, para entregarlas juntas (se ven una sola vez).
          users: [
            {
              email: owner.email,
              role: "Dueño",
              temporaryPassword: cuenta ? null : ownerCredential.password,
            },
            ...users.map((user, index) => ({
              email: user.email,
              role: user.roleCode === "ADMIN" ? "Administrador" : "Empleado",
              temporaryPassword: userCredentials[index]!.password,
            })),
          ],
        };
      },
      { timeout: 60000 },
    );
  }

  async addUser(
    actorId: string,
    organizationId: string,
    input: {
      email: string;
      displayName?: string;
      roleCode: string;
      /** Con el cupo lleno, contrata un usuario extra (SISTEMA-152). */
      expandQuota?: boolean;
      /** Cada usuario ve sólo sus sucursales; sin indicar, todas. */
      branchIds?: string[];
      /** El correo ya tiene cuenta: suma esta empresa (SISTEMA-178). */
      usarCuentaExistente?: boolean;
    },
  ) {
    const email = input.email.trim().toLowerCase();
    const password = temporaryPassword();
    const passwordHash = await hash(password);
    return this.prisma.$transaction(async (tx) => {
      const cuenta = await this.cuentaParaVincular(
        tx,
        email,
        input.usarCuentaExistente,
      );
      if (
        cuenta &&
        (await tx.userOrganization.findUnique({
          where: {
            userId_organizationId: { userId: cuenta.id, organizationId },
          },
          select: { id: true },
        }))
      )
        throw new ConflictException("Esa persona ya está en esta empresa.");
      const expanded = await assertQuotaAvailable(
        tx,
        organizationId,
        "users",
        input.expandQuota,
      );
      const role = await tx.role.findUnique({
        where: {
          organizationId_code: { organizationId, code: input.roleCode },
        },
      });
      if (!role) throw new NotFoundException("Rol no encontrado.");
      const branches = await tx.branch.findMany({
        where: {
          organizationId,
          active: true,
          deletedAt: null,
          ...(input.branchIds ? { id: { in: input.branchIds } } : {}),
        },
        select: { id: true },
      });
      if (
        input.branchIds &&
        (!input.branchIds.length ||
          branches.length !== new Set(input.branchIds).size)
      )
        throw new BadRequestException(
          "Elegí al menos una sucursal activa de esta empresa.",
        );
      const acceso = {
        organizations: {
          create: {
            organizationId,
            displayName: input.displayName?.trim() || null,
            roles: { create: { roleId: role.id } },
          },
        },
        branches: {
          create: branches.map(({ id }) => ({ branchId: id })),
        },
      };
      const user = cuenta
        ? await tx.user.update({
            where: { id: cuenta.id },
            data: acceso,
            select: { id: true, email: true },
          })
        : await tx.user.create({
            data: { email, passwordHash, mustChangePassword: true, ...acceso },
            select: { id: true, email: true },
          });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "USER",
          entityId: user.id,
          action: cuenta
            ? "USER_LINKED_BY_PLATFORM"
            : "USER_CREATED_BY_PLATFORM",
          after: { email, roleCode: input.roleCode },
        },
      });
      await recordPlatformAudit(tx, {
        actorId,
        action: cuenta ? "PLATFORM_USER_LINKED" : "PLATFORM_USER_CREATED",
        entityType: "User",
        entityId: user.id,
        organizationId,
        after: {
          email,
          roleCode: input.roleCode,
          expandedQuota: expanded,
          branchIds: branches.map(({ id }) => id),
        },
      });
      return {
        email: user.email,
        temporaryPassword: cuenta ? null : password,
      };
    });
  }

  /**
   * Quien crea la sucursal acá no pertenece a la farmacia: se les asigna a sus dueños,
   * porque si no nadie podría operarla hasta que alguien la asigne a mano.
   */
  async addBranch(
    actorId: string,
    organizationId: string,
    input: { name: string; expandQuota?: boolean },
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const organization = await tx.organization.findUnique({
          where: { id: organizationId },
          select: { id: true },
        });
        if (!organization)
          throw new NotFoundException("Empresa no encontrada.");
        const expanded = await assertQuotaAvailable(
          tx,
          organizationId,
          "branches",
          input.expandQuota,
        );
        const name = input.name.trim();
        const branch = await tx.branch.create({
          data: {
            organizationId,
            name,
            code: await generateBranchCode(tx, organizationId, name),
          },
          select: { id: true, name: true, code: true },
        });
        await ocultarEliminadosEnSucursalNueva(tx, organizationId, branch.id);
        const owners = await tx.userOrganization.findMany({
          where: {
            organizationId,
            active: true,
            roles: { some: { role: { code: "OWNER" } } },
          },
          select: { userId: true },
        });
        await tx.userBranch.createMany({
          data: owners.map(({ userId }) => ({ userId, branchId: branch.id })),
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            branchId: branch.id,
            actorId,
            entityType: "BRANCH",
            entityId: branch.id,
            action: "CREATED_BY_PLATFORM",
            after: { ...branch },
          },
        });
        await recordPlatformAudit(tx, {
          actorId,
          action: "PLATFORM_BRANCH_CREATED",
          entityType: "Branch",
          entityId: branch.id,
          organizationId,
          after: { ...branch, expandedQuota: expanded },
        });
        return branch;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException(
          "Se creó otra sucursal al mismo tiempo. Volvé a intentarlo.",
        );
      throw error;
    }
  }

  async resetPassword(actorId: string, organizationId: string, userId: string) {
    const password = temporaryPassword();
    const passwordHash = await hash(password);
    return this.prisma.$transaction(async (tx) => {
      const membership = await tx.userOrganization.findUnique({
        where: { userId_organizationId: { userId, organizationId } },
        select: { user: { select: { email: true } } },
      });
      if (!membership) throw new NotFoundException("Usuario no encontrado.");
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash, mustChangePassword: true },
      });
      await tx.authSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "USER",
          entityId: userId,
          action: "PASSWORD_RESET_BY_PLATFORM",
        },
      });
      await recordPlatformAudit(tx, {
        actorId,
        action: "PLATFORM_PASSWORD_RESET",
        entityType: "User",
        entityId: userId,
        organizationId,
        after: { email: membership.user.email },
      });
      return { email: membership.user.email, temporaryPassword: password };
    });
  }

  async updateSubscription(
    actorId: string,
    organizationId: string,
    input: SubscriptionChange,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "OrganizationSubscription" WHERE "organizationId"=${organizationId}::uuid FOR UPDATE`;
      const before = await tx.organizationSubscription.findUnique({
        where: { organizationId },
        include: subscriptionInclude,
      });
      if (!before) throw new NotFoundException("Empresa no encontrada.");
      const plan =
        input.planId && input.planId !== before.planId
          ? await tx.subscriptionPlan.findUnique({
              where: { id: input.planId },
            })
          : null;
      if (input.planId && input.planId !== before.planId && !plan)
        throw new NotFoundException("Plan no encontrado.");
      // Cambio de plan (SISTEMA-152): los módulos del plan nuevo, salvo exenta.
      if (plan && !before.exempt)
        await tx.organization.update({
          where: { id: organizationId },
          data: modulesForPlan(plan),
        });
      const after = await tx.organizationSubscription.update({
        where: { organizationId },
        data: {
          ...(plan ? { planId: plan.id } : {}),
          extraUsers: input.extraUsers,
          extraBranches: input.extraBranches,
          agreedPriceMinor:
            input.agreedPriceMinor === null
              ? null
              : BigInt(input.agreedPriceMinor),
          contactName: input.contactName?.trim() || null,
          contactPhone: input.contactPhone?.trim() || null,
          contactEmail: input.contactEmail?.trim() || null,
        },
        include: subscriptionInclude,
      });
      await recordPlatformAudit(tx, {
        actorId,
        action: "PLATFORM_SUBSCRIPTION_UPDATED",
        entityType: "OrganizationSubscription",
        entityId: after.id,
        organizationId,
        before: {
          plan: before.plan.code,
          extraUsers: before.extraUsers,
          extraBranches: before.extraBranches,
          agreedPriceMinor: before.agreedPriceMinor?.toString() ?? null,
        },
        after: {
          plan: after.plan.code,
          extraUsers: after.extraUsers,
          extraBranches: after.extraBranches,
          agreedPriceMinor: after.agreedPriceMinor?.toString() ?? null,
        },
      });
      return subscriptionView(after, new Date());
    });
  }

  /**
   * Módulos que se contratan aparte: catálogo online (SISTEMA-107) y preventa
   * (SISTEMA-108). Apagado, la farmacia no ve la pantalla y la API responde
   * 403; no se borra nada de lo cargado.
   */
  async updateModules(
    actorId: string,
    organizationId: string,
    input: {
      catalogEnabled?: boolean;
      preventaEnabled?: boolean;
      pointsEnabled?: boolean;
      juegosEnabled?: boolean;
      iaCatalogoEnabled?: boolean;
      iaGestionEnabled?: boolean;
      mercadoPagoEnabled?: boolean;
      modoEnabled?: boolean;
      paywayEnabled?: boolean;
    },
  ) {
    const modulos = {
      catalogEnabled: true,
      preventaEnabled: true,
      pointsEnabled: true,
      juegosEnabled: true,
      iaCatalogoEnabled: true,
      iaGestionEnabled: true,
      mercadoPagoEnabled: true,
      modoEnabled: true,
      paywayEnabled: true,
    } as const;
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${organizationId}::uuid FOR UPDATE`;
      const before = await tx.organization.findUnique({
        where: { id: organizationId },
        select: modulos,
      });
      if (!before) throw new NotFoundException("Empresa no encontrada.");
      // Catálogo e IA dependen del plan (SISTEMA-152).
      const subscription = await tx.organizationSubscription.findUnique({
        where: { organizationId },
        include: subscriptionInclude,
      });
      const outside =
        subscription &&
        moduleOutsidePlan(subscription.plan, subscription.exempt, input);
      if (outside) throw new ConflictException(outside);
      const sinAplicacion = impideHabilitarMercadoPago(before, input);
      if (sinAplicacion) throw new ConflictException(sinAplicacion);
      const after = await tx.organization.update({
        where: { id: organizationId },
        data: {
          ...(input.catalogEnabled !== undefined
            ? { catalogEnabled: input.catalogEnabled }
            : {}),
          ...(input.preventaEnabled !== undefined
            ? { preventaEnabled: input.preventaEnabled }
            : {}),
          ...(input.pointsEnabled !== undefined
            ? { pointsEnabled: input.pointsEnabled }
            : {}),
          ...(input.juegosEnabled !== undefined
            ? { juegosEnabled: input.juegosEnabled }
            : {}),
          ...(input.iaCatalogoEnabled !== undefined
            ? { iaCatalogoEnabled: input.iaCatalogoEnabled }
            : {}),
          ...(input.iaGestionEnabled !== undefined
            ? { iaGestionEnabled: input.iaGestionEnabled }
            : {}),
          ...(input.mercadoPagoEnabled !== undefined
            ? { mercadoPagoEnabled: input.mercadoPagoEnabled }
            : {}),
          ...(input.modoEnabled !== undefined
            ? { modoEnabled: input.modoEnabled }
            : {}),
          ...(input.paywayEnabled !== undefined
            ? { paywayEnabled: input.paywayEnabled }
            : {}),
        },
        select: modulos,
      });
      // Puntos (SISTEMA-129): apagado no se borra nada; los saldos quedan.
      if (before.pointsEnabled !== after.pointsEnabled)
        await recordPlatformAudit(tx, {
          actorId,
          action: after.pointsEnabled
            ? "PLATFORM_POINTS_ENABLED"
            : "PLATFORM_POINTS_DISABLED",
          entityType: "Organization",
          entityId: organizationId,
          organizationId,
          before: { pointsEnabled: before.pointsEnabled },
          after: { pointsEnabled: after.pointsEnabled },
        });
      // Juegos (SISTEMA-133): apagado no se borra nada; juegos, tickets y
      // premios quedan guardados.
      if (before.juegosEnabled !== after.juegosEnabled)
        await recordPlatformAudit(tx, {
          actorId,
          action: after.juegosEnabled
            ? "PLATFORM_JUEGOS_ENABLED"
            : "PLATFORM_JUEGOS_DISABLED",
          entityType: "Organization",
          entityId: organizationId,
          organizationId,
          before: { juegosEnabled: before.juegosEnabled },
          after: { juegosEnabled: after.juegosEnabled },
        });
      // IA (SISTEMA-135), Mercado Pago (SISTEMA-136), MODO y Payway
      // (SISTEMA-225): cada uno por separado.
      for (const [campo, accion] of [
        ["iaCatalogoEnabled", "PLATFORM_IA_CATALOGO"],
        ["iaGestionEnabled", "PLATFORM_IA_GESTION"],
        ["mercadoPagoEnabled", "PLATFORM_MERCADO_PAGO"],
        ["modoEnabled", "PLATFORM_MODO"],
        ["paywayEnabled", "PLATFORM_PAYWAY"],
      ] as const)
        if (before[campo] !== after[campo])
          await recordPlatformAudit(tx, {
            actorId,
            action: `${accion}_${after[campo] ? "ENABLED" : "DISABLED"}`,
            entityType: "Organization",
            entityId: organizationId,
            organizationId,
            before: { [campo]: before[campo] },
            after: { [campo]: after[campo] },
          });
      if (before.catalogEnabled !== after.catalogEnabled)
        await recordPlatformAudit(tx, {
          actorId,
          action: after.catalogEnabled
            ? "PLATFORM_CATALOG_ENABLED"
            : "PLATFORM_CATALOG_DISABLED",
          entityType: "Organization",
          entityId: organizationId,
          organizationId,
          before: { catalogEnabled: before.catalogEnabled },
          after: { catalogEnabled: after.catalogEnabled },
        });
      if (before.preventaEnabled !== after.preventaEnabled) {
        // Preventa (SISTEMA-108): al prenderla quedan listos los roles
        // Preventista y Repartidor (si la farmacia no los tenía).
        const rolesCreados = after.preventaEnabled
          ? await crearRolesPreventa(tx, organizationId)
          : [];
        await recordPlatformAudit(tx, {
          actorId,
          action: after.preventaEnabled
            ? "PLATFORM_PREVENTA_ENABLED"
            : "PLATFORM_PREVENTA_DISABLED",
          entityType: "Organization",
          entityId: organizationId,
          organizationId,
          before: { preventaEnabled: before.preventaEnabled },
          after: { preventaEnabled: after.preventaEnabled, rolesCreados },
        });
      }
      return after;
    });
  }

  /**
   * Rubro y módulos de la gestión (SISTEMA-178). Cambiar el rubro no toca los
   * módulos: se prenden o apagan de a uno. Apagar no borra nada.
   */
  async updateGestion(
    actorId: string,
    organizationId: string,
    input: { rubro?: Rubro; modulo?: ModuloDeGestion; prendido?: boolean },
  ) {
    const { modulo, prendido } = input;
    if (
      (modulo === undefined) !== (prendido === undefined) ||
      (!modulo && !input.rubro)
    )
      throw new BadRequestException("Indicá qué cambiar de la empresa.");
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${organizationId}::uuid FOR UPDATE`;
      const select = { rubro: true, modulosApagados: true } as const;
      const before = await tx.organization.findUnique({
        where: { id: organizationId },
        select,
      });
      if (!before) throw new NotFoundException("Empresa no encontrada.");
      if (
        modulo &&
        prendido &&
        !existeEnElRubro(modulo, input.rubro ?? before.rubro)
      )
        throw new BadRequestException(
          `${NOMBRE_DEL_MODULO[modulo]} es sólo para ${modulo === "MASCOTAS" ? "veterinarias" : modulo === "OPTICA" ? "ópticas" : "farmacias"}.`,
        );
      const after = await tx.organization.update({
        where: { id: organizationId },
        data: {
          ...(input.rubro ? { rubro: input.rubro } : {}),
          ...(modulo
            ? {
                modulosApagados: ordenarModulos(
                  prendido
                    ? before.modulosApagados.filter((otro) => otro !== modulo)
                    : [...before.modulosApagados, modulo],
                ),
              }
            : {}),
        },
        select,
      });
      if (
        before.rubro !== after.rubro ||
        before.modulosApagados.join() !== after.modulosApagados.join()
      )
        await recordPlatformAudit(tx, {
          actorId,
          action: "PLATFORM_GESTION_UPDATED",
          entityType: "Organization",
          entityId: organizationId,
          organizationId,
          before,
          after,
        });
      return after;
    });
  }

  /**
   * De quién es un correo (SISTEMA-178), para ofrecer sumarle una empresa en
   * vez de crear otra cuenta. Sólo lo consulta el superadmin.
   */
  async cuenta(correo: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: correo.trim().toLowerCase() },
      select: {
        email: true,
        active: true,
        platformAdmin: { select: { userId: true } },
        organizations: {
          where: { active: true },
          orderBy: { createdAt: "asc" },
          select: {
            displayName: true,
            organization: { select: { id: true, name: true, rubro: true } },
          },
        },
      },
    });
    if (!user) return { existe: false as const };
    return {
      existe: true as const,
      email: user.email,
      sePuedeUsar: user.active && !user.platformAdmin,
      nombre:
        user.organizations.find(({ displayName }) => displayName)
          ?.displayName ?? null,
      empresas: user.organizations.map(({ organization }) => organization),
    };
  }

  /**
   * Paleta de la farmacia (SISTEMA-124). Se guarda completa (los 10 colores) o
   * null para volver a los de siempre. Queda en la auditoría de plataforma.
   */
  async updatePaleta(actorId: string, organizationId: string, valor: unknown) {
    const paleta = valor === null ? null : leerPaleta(valor);
    if (valor !== null && !paleta)
      throw new BadRequestException(
        "La paleta tiene que tener los 10 colores en formato #rrggbb.",
      );
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.organization.findUnique({
        where: { id: organizationId },
        select: { paleta: true },
      });
      if (!antes) throw new NotFoundException("Empresa no encontrada.");
      await tx.organization.update({
        where: { id: organizationId },
        data: { paleta: paleta ?? Prisma.DbNull },
      });
      await recordPlatformAudit(tx, {
        actorId,
        action: "PLATFORM_PALETA_UPDATED",
        entityType: "Organization",
        entityId: organizationId,
        organizationId,
        before: { paleta: leerPaleta(antes.paleta) },
        after: { paleta },
      });
      return { paleta };
    });
  }

  async plans() {
    const plans = await this.prisma.subscriptionPlan.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
    return plans.map(planView);
  }

  async updatePlan(actorId: string, planId: string, input: PlanPrices) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.subscriptionPlan.findUnique({
        where: { id: planId },
      });
      if (!before) throw new NotFoundException("Plan no encontrado.");
      const after = await tx.subscriptionPlan.update({
        where: { id: planId },
        data: {
          baseMinor: BigInt(input.baseMinor),
          extraUserMinor: BigInt(input.extraUserMinor),
          extraBranchMinor: BigInt(input.extraBranchMinor),
          ...(input.secondBranchMinor !== undefined
            ? {
                secondBranchMinor:
                  input.secondBranchMinor === null
                    ? null
                    : BigInt(input.secondBranchMinor),
              }
            : {}),
          ...(input.includedUsers !== undefined
            ? { includedUsers: input.includedUsers }
            : {}),
          ...(input.usersPerExtraBranch !== undefined
            ? { usersPerExtraBranch: input.usersPerExtraBranch }
            : {}),
        },
      });
      await recordPlatformAudit(tx, {
        actorId,
        action: "PLATFORM_PLAN_UPDATED",
        entityType: "SubscriptionPlan",
        entityId: planId,
        before: planPrices(before),
        after: planPrices(after),
      });
      return { id: after.id };
    });
  }

  /** Promoción de alta vigente (SISTEMA-152). */
  async promocion(): Promise<PromocionAlta> {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: PROMOCION_ALTA_KEY },
    });
    return leerPromocion(setting?.value);
  }

  /** Vale para las altas que vengan: las farmacias ya creadas conservan la suya. */
  async updatePromocion(actorId: string, input: PromocionAlta) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.platformSetting.findUnique({
        where: { key: PROMOCION_ALTA_KEY },
      });
      const value = {
        trialDays: input.trialDays,
        discountPercent: input.discountPercent,
        discountedCharges: input.discountedCharges,
      };
      await tx.platformSetting.upsert({
        where: { key: PROMOCION_ALTA_KEY },
        update: { value },
        create: { key: PROMOCION_ALTA_KEY, value },
      });
      await recordPlatformAudit(tx, {
        actorId,
        action: "PLATFORM_PROMOCION_UPDATED",
        before: leerPromocion(before?.value),
        after: value,
      });
      return value;
    });
  }

  /**
   * La cuenta a la que se le suma la empresa, o nada si el correo es nuevo.
   * Nunca se vincula sin que el superadmin lo confirme.
   */
  private async cuentaParaVincular(
    tx: Prisma.TransactionClient,
    email: string,
    confirmado = false,
  ) {
    if (!confirmado) {
      await this.assertEmailAvailable(tx, email);
      return null;
    }
    const cuenta = await tx.user.findUnique({
      where: { email },
      select: {
        id: true,
        active: true,
        platformAdmin: { select: { userId: true } },
      },
    });
    if (!cuenta) return null;
    if (!cuenta.active || cuenta.platformAdmin)
      throw new ConflictException(
        "Esa cuenta no se puede usar en una empresa. Usá otro correo.",
      );
    return cuenta;
  }

  private async assertEmailAvailable(
    tx: Prisma.TransactionClient,
    email: string,
  ) {
    if (await tx.user.findUnique({ where: { email }, select: { id: true } }))
      throw new ConflictException(
        "Ese correo ya tiene una cuenta. Usá otro para esta persona.",
      );
  }
}
