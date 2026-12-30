import {
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Param,
  ParseUUIDPipe,
  Req,
  UseGuards,
} from "@nestjs/common";

import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { sinContador } from "../finanzas/sin-contador";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { PrismaService } from "../prisma/prisma.service";
import { PlatformBillingService } from "./platform-billing.service";
import {
  commercialToday,
  coveredUntil,
  nextCut,
  resolveSubscriptionAccess,
} from "./subscription-access";
import { AlwaysAvailable } from "./subscription-gate";
import { contractedQuota } from "./subscription-fee";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Lo que la farmacia ve de su abono. El saldo, solo el dueño. */
@Injectable()
export class SubscriptionStatusService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: PlatformBillingService,
  ) {}

  async status(actorId: string, organizationId: string) {
    const membership = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actorId, organizationId } },
      select: {
        active: true,
        roles: { select: { role: { select: { code: true } } } },
      },
    });
    if (!membership?.active)
      throw new ForbiddenException("No pertenecés a esta empresa.");
    const isOwner = membership.roles.some(({ role }) => role.code === "OWNER");
    const subscription = await this.prisma.organizationSubscription.findUnique({
      where: { organizationId },
      include: { plan: true },
    });
    // Plan, módulos que incluye y cupo usado (SISTEMA-152), para Roles y permisos.
    const [usuarios, sucursales, organizacion] = await Promise.all([
      this.prisma.userOrganization.count({
        where: { organizationId, active: true, ...sinContador },
      }),
      this.prisma.branch.count({
        where: { organizationId, active: true, deletedAt: null },
      }),
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: {
          catalogEnabled: true,
          preventaEnabled: true,
          pointsEnabled: true,
          juegosEnabled: true,
          mercadoPagoEnabled: true,
          modoEnabled: true,
          paywayEnabled: true,
          iaGestionEnabled: true,
        },
      }),
    ]);
    const modulos = {
      catalog: Boolean(organizacion?.catalogEnabled),
      preventa: Boolean(organizacion?.preventaEnabled),
      points: Boolean(organizacion?.pointsEnabled),
      juegos: Boolean(organizacion?.juegosEnabled),
      mercadoPago: Boolean(organizacion?.mercadoPagoEnabled),
      modo: Boolean(organizacion?.modoEnabled),
      payway: Boolean(organizacion?.paywayEnabled),
      iaGestion: Boolean(organizacion?.iaGestionEnabled),
    };
    const contratado = subscription
      ? {
          plan: {
            name: subscription.plan.name,
            catalogIncluded: subscription.plan.catalogIncluded,
            iaIncluded: subscription.plan.iaIncluded,
          },
          quota: subscription.exempt
            ? null
            : contractedQuota(subscription.plan, subscription),
          used: { users: usuarios, branches: sucursales },
          modulos,
        }
      : {
          plan: null,
          quota: null,
          used: { users: usuarios, branches: sucursales },
          modulos,
        };
    if (!subscription || subscription.exempt)
      return {
        ...contratado,
        stage: "EXEMPT" as const,
        access: "FULL" as const,
        daysOverdue: 0,
        coveredUntil: null,
        daysLeft: null,
        nextCut: null,
        isOwner,
        balanceMinor: null,
      };
    const now = new Date();
    const result = resolveSubscriptionAccess(subscription, now);
    const until = coveredUntil(subscription);
    const today = commercialToday(now);
    return {
      ...contratado,
      ...result,
      coveredUntil: until,
      daysLeft:
        until && until >= today
          ? Math.round((Date.parse(until) - Date.parse(today)) / DAY_MS)
          : null,
      nextCut: nextCut(result, now),
      isOwner,
      balanceMinor: isOwner
        ? (await this.billing.ledger(organizationId)).balanceMinor
        : null,
    };
  }
}

@Controller("organizations/:organizationId/subscription")
@UseGuards(JwtAccessGuard)
export class SubscriptionStatusController {
  constructor(private readonly subscriptions: SubscriptionStatusService) {}

  @Get("status")
  @AlwaysAvailable()
  status(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
  ) {
    return this.subscriptions.status(request.auth!.sub, organizationId);
  }
}
