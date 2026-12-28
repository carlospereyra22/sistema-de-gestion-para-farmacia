import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  type ArgumentsHost,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { ApiExceptionFilter } from "./api-exception.filter";

describe("branch product conflict responses", () => {
  it.each([
    new Prisma.PrismaClientUnknownRequestError("BRANCH_PRODUCT_REMOVED", {
      clientVersion: "test",
    }),
    new Prisma.PrismaClientKnownRequestError("Constraint failed", {
      code: "P2004",
      clientVersion: "test",
      meta: { database_error: "BRANCH_PRODUCT_UNAVAILABLE" },
    }),
  ])(
    "returns a Spanish conflict without exposing database details",
    (exception) => {
      const json = jest.fn();
      const status = jest.fn().mockReturnValue({ json });
      const host = {
        switchToHttp: () => ({
          getRequest: () => ({}),
          getResponse: () => ({ status }),
        }),
      } as unknown as ArgumentsHost;
      new ApiExceptionFilter().catch(exception, host);
      expect(status).toHaveBeenCalledWith(409);
      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining(
            "archivado o eliminado de esta sucursal",
          ),
        }),
      );
      expect(JSON.stringify(json.mock.calls)).not.toContain("BRANCH_PRODUCT");
    },
  );
});

describe("ofertas que cambiaron (SISTEMA-103)", () => {
  it("publica el código y el cálculo nuevo para que la web actualice el carrito", () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({}),
        getResponse: () => ({ status }),
      }),
    } as unknown as ArgumentsHost;
    new ApiExceptionFilter().catch(
      new ConflictException({
        error: "OFERTAS_CAMBIARON",
        message: "Las ofertas de la venta cambiaron.",
        details: { ofertas: [{ productId: "p1", offerDiscountMinor: "100" }] },
      }),
      host,
    );
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "OFERTAS_CAMBIARON",
        details: { ofertas: [{ productId: "p1", offerDiscountMinor: "100" }] },
      }),
    );
  });
});

describe("lo que la base rechaza por el pedido (SISTEMA-216)", () => {
  const responder = (
    code: string,
    meta?: object,
    originalUrl = "/api/v1/x",
  ) => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const filtro = new ApiExceptionFilter();
    const { logger } = filtro as unknown as {
      logger: { warn: () => void; error: () => void };
    };
    const aviso = jest.spyOn(logger, "warn").mockImplementation();
    jest.spyOn(logger, "error").mockImplementation();
    filtro.catch(
      new Prisma.PrismaClientKnownRequestError("No record was found", {
        code,
        clientVersion: "test",
        meta: meta as Record<string, unknown>,
      }),
      {
        switchToHttp: () => ({
          getRequest: () => ({ method: "GET", originalUrl }),
          getResponse: () => ({ status }),
        }),
      } as unknown as ArgumentsHost,
    );
    return { estado: status.mock.calls[0][0], json, aviso };
  };

  it("lo que ya no existe es 404 y lo mal escrito 400, con registro", () => {
    const inexistente = responder("P2025");
    expect(inexistente.estado).toBe(404);
    expect(inexistente.aviso).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(inexistente.json.mock.calls)).not.toContain("record");
    expect(responder("P2023").estado).toBe(400);
    expect(responder("P2010", { code: "22P02" }).estado).toBe(400);
  });

  it("una consulta rota y lo hecho sin internet siguen siendo 500", () => {
    expect(responder("P2010", { code: "42703" }).estado).toBe(500);
    expect(
      responder("P2025", undefined, "/api/v1/o/b/sales/offline/firmada").estado,
    ).toBe(500);
  });
});

describe("textos de base en castellano (SISTEMA-216)", () => {
  function responder(exception: unknown) {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    new ApiExceptionFilter().catch(exception, {
      switchToHttp: () => ({
        getRequest: () => ({ method: "POST", originalUrl: "/api/v1/x" }),
        getResponse: () => ({ status }),
      }),
    } as unknown as ArgumentsHost);
    return {
      status: status.mock.calls[0]![0] as number,
      message: (json.mock.calls[0]![0] as { message: string }).message,
    };
  }

  it("un pedido muy pesado es 413 y uno cortado 400, no un error interno", () => {
    expect(
      responder(
        Object.assign(new Error("request entity too large"), {
          type: "entity.too.large",
          status: 413,
        }),
      ),
    ).toEqual({
      status: 413,
      message: "Es demasiado para mandarlo de una vez. Hacelo en partes.",
    });
    expect(
      responder(
        Object.assign(new Error("request aborted"), {
          type: "request.aborted",
          status: 400,
        }),
      ),
    ).toEqual({
      status: 400,
      message: "El pedido llegó incompleto. Probá de nuevo.",
    });
  });

  it.each([
    [new NotFoundException("Cannot GET /api/v1/x"), "no está disponible"],
    [new NotFoundException(), "No encontramos"],
    [new ForbiddenException(), "No tenés permiso"],
    [new UnauthorizedException(), "Tu sesión venció"],
    [
      new BadRequestException("Validation failed (uuid is expected)"),
      "dato mal escrito",
    ],
    [
      new BadRequestException("Unexpected token } in JSON at position 4"),
      "llegó incompleto",
    ],
    [new ConflictException("La caja está cerrada."), "La caja está cerrada."],
  ])("%s", (exception, esperado) => {
    expect(responder(exception).message).toContain(esperado);
  });
});

describe("errores inesperados (SISTEMA-124)", () => {
  it("un 500 queda en el log con la ruta y no muestra el detalle al usuario", () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({
          method: "POST",
          originalUrl: "/api/v1/platform/totp/enroll",
          requestId: "r1",
        }),
        getResponse: () => ({ status }),
      }),
    } as unknown as ArgumentsHost;
    const filtro = new ApiExceptionFilter();
    const registrar = jest
      .spyOn(
        (filtro as unknown as { logger: { error: () => void } }).logger,
        "error",
      )
      .mockImplementation(() => undefined);
    filtro.catch(new Error("Vault unavailable"), host);
    expect(status).toHaveBeenCalledWith(500);
    expect(registrar).toHaveBeenCalledWith(
      "POST /api/v1/platform/totp/enroll → 500 (requestId r1)",
      expect.stringContaining("Vault unavailable"),
    );
    expect(JSON.stringify(json.mock.calls)).not.toContain("Vault");
  });

  it("un error esperado (4xx) no ensucia el log", () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({}),
        getResponse: () => ({ status }),
      }),
    } as unknown as ArgumentsHost;
    const filtro = new ApiExceptionFilter();
    const registrar = jest
      .spyOn(
        (filtro as unknown as { logger: { error: () => void } }).logger,
        "error",
      )
      .mockImplementation(() => undefined);
    filtro.catch(new ConflictException("Ya existe."), host);
    expect(registrar).not.toHaveBeenCalled();
  });
});
