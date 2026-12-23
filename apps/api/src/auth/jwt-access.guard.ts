import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";

import { PrismaService } from "../prisma/prisma.service";
import { ALLOW_PENDING_PASSWORD_CHANGE } from "./allow-pending-password-change.decorator";
import type { AccessTokenPayload, AuthenticatedRequest } from "./auth.types";

const VENCIDA = "Tu sesión venció. Volvé a iniciar sesión.";

@Injectable()
export class JwtAccessGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
    if (!token)
      throw new UnauthorizedException("Iniciá sesión para continuar.");

    const payload = await this.jwt
      .verifyAsync<AccessTokenPayload>(token)
      .catch(() => {
        throw new UnauthorizedException(VENCIDA);
      });
    // Si falla la base, el error sigue su camino: no es una sesión vencida, y
    // decirlo así mandaba a la persona al ingreso (SISTEMA-194).
    const session = await this.prisma.authSession.findFirst({
      where: {
        id: payload.sessionId,
        userId: payload.sub,
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: { user: { select: { mustChangePassword: true } } },
    });
    if (!session) throw new UnauthorizedException(VENCIDA);
    request.auth = payload;
    // El soporte entra como el usuario sin tener que cambiarle la clave.
    const mustChangePassword =
      !payload.soporte && session.user.mustChangePassword;
    const allowed = this.reflector.getAllAndOverride<boolean | undefined>(
      ALLOW_PENDING_PASSWORD_CHANGE,
      [context.getHandler(), context.getClass()],
    );
    if (mustChangePassword && !allowed)
      throw new ForbiddenException({
        message: "Cambiá tu contraseña para seguir usando el sistema.",
        error: "PASSWORD_CHANGE_REQUIRED",
      });
    return true;
  }
}
