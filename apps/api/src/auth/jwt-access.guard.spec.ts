import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import type { JwtService } from "@nestjs/jwt";
import type { PrismaService } from "../prisma/prisma.service";
import { JwtAccessGuard } from "./jwt-access.guard";

const contexto = (authorization?: string) => {
  const request = { headers: { authorization } };
  return {
    request,
    context: {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => undefined,
      getClass: () => undefined,
    } as unknown as ExecutionContext,
  };
};

const armar = ({
  verificar = () => Promise.resolve({ sub: "u", sessionId: "s", email: "a@b" }),
  buscar = () =>
    Promise.resolve({ user: { mustChangePassword: false } } as unknown),
}: {
  verificar?: () => Promise<unknown>;
  buscar?: () => Promise<unknown>;
} = {}) =>
  new JwtAccessGuard(
    { verifyAsync: verificar } as unknown as JwtService,
    { authSession: { findFirst: buscar } } as unknown as PrismaService,
    { getAllAndOverride: () => undefined } as unknown as Reflector,
  );

describe("JwtAccessGuard", () => {
  it("deja pasar una sesión abierta", async () => {
    const { context, request } = contexto("Bearer t");
    await expect(armar().canActivate(context)).resolves.toBe(true);
    expect(request).toHaveProperty("auth.sessionId", "s");
  });

  it("sin permiso, vencido o con la sesión cerrada pide ingresar", async () => {
    for (const [guard, encabezado] of [
      [armar(), undefined],
      [armar({ verificar: () => Promise.reject(new Error("jwt expired")) }), 1],
      [armar({ buscar: () => Promise.resolve(null) }), 1],
    ] as const)
      await expect(
        guard.canActivate(contexto(encabezado && "Bearer t").context),
      ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("si falla la base no dice que la sesión venció (SISTEMA-194)", async () => {
    const falla = new Error("Can't reach database server");
    await expect(
      armar({ buscar: () => Promise.reject(falla) }).canActivate(
        contexto("Bearer t").context,
      ),
    ).rejects.toBe(falla);
  });

  it("con la contraseña por cambiar no deja usar el sistema", async () => {
    await expect(
      armar({
        buscar: () => Promise.resolve({ user: { mustChangePassword: true } }),
      }).canActivate(contexto("Bearer t").context),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
