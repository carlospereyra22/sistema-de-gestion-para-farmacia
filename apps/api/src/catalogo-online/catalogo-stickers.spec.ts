import {
  ID_DE_STICKER,
  imagenDeSticker,
  PESO_STICKER,
  STICKERS_BASE,
  svgDelStickerBase,
  tituloDeSticker,
} from "./catalogo-stickers";

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(20),
]);
const WEBP = Buffer.concat([
  Buffer.from("RIFF"),
  Buffer.alloc(4),
  Buffer.from("WEBP"),
  Buffer.alloc(20),
]);
const dataUrl = (tipo: string, bytes: Buffer) =>
  `data:image/${tipo};base64,${bytes.toString("base64")}`;

describe("stickers del chat (DRO-39)", () => {
  it("el set propio tiene 16, con ids únicos que pasan la validación", () => {
    expect(STICKERS_BASE).toHaveLength(16);
    const ids = new Set(STICKERS_BASE.map((s) => s.id));
    expect(ids.size).toBe(16);
    for (const id of ids) expect(ID_DE_STICKER.test(id)).toBe(true);
  });

  it("pinta el sticker con el color principal y sin color usa el de siempre", () => {
    const svg = svgDelStickerBase("base-gracias", "#1d4ed8")!;
    expect(svg).toContain('fill="#1d4ed8"');
    expect(svg).toContain("<svg");
    expect(svg).not.toContain("<script");
    expect(svgDelStickerBase("base-gracias", "rojo")).toContain(
      'fill="#0f766e"',
    );
    expect(svgDelStickerBase("base-no-existe", null)).toBeNull();
  });

  it("acepta PNG y WebP de verdad y rechaza lo demás", () => {
    expect(imagenDeSticker(dataUrl("png", PNG)).mimeType).toBe("image/png");
    expect(imagenDeSticker(dataUrl("webp", WEBP)).mimeType).toBe("image/webp");
    expect(() => imagenDeSticker(dataUrl("png", WEBP))).toThrow(/dañada/);
    expect(() => imagenDeSticker(dataUrl("jpeg", PNG))).toThrow(/PNG o WebP/);
    expect(() => imagenDeSticker("data:image/svg+xml;base64,PHN2Zz4=")).toThrow(
      /PNG o WebP/,
    );
    const pesado = Buffer.concat([PNG, Buffer.alloc(PESO_STICKER)]);
    expect(() => imagenDeSticker(dataUrl("png", pesado))).toThrow(/pesado/);
  });

  it("el nombre se limpia y tiene tope", () => {
    expect(tituloDeSticker("  Muchas   gracias ")).toBe("Muchas gracias");
    expect(() => tituloDeSticker("   ")).toThrow(/nombre/);
    expect(() => tituloDeSticker("x".repeat(41))).toThrow(/40/);
  });

  it("el id de la dirección es del set o un uuid", () => {
    expect(ID_DE_STICKER.test("base-hola")).toBe(true);
    expect(ID_DE_STICKER.test("0b5c3a8e-6a4f-4f1e-9a0e-2a7b9c1d2e3f")).toBe(
      true,
    );
    expect(ID_DE_STICKER.test("../secreto")).toBe(false);
  });
});
