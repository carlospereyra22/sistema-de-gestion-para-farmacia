import { describe, expect, it } from "vitest";

import { porTildar } from "./renglones-reconocidos";

describe("porTildar (SISTEMA-194)", () => {
  const renglon = (rowNumber: number, productId = "", quantity = "2") => ({
    rowNumber,
    productId,
    quantity,
  });

  it("tilda los que se reconocen cuando llegan los productos", () => {
    const antes = [renglon(2), renglon(3)];
    expect(porTildar(antes, new Set())).toEqual([]);
    expect(porTildar([renglon(2), renglon(3, "p1")], new Set())).toEqual([3]);
  });

  it("no vuelve a tildar uno que ya se tildó: la persona pudo destildarlo", () => {
    expect(
      porTildar([renglon(2, "p2"), renglon(3, "p1")], new Set([3])),
    ).toEqual([2]);
  });

  it("sin cantidad no se puede agregar: no se tilda", () => {
    expect(porTildar([renglon(2, "p1", "")], new Set())).toEqual([]);
  });
});
