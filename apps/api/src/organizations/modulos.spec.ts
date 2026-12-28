import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { of } from "rxjs";

import { textos } from "../catalogo-online/catalogo-chat-asistente";
import type { PrismaService } from "../prisma/prisma.service";
import {
  apagadosDelRubro,
  instruccionesDelRubro,
  respuestaDelRubro,
  moduloApagado,
  ModuloInterceptor,
  modulosQueNoTiene,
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
    for (const rubro of [
      "FARMACIA",
      "PANALERA",
      "VETERINARIA",
      "OPTICA",
      "COMERCIO",
    ] as const)
      expect(apagadosDelRubro(rubro)).not.toContain("SEGUIMIENTOS");
  });

  it("guarda sin repetidos ni desconocidos", () => {
    expect(
      ordenarModulos(["COMPRAS", "OTRO", "MEDICAMENTOS", "COMPRAS"]),
    ).toEqual(["MEDICAMENTOS", "COMPRAS"]);
  });
});

describe("lo que cada rubro no lleva (SISTEMA-192)", () => {
  it("una pañalera nunca tiene Medicamentos, aunque esté prendido", () => {
    for (const rubro of ["PANALERA", "COMERCIO"] as const) {
      expect(modulosQueNoTiene({ rubro, modulosApagados: [] })).toEqual([
        "MEDICAMENTOS",
        "MASCOTAS",
        "OPTICA",
      ]);
      expect(
        modulosQueNoTiene({ rubro, modulosApagados: ["MEDICAMENTOS"] }),
      ).toEqual(["MEDICAMENTOS", "MASCOTAS", "OPTICA"]);
    }
  });

  it("Mascotas es sólo de la veterinaria (SISTEMA-202)", () => {
    expect(
      modulosQueNoTiene({ rubro: "VETERINARIA", modulosApagados: [] }),
    ).toEqual(["MEDICAMENTOS", "OPTICA"]);
    // Se le puede apagar, como cualquier otro.
    expect(
      modulosQueNoTiene({
        rubro: "VETERINARIA",
        modulosApagados: ["MASCOTAS"],
      }),
    ).toContain("MASCOTAS");
    // Las empresas de antes no lo tienen guardado como apagado.
    for (const rubro of ["FARMACIA", "PANALERA", "COMERCIO"] as const)
      expect(modulosQueNoTiene({ rubro, modulosApagados: [] })).toContain(
        "MASCOTAS",
      );
  });

  it("Recetas y trabajos es sólo de la óptica (SISTEMA-206)", () => {
    expect(modulosQueNoTiene({ rubro: "OPTICA", modulosApagados: [] })).toEqual(
      ["MEDICAMENTOS", "MASCOTAS"],
    );
    for (const rubro of [
      "FARMACIA",
      "PANALERA",
      "VETERINARIA",
      "COMERCIO",
    ] as const)
      expect(modulosQueNoTiene({ rubro, modulosApagados: [] })).toContain(
        "OPTICA",
      );
  });

  it("la pañalera conserva el buscador de la base con su PVP", () => {
    expect(
      modulosQueNoTiene({ rubro: "PANALERA", modulosApagados: [] }),
    ).not.toContain("BASE_PVP");
  });

  it("en una farmacia sigue mandando sólo lo que le apagaron", () => {
    expect(
      modulosQueNoTiene({ rubro: "FARMACIA", modulosApagados: [] }),
    ).toEqual(["MASCOTAS", "OPTICA"]);
    expect(
      modulosQueNoTiene({ rubro: "FARMACIA", modulosApagados: ["OFERTAS"] }),
    ).toEqual(["MASCOTAS", "OPTICA", "OFERTAS"]);
  });

  it("moduloApagado mira también el rubro", async () => {
    const cliente = (rubro: string) =>
      ({
        organization: {
          findUnique: () => Promise.resolve({ rubro, modulosApagados: [] }),
        },
      }) as unknown as Parameters<typeof moduloApagado>[0];
    await expect(
      moduloApagado(cliente("PANALERA"), "o", "MEDICAMENTOS"),
    ).resolves.toBe(true);
    await expect(
      moduloApagado(cliente("PANALERA"), "o", "BASE_PVP"),
    ).resolves.toBe(false);
    await expect(
      moduloApagado(cliente("FARMACIA"), "o", "MEDICAMENTOS"),
    ).resolves.toBe(false);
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

describe("las respuestas fijas del chat según el rubro (SISTEMA-215)", () => {
  it("sólo una farmacia busca por la droga", () => {
    const { deQueProducto } = textos;
    expect(respuestaDelRubro(deQueProducto)).toBe(deQueProducto);
    expect(respuestaDelRubro(deQueProducto, "PANALERA")).toBe(
      "¿De qué producto? Decime el nombre y te cuento.",
    );
    expect(
      respuestaDelRubro("Probá con otro nombre o con la droga.", "COMERCIO"),
    ).toBe("Probá con otro nombre.");
    expect(
      respuestaDelRubro("(retirando en la farmacia no hay mínimo)", "OPTICA"),
    ).toBe("(retirando en el local no hay mínimo)");
  });
});

describe("la IA de una veterinaria (SISTEMA-202)", () => {
  it("se presenta como veterinaria y no indica dosis", () => {
    const otro = instruccionesDelRubro(
      "Sos el asistente de X, una farmacia argentina (vende medicamentos y productos de farmacia al público).",
      "VETERINARIA",
    );
    expect(otro).toContain("una veterinaria argentina");
    expect(otro).toContain("lo decide el veterinario");
    expect(otro).not.toContain("farmacia");
  });
});

describe("la IA de una óptica (SISTEMA-206)", () => {
  it("se presenta como óptica y no gradúa", () => {
    const otro = instruccionesDelRubro(
      "Sos el asistente de X, una farmacia argentina (vende medicamentos y productos de farmacia al público).",
      "OPTICA",
    );
    expect(otro).toContain("una óptica argentina");
    expect(otro).toContain("lo decide el oftalmólogo");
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

  it("lo de farmacia se corta también por rubro; lo demás, no", async () => {
    const deFarmacia = () => undefined;
    RequiereModulo("MEDICAMENTOS")(deFarmacia);
    const count = jest.fn().mockResolvedValue(0);
    await interceptor(count).intercept(contexto(deFarmacia), sigue);
    await interceptor(count).intercept(contexto(ruta), sigue);
    const filtros = JSON.stringify(count.mock.calls);
    expect(filtros).toContain('"rubro":{"not":"FARMACIA"}');
    expect(filtros.match(/rubro/g)).toHaveLength(1);
  });

  it("con dos módulos alcanza con tener uno (SISTEMA-193)", async () => {
    const conLaBase = () => undefined;
    RequiereModulo("MEDICAMENTOS", "BASE_PVP")(conLaBase);
    const count = jest.fn().mockResolvedValue(0);
    await interceptor(count).intercept(contexto(conLaBase), sigue);
    // Se corta sólo si le faltan los dos.
    expect(count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        AND: [
          {
            OR: [
              { modulosApagados: { has: "MEDICAMENTOS" } },
              { rubro: { not: "FARMACIA" } },
            ],
          },
          { modulosApagados: { has: "BASE_PVP" } },
        ],
      }) as unknown,
    });
  });

  it("si falla la base no frena a la empresa", async () => {
    const caida = interceptor(jest.fn().mockRejectedValue(new Error("base")));
    Object.assign(caida, { logger: { error: jest.fn() } });
    await expect(caida.intercept(contexto(ruta), sigue)).resolves.toBeDefined();
  });
});
