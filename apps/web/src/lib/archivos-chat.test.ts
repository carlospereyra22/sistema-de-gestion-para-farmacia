import { describe, expect, it } from "vitest";

import {
  esImagenDelChat,
  pesoLegible,
  problemaDelArchivo,
} from "./archivos-chat";

describe("archivos del chat (DRO-39)", () => {
  it("avisa antes de subir lo que la API no acepta", () => {
    expect(problemaDelArchivo("Lista.PDF", 2000)).toBeNull();
    expect(problemaDelArchivo("pedido.xlsx", 2000)).toBeNull();
    expect(problemaDelArchivo("programa.exe", 2000)).toMatch(/no se puede/);
    expect(problemaDelArchivo("vacio.pdf", 0)).toMatch(/vacío/);
    expect(problemaDelArchivo("grande.pdf", 11 * 1024 * 1024)).toMatch(/10 MB/);
  });

  it("muestra el peso y reconoce las fotos", () => {
    expect(pesoLegible(500)).toBe("500 B");
    expect(pesoLegible(820 * 1024)).toBe("820 KB");
    expect(pesoLegible(1.4 * 1024 * 1024)).toBe("1,4 MB");
    expect(esImagenDelChat("image/jpeg")).toBe(true);
    expect(esImagenDelChat("application/pdf")).toBe(false);
  });
});
