import { describe, expect, it } from "vitest";

import { periodoAlDia } from "./periodo-al-dia";

const base = { desde: "2026-11-24", hasta: "2026-12-23", dia: "2026-12-23" };

describe("periodoAlDia (SISTEMA-194)", () => {
  it("los últimos 30 días siguen terminando hoy si la PC quedó abierta", () => {
    expect(periodoAlDia(base, "2026-12-24")).toEqual({
      desde: "2026-11-25",
      hasta: "2026-12-24",
      dia: "2026-12-24",
    });
  });

  it("cruza el fin de año y conserva los demás filtros", () => {
    expect(
      periodoAlDia({ ...base, vendedor: "juan" }, "2027-01-02"),
    ).toMatchObject({
      desde: "2026-12-04",
      hasta: "2027-01-02",
      vendedor: "juan",
    });
  });

  it("no toca el mismo día, un período pasado ni uno sin fin", () => {
    expect(periodoAlDia(base, "2026-12-23")).toBe(base);
    const pasado = { ...base, hasta: "2026-12-01" };
    expect(periodoAlDia(pasado, "2026-12-24")).toBe(pasado);
    const sinFin = { ...base, hasta: "" };
    expect(periodoAlDia(sinFin, "2026-12-24")).toBe(sinFin);
  });

  it("sin «desde» sigue sin «desde»", () => {
    expect(periodoAlDia({ ...base, desde: "" }, "2026-12-24")).toEqual({
      desde: "",
      hasta: "2026-12-24",
      dia: "2026-12-24",
    });
  });
});
