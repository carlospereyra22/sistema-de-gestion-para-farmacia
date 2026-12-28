import { Prisma } from "@prisma/client";

import {
  esChoqueDeTransacciones,
  INTENTOS_POR_CHOQUE,
  repetirSiChoca,
} from "./choque-de-transacciones";

const errorDePrisma = (code: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError("falló", {
    code,
    clientVersion: "prueba",
    ...(meta ? { meta } : {}),
  });
const sinEsperar = () => Promise.resolve();

describe("choque de transacciones (SISTEMA-216)", () => {
  it("reconoce el choque de Prisma y el de una consulta escrita a mano", () => {
    expect(esChoqueDeTransacciones(errorDePrisma("P2034"))).toBe(true);
    expect(
      esChoqueDeTransacciones(errorDePrisma("P2010", { code: "40001" })),
    ).toBe(true);
    expect(
      esChoqueDeTransacciones(errorDePrisma("P2010", { code: "42601" })),
    ).toBe(false);
    expect(esChoqueDeTransacciones(errorDePrisma("P2002"))).toBe(false);
    expect(esChoqueDeTransacciones(new Error("P2034"))).toBe(false);
  });

  it("repite la operación hasta que entra", async () => {
    const operacion = jest
      .fn<Promise<string>, []>()
      .mockRejectedValueOnce(errorDePrisma("P2034"))
      .mockRejectedValueOnce(errorDePrisma("P2034"))
      .mockResolvedValue("venta");
    await expect(repetirSiChoca(operacion, sinEsperar)).resolves.toBe("venta");
    expect(operacion).toHaveBeenCalledTimes(3);
  });

  it("otro error corta en el primer intento", async () => {
    const operacion = jest.fn().mockRejectedValue(new Error("Sin stock"));
    await expect(repetirSiChoca(operacion, sinEsperar)).rejects.toThrow(
      "Sin stock",
    );
    expect(operacion).toHaveBeenCalledTimes(1);
  });

  it("si no entra nunca, avisa después del último intento", async () => {
    const operacion = jest.fn().mockRejectedValue(errorDePrisma("P2034"));
    await expect(repetirSiChoca(operacion, sinEsperar)).rejects.toMatchObject({
      code: "P2034",
    });
    expect(operacion).toHaveBeenCalledTimes(INTENTOS_POR_CHOQUE);
  });
});
