import { afterEach, describe, expect, it, vi } from "vitest";

const pedidos: { url: string; init?: RequestInit }[] = [];
let respuesta: Response;
vi.mock("./api-fetch", () => ({
  apiFetch: (url: string, init?: RequestInit) => {
    pedidos.push({ url, init });
    return Promise.resolve(respuesta);
  },
}));

const {
  claveDelRenglon,
  esFotoDeFactura,
  hayRenglonesNuevos,
  reconocimientoDeCompras,
  repartirEnLaBase,
  textoReconocido,
} = await import("./reconocer-factura");
const { importNotice } = await import("./purchase-excel");

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const org = "11111111-1111-1111-1111-111111111111";
const suc = "22222222-2222-2222-2222-222222222222";

afterEach(() => {
  pedidos.length = 0;
});

describe("reconocer con IA (SISTEMA-137)", () => {
  it("manda los renglones que faltan a reconocer/ia con el proveedor", async () => {
    respuesta = json([
      { rowNumber: 4, estado: "sugerido", productId: "p1", como: "ia" },
    ]);
    const proveedor = "33333333-3333-3333-3333-333333333333";
    const r = reconocimientoDeCompras("t", org, suc, proveedor);
    const rows = [{ rowNumber: 4, code: "", name: "AMOXICILER 500 X 21" }];
    await expect(r.reconocerConIa!(rows)).resolves.toEqual([
      { rowNumber: 4, estado: "sugerido", productId: "p1", como: "ia" },
    ]);
    expect(pedidos[0]!.url).toMatch(/\/purchases\/reconocer\/ia$/);
    expect(JSON.parse(String(pedidos[0]!.init!.body))).toEqual({
      supplierId: proveedor,
      rows,
    });
  });

  it("sin renglones no pregunta", async () => {
    const r = reconocimientoDeCompras("t", org, suc, "");
    await expect(r.reconocerConIa!([])).resolves.toEqual([]);
    expect(pedidos).toHaveLength(0);
  });
});

describe("foto de una factura (SISTEMA-137)", () => {
  it("reconoce las fotos por tipo o por extensión", () => {
    expect(esFotoDeFactura(new File(["x"], "f.jpg"))).toBe(true);
    expect(esFotoDeFactura(new File(["x"], "f", { type: "image/png" }))).toBe(
      true,
    );
    expect(esFotoDeFactura(new File(["x"], "f.WEBP"))).toBe(true);
    expect(esFotoDeFactura(new File(["x"], "f.pdf"))).toBe(false);
    expect(esFotoDeFactura(new File(["x"], "f.gif"))).toBe(false);
  });

  it("manda los bytes con su tipo y devuelve los renglones", async () => {
    respuesta = json({
      renglones: [
        { code: "7790001000011", name: "UVASAL", quantity: 2, cost: 1200 },
      ],
    });
    const leer = reconocimientoDeCompras("t", org, suc, "").leerFoto!;
    const lineas = await leer(
      new File(["foto"], "factura.png", { type: "image/png" }),
    );
    expect(pedidos[0]!.url).toContain(
      `/organizations/${org}/branches/${suc}/purchases/leer-foto?tipo=image%2Fpng`,
    );
    expect(pedidos[0]!.init?.method).toBe("POST");
    expect(lineas).toEqual([
      {
        code: "7790001000011",
        name: "UVASAL",
        quantity: 2,
        cost: 1200,
        text: "",
      },
    ]);
  });

  it("muestra el mensaje del servidor si no la pudo leer", async () => {
    respuesta = json(
      { message: "La lectura de fotos de facturas no está configurada." },
      503,
    );
    const leer = reconocimientoDeCompras("t", org, suc, "").leerFoto!;
    await expect(
      leer(new File(["foto"], "factura.jpg", { type: "image/jpeg" })),
    ).rejects.toThrow("no está configurada");
  });

  it("el aviso dice que salió de la foto", () => {
    expect(importNotice(3, "foto")).toContain("desde la foto de la factura");
  });
});

describe("lo de la base que ya está en el catálogo (SISTEMA-158)", () => {
  it("se propone vincular, no crear", () => {
    const referencia = {
      source: "official" as const,
      name: "FABAMOX",
      presentation: "500 mg comp.x 80",
      laboratory: "Savant",
      activeIngredient: "amoxicilina",
      barcode: "7795300000010",
      troquel: "",
      priceMinor: 10141900,
      pamiPriceMinor: null,
      updatedAt: null,
      saleType: "Venta Bajo Receta",
    };
    const { yaCargados, paraCrear } = repartirEnLaBase([
      { rowNumber: 1, como: "reglas", referencia, productoId: "p1" },
      { rowNumber: 2, como: "ia", referencia },
    ]);
    expect(yaCargados).toEqual([
      { rowNumber: 1, estado: "sugerido", productId: "p1", como: "padron" },
    ]);
    expect(paraCrear.map((r) => r.rowNumber)).toEqual([2]);
    expect(textoReconocido(yaCargados[0]!)).toBe(
      "Ya lo tenés cargado: revisalo",
    );
  });
});

describe("cuándo se vuelve a preguntar (SISTEMA-194)", () => {
  const renglon = (rowNumber: number, name = `Producto ${rowNumber}`) => ({
    rowNumber,
    code: "",
    name,
  });
  const preguntados = new Set([renglon(2), renglon(3)].map(claveDelRenglon));

  it("no, si algunos ya se reconocieron: lo que está en camino sigue valiendo", () => {
    expect(hayRenglonesNuevos([renglon(3)], preguntados)).toBe(false);
    expect(hayRenglonesNuevos([], preguntados)).toBe(false);
  });

  it("sí, con otro archivo u otra columna de nombre", () => {
    expect(hayRenglonesNuevos([renglon(3, "Otro")], preguntados)).toBe(true);
    expect(hayRenglonesNuevos([renglon(4)], preguntados)).toBe(true);
  });
});
