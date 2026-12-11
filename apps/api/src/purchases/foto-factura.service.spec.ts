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
