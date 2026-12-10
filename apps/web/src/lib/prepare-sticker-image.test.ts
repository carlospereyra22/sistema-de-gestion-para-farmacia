import { describe, expect, it } from "vitest";

import { nombreDeSticker, stickerEntra } from "./prepare-sticker-image";

describe("stickers propios del chat (DRO-39)", () => {
  it("el nombre sale del archivo", () => {
    expect(nombreDeSticker("muchas_gracias-2.png")).toBe("muchas gracias 2");
    expect(nombreDeSticker(".png")).toBe("Sticker");
    expect(nombreDeSticker(`${"a".repeat(60)}.webp`)).toHaveLength(40);
  });

  it("sólo entra PNG o WebP de hasta 150 KB", () => {
    const de = (tipo: string, caracteres: number) =>
      `data:image/${tipo};base64,${"A".repeat(caracteres)}`;
    expect(stickerEntra(de("webp", 1000))).toBe(true);
    expect(stickerEntra(de("png", 200_000))).toBe(true);
    expect(stickerEntra(de("png", 200_004))).toBe(false);
    expect(stickerEntra(de("jpeg", 1000))).toBe(false);
  });
});
