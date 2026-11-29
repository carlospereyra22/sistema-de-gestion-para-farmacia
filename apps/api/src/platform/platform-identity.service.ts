import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";

import { CredentialVault } from "../fiscal/credential-vault";
import { PrismaService } from "../prisma/prisma.service";
import { recordPlatformAudit } from "./platform-audit";
import {
  PlatformTokenService,
  type DatosDelPedido,
} from "./platform-token.service";
import { generateTotpSecret, matchTotpStep, totpStep, totpUri } from "./totp";

const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;

const vaultContext = (userId: string) => `platform-totp:${userId}`;

/** Sin bóveda el código no se puede guardar ni leer: se avisa qué falta. */
export const SIN_BOVEDA =
  "Este servidor no tiene la clave para guardar códigos cifrados (FISCAL_VAULT_KEY). En la PC, iniciá Docker con scripts/docker-local.ps1 iniciar, que la crea; en un servidor, cargala en su entorno.";

@Injectable()
export class PlatformIdentityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vault: CredentialVault,
    private readonly tokens: PlatformTokenService,
  ) {}

  /** ¿Esta pestaña ya tiene un token de plataforma vigente? */
  async session(
    userId: string,
    sessionId: string,
    encabezado: string | string[] | undefined,
    datos: DatosDelPedido,
  ) {
    const [admin, tokenId] = await Promise.all([
      this.prisma.platformAdmin.findUniqueOrThrow({
        where: { userId },
        select: { totpConfirmedAt: true },
      }),
      this.tokens.validar(encabezado, { userId, sessionId }, datos),
    ]);
    return { enrolled: !!admin.totpConfirmedAt, verified: !!tokenId };
  }

  /** El secreto se muestra una sola vez y queda cifrado hasta confirmarlo con un código. */
  async enroll(userId: string, email: string) {
    const admin = await this.prisma.platformAdmin.findUniqueOrThrow({
      where: { userId },
      select: { totpConfirmedAt: true },
    });
    if (admin.totpConfirmedAt)
      throw new ConflictException(
        "Esta cuenta ya tiene su código configurado. Para reemplazarlo hay que resetearlo desde el servidor.",
      );
    if (this.vault.provider() === "UNAVAILABLE")
      throw new ServiceUnavailableException(SIN_BOVEDA);
    const secret = generateTotpSecret();
    await this.prisma.platformAdmin.update({
      where: { userId },
      data: {
        totpSecret: await this.vault.seal(secret, vaultContext(userId)),
        totpLastStep: null,
        failedAttempts: 0,
        lockedUntil: null,
      },
    });
    return { secret, uri: totpUri(email, secret) };
  }

  async confirm(
    userId: string,
    sessionId: string,
    code: string,
    datos: DatosDelPedido,
  ) {
    return this.verifyCode(userId, sessionId, code, true, datos);
  }

  async verify(
    userId: string,
    sessionId: string,
    code: string,
    datos: DatosDelPedido,
  ) {
    return this.verifyCode(userId, sessionId, code, false, datos);
  }

  async audit() {
    const rows = await this.prisma.platformAuditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const actors = await this.prisma.user.findMany({
      where: { id: { in: rows.flatMap(({ actorId }) => actorId ?? []) } },
      select: { id: true, email: true },
    });
    const emails = new Map(actors.map(({ id, email }) => [id, email]));
    // El nombre de la farmacia, para leer la auditoría sin abrir cada una.
    const organizations = await this.prisma.organization.findMany({
      where: {
        id: { in: rows.flatMap(({ organizationId }) => organizationId ?? []) },
      },
      select: { id: true, name: true },
    });
    const names = new Map(organizations.map(({ id, name }) => [id, name]));
    return rows.map((row) => ({
      ...row,
      actorEmail: row.actorId ? (emails.get(row.actorId) ?? null) : null,
      organizationName: row.organizationId
        ? (names.get(row.organizationId) ?? null)
        : null,
    }));
  }

  private async verifyCode(
    userId: string,
    sessionId: string,
    code: string,
    confirming: boolean,
    datos: DatosDelPedido,
  ) {
    const now = new Date();
    const admin = await this.prisma.platformAdmin.findUniqueOrThrow({
      where: { userId },
      select: {
        id: true,
        totpSecret: true,
        totpConfirmedAt: true,
        lockedUntil: true,
      },
    });
    if (!admin.totpSecret || !!admin.totpConfirmedAt === confirming)
      throw new ConflictException(
        confirming
          ? "No hay un código pendiente de confirmar."
          : "Todavía no configuraste el código de esta cuenta.",
      );
    if (admin.lockedUntil && admin.lockedUntil > now)
      throw new HttpException(
        "Demasiados intentos. Esperá unos minutos y volvé a probar.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    if (this.vault.provider() === "UNAVAILABLE")
      throw new ServiceUnavailableException(SIN_BOVEDA);
    const secret = await this.vault.open(
      admin.totpSecret,
      vaultContext(userId),
    );
    const step = matchTotpStep(secret, code, now);
    // Reclamar el paso de forma atómica impide reutilizar un código, aun en paralelo.
    const claimed =
      step !== undefined &&
      (
        await this.prisma.platformAdmin.updateMany({
          where: {
            id: admin.id,
            OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }],
          },
          data: { totpLastStep: step, failedAttempts: 0, lockedUntil: null },
        })
      ).count === 1;
    if (!claimed) {
      await this.registerFailure(admin.id, userId, now);
      throw new BadRequestException("El código no es correcto.");
    }
    // El acceso queda en un token para esta pestaña, no en la sesión del
    // navegador (SISTEMA-94): otra pestaña con la misma cookie no lo tiene.
    const token = await this.prisma.$transaction(async (tx) => {
      if (confirming)
        await tx.platformAdmin.update({
          where: { id: admin.id },
          data: { totpConfirmedAt: now },
        });
      await recordPlatformAudit(tx, {
        actorId: userId,
        action: confirming
          ? "PLATFORM_TOTP_ENROLLED"
          : "PLATFORM_TOTP_VERIFIED",
        entityType: "PlatformAdmin",
        entityId: admin.id,
        after: { step: totpStep(now) },
      });
      return this.tokens.emitir(tx, userId, sessionId, datos);
    });
    return { verified: true, token };
  }

  private async registerFailure(adminId: string, userId: string, now: Date) {
    await this.prisma.$transaction(async (tx) => {
      const { failedAttempts } = await tx.platformAdmin.update({
        where: { id: adminId },
        data: { failedAttempts: { increment: 1 } },
        select: { failedAttempts: true },
      });
      const locked = failedAttempts >= MAX_ATTEMPTS;
      if (locked)
        await tx.platformAdmin.update({
          where: { id: adminId },
          data: {
            failedAttempts: 0,
            lockedUntil: new Date(now.getTime() + LOCK_MS),
          },
        });
      await recordPlatformAudit(tx, {
        actorId: userId,
        action: locked ? "PLATFORM_TOTP_LOCKED" : "PLATFORM_TOTP_FAILED",
        entityType: "PlatformAdmin",
        entityId: adminId,
      });
    });
  }
}
