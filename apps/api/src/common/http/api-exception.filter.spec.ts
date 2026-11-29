import { ConflictException, type ArgumentsHost } from "@nestjs/common";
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
