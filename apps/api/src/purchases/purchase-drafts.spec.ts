import {
  borradorVencido,
  proveedorDelBorrador,
  venceElBorrador,
} from "./purchase-drafts";

describe("borradores de compra", () => {
  it("vence 7 días después de la última modificación", () => {
    const ahora = new Date("2026-12-10T15:00:00.000Z");
    expect(venceElBorrador(ahora).toISOString()).toBe(
      "2026-12-17T15:00:00.000Z",
    );
  });

  it("está vencido desde el momento exacto del vencimiento", () => {
    const expiresAt = new Date("2026-12-17T15:00:00.000Z");
    expect(
      borradorVencido({ expiresAt }, new Date("2026-12-17T14:59:59.999Z")),
    ).toBe(false);
    expect(borradorVencido({ expiresAt }, expiresAt)).toBe(true);
  });

  it("guarda el proveedor sólo si es un id válido", () => {
    expect(proveedorDelBorrador("")).toBeNull();
    expect(proveedorDelBorrador("no-es-un-id")).toBeNull();
    expect(proveedorDelBorrador("8F14E45F-CEEA-467A-9575-6B6D3A7E3F2A")).toBe(
      "8f14e45f-ceea-467a-9575-6b6d3a7e3f2a",
    );
  });
});
