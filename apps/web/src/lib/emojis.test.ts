import { describe, expect, it } from "vitest";

import { esSticker, insertarEmoji } from "./emojis";

describe("emojis del chat (DRO-39)", () => {
  it("de 1 a 3 emojis solos se ven como sticker", () => {
    expect(esSticker("👍")).toBe(true);
    expect(esSticker(" 🎉🎉 ")).toBe(true);
    expect(esSticker("❤️")).toBe(true);
    expect(esSticker("👍🏽")).toBe(true);
    expect(esSticker("👍👍👍👍")).toBe(false);
    expect(esSticker("Gracias 👍")).toBe(false);
    expect(esSticker("")).toBe(false);
    expect(esSticker("123")).toBe(false);
  });

  it("pone el emoji donde está el cursor", () => {
    expect(insertarEmoji("Hola mundo", "👋", 4)).toEqual({
      texto: "Hola👋 mundo",
      cursor: 6,
    });
    expect(insertarEmoji("Hola", "🙂")).toEqual({ texto: "Hola🙂", cursor: 6 });
    // Con texto marcado, lo reemplaza.
    expect(insertarEmoji("Hola che", "😀", 5, 8).texto).toBe("Hola 😀");
  });
});
