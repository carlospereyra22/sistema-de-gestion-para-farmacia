import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { of } from "rxjs";

import type { PrismaService } from "../prisma/prisma.service";
import {
  apagadosDelRubro,
  instruccionesDelRubro,
  ModuloInterceptor,
  ordenarModulos,
  RequiereModulo,
} from "./modulos";

describe("módulos por rubro (SISTEMA-178)", () => {
  it("una farmacia arranca con todo y una pañalera sin medicamentos", () => {
    expect(apagadosDelRubro("FARMACIA")).toEqual([]);
    expect(apagadosDelRubro("PANALERA")).toContain("MEDICAMENTOS");
    // Algunos de sus productos tienen PVP: la base queda prendida (SISTEMA-184).
    expect(apagadosDelRubro("PANALERA")).not.toContain("BASE_PVP");
    expect(apagadosDelRubro("COMERCIO")).toContain("BASE_PVP");
    // El seguimiento de clientes va en todos los rubros (SISTEMA-189).
    for (const rubro of ["FARMACIA", "PANALERA", "COMERCIO"] as const)
      expect(apagadosDelRubro(rubro)).not.toContain("SEGUIMIENTOS");
  });

  it("guarda sin repetidos ni desconocidos", () => {
    expect(
      ordenarModulos(["COMPRAS", "OTRO", "MEDICAMENTOS", "COMPRAS"]),
    ).toEqual(["MEDICAMENTOS", "COMPRAS"]);
  });
});

describe("la IA según el rubro", () => {
  const texto =
    "Sos el asistente de X, una farmacia argentina (vende medicamentos y productos de farmacia al público). Hablás en nombre de la farmacia.";

  it("una farmacia recibe las instrucciones de siempre", () => {
    expect(instruccionesDelRubro(texto)).toBe(texto);
    expect(instruccionesDelRubro(texto, "FARMACIA")).toBe(texto);
  });

  it("una pañalera no se presenta como farmacia", () => {
    const otro = instruccionesDelRubro(texto, "PANALERA");
    expect(otro).toContain("una pañalera argentina");
    expect(otro).toContain("en nombre del local");
    expect(otro).not.toContain("farmacia");
  });
});

describe("ModuloInterceptor", () => {
  const ruta = () => undefined;
  RequiereModulo("OFERTAS")(ruta);
  const contexto = (handler: () => void) =>
    ({
      getType: () => "http",
      getHandler: () => handler,
      getClass: () => class {},
      switchToHttp: () => ({
        getRequest: () => ({
          params: { organizationId: "o" },
          auth: { sub: "u" },
        }),
      }),
    }) as unknown as ExecutionContext;
  const interceptor = (count: jest.Mock) =>
    new ModuloInterceptor(
      { organization: { count } } as unknown as PrismaService,
      new Reflector(),
    );
  const sigue = { handle: () => of("ok") };

  it("corta la ruta de un módulo apagado con su código", async () => {
    await expect(
      interceptor(jest.fn().mockResolvedValue(1)).intercept(
        contexto(ruta),
        sigue,
      ),
    ).rejects.toMatchObject({
      status: 403,
      response: { error: "MODULO_APAGADO" },
    });
  });

  it("deja pasar lo prendido y no consulta en las demás rutas", async () => {
    const prendido = jest.fn().mockResolvedValue(0);
    await interceptor(prendido).intercept(contexto(ruta), sigue);
    expect(prendido).toHaveBeenCalledTimes(1);
    const sinMarca = jest.fn();
    await interceptor(sinMarca).intercept(
      contexto(() => undefined),
      sigue,
    );
    expect(sinMarca).not.toHaveBeenCalled();
  });

  it("si falla la base no frena a la empresa", async () => {
    const caida = interceptor(jest.fn().mockRejectedValue(new Error("base")));
    Object.assign(caida, { logger: { error: jest.fn() } });
    await expect(caida.intercept(contexto(ruta), sigue)).resolves.toBeDefined();
  });
});
