import { olvidarTopes } from "../ia/ia-cadena";
import type { PurchasesService } from "./purchases.service";
import { FotoFacturaService } from "./foto-factura.service";

const VARIABLES = ["VISION_IA_URL", "VISION_IA_MODELO", "VISION_IA_CLAVE"];
const antes = Object.fromEntries(VARIABLES.map((v) => [v, process.env[v]]));

const completado = (contenido: unknown) =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify(contenido) } }],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );

function servicio(responder: () => Response) {
  const purchases = {
    puedeComprar: jest.fn().mockResolvedValue(undefined),
  } as unknown as PurchasesService;
  const fotos = new FotoFacturaService(purchases);
  fotos.plazoMs = 6_000;
  fotos.esperaEntreVueltasMs = 10;
  const pedidos: RequestInit[] = [];
  fotos.llamar = (_url, init) => {
    pedidos.push(init!);
    return Promise.resolve(responder());
  };
  return { fotos, pedidos };
}

const leer = (fotos: FotoFacturaService) =>
  fotos.leer("u", "o", "b", "image/png", Buffer.from("foto"));

describe("leer la foto de una factura con IA (SISTEMA-137)", () => {
  beforeEach(() => {
    olvidarTopes();
    process.env.VISION_IA_URL = "https://ia.prueba/v1";
    process.env.VISION_IA_MODELO = "modelo-que-ve";
    process.env.VISION_IA_CLAVE = "clave";
  });
  afterAll(() => {
    for (const v of VARIABLES)
      if (antes[v] === undefined) delete process.env[v];
      else process.env[v] = antes[v];
  });

  it("manda la foto como imagen y devuelve los renglones", async () => {
    const { fotos, pedidos } = servicio(() =>
      completado({
        renglones: [
          {
            codigo: "7790001000011",
            descripcion: "UVASAL",
            cantidad: 2,
            precioUnitario: "1.200,50",
          },
        ],
      }),
    );
    await expect(leer(fotos)).resolves.toEqual({
      renglones: [
        { code: "7790001000011", name: "UVASAL", quantity: 2, cost: 1200.5 },
      ],
    });
    expect(String(pedidos[0]!.body)).toContain(
      `"url":"data:image/png;base64,${Buffer.from("foto").toString("base64")}"`,
    );
  });

  it("si el servicio no contesta, no le echa la culpa a la foto", async () => {
    const { fotos } = servicio(() => new Response("ocupado", { status: 503 }));
    await expect(leer(fotos)).rejects.toThrow("no responde ahora");
  });

  it("si contestó algo que no son renglones, pide otra foto", async () => {
    const { fotos } = servicio(() => completado({ texto: "no se ve" }));
    await expect(leer(fotos)).rejects.toThrow("más nítida");
  });

  describe("con respaldos (SISTEMA-157)", () => {
    const RESPALDO = ["VISION_IA_2_URL", "VISION_IA_2_MODELO"];
    beforeEach(() => {
      process.env.VISION_IA_2_URL = "https://respaldo.prueba/v1";
      process.env.VISION_IA_2_MODELO = "respaldo-que-ve";
    });
    afterEach(() => {
      for (const v of RESPALDO) delete process.env[v];
    });

    const renglon = {
      renglones: [
        { codigo: "1", descripcion: "UVASAL", cantidad: 1, precioUnitario: 10 },
      ],
    };

    function conModelos(
      responder: (modelo: string) => Promise<Response>,
      relevoMs = 50,
    ) {
      const purchases = {
        puedeComprar: jest.fn().mockResolvedValue(undefined),
      } as unknown as PurchasesService;
      const fotos = new FotoFacturaService(purchases);
      fotos.relevoMs = relevoMs;
      fotos.plazoMs = 6_000;
      fotos.esperaEntreVueltasMs = 10;
      const pedidos: string[] = [];
      fotos.llamar = (_url, init) => {
        const modelo = (JSON.parse(String(init!.body)) as { model: string })
          .model;
        pedidos.push(modelo);
        return responder(modelo);
      };
      return { fotos, pedidos };
    }

    it("si el principal está saturado (503), lee con el respaldo", async () => {
      const { fotos } = conModelos((modelo) =>
        Promise.resolve(
          modelo === "modelo-que-ve"
            ? new Response("high demand", { status: 503 })
            : completado(renglon),
        ),
      );
      await expect(leer(fotos)).resolves.toMatchObject({
        renglones: [{ name: "UVASAL" }],
      });
    });

    it("si el principal tarda, no lo espera: vale la primera lectura", async () => {
      const { fotos, pedidos } = conModelos((modelo) =>
        modelo === "modelo-que-ve"
          ? new Promise<Response>(() => undefined)
          : Promise.resolve(completado(renglon)),
      );
      const inicio = Date.now();
      await expect(leer(fotos)).resolves.toMatchObject({
        renglones: [{ name: "UVASAL" }],
      });
      expect(Date.now() - inicio).toBeLessThan(2_000);
      expect(pedidos).toEqual(["modelo-que-ve", "respaldo-que-ve"]);
    });

    it("si todos están saturados, vuelve a probar cuando se liberan", async () => {
      let saturados = 2;
      const { fotos } = conModelos(() =>
        Promise.resolve(
          saturados-- > 0
            ? new Response("high demand", { status: 503 })
            : completado(renglon),
        ),
      );
      fotos.esperaEntreVueltasMs = 0;
      fotos.plazoMs = 20_000;
      // Los saturados se apartan 10 s: con relojes falsos no se espera de verdad.
      const ahora = Date.now();
      const reloj = jest.spyOn(Date, "now");
      let corrido = 0;
      reloj.mockImplementation(() => ahora + corrido);
      const lectura = leer(fotos);
      for (let i = 0; i < 50 && saturados > 0; i++) {
        await new Promise((listo) => setTimeout(listo, 5));
      }
      corrido = 11_000;
      await expect(lectura).resolves.toMatchObject({
        renglones: [{ name: "UVASAL" }],
      });
      reloj.mockRestore();
    });

    it("con dos modelos que no ven renglones, pide otra foto sin insistir", async () => {
      const { fotos, pedidos } = conModelos(() =>
        Promise.resolve(completado({ texto: "no se ve" })),
      );
      await expect(leer(fotos)).rejects.toThrow("más nítida");
      expect(pedidos).toHaveLength(2);
    });

    it("un modelo saturado se saltea en la próxima foto", async () => {
      const { fotos, pedidos } = conModelos((modelo) =>
        Promise.resolve(
          modelo === "modelo-que-ve"
            ? new Response("high demand", { status: 503 })
            : completado(renglon),
        ),
      );
      await leer(fotos);
      await leer(fotos);
      expect(pedidos.filter((m) => m === "modelo-que-ve")).toHaveLength(1);
    });
  });

  it("sin el servicio configurado avisa y no llama a nadie", async () => {
    delete process.env.VISION_IA_URL;
    const { fotos, pedidos } = servicio(() => completado({}));
    await expect(leer(fotos)).rejects.toThrow("no está configurada");
    expect(pedidos).toHaveLength(0);
  });

  it("rechaza lo que no es una foto", async () => {
    const { fotos } = servicio(() => completado({}));
    await expect(
      fotos.leer("u", "o", "b", "application/pdf", Buffer.from("x")),
    ).rejects.toThrow("JPG, PNG o WebP");
  });
});
