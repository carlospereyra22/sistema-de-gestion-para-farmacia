import { describe, expect, it } from "vitest";
import {
  cambioDeCosto,
  movimientosDelProveedor,
  numeroDeComprobante,
  plazoHabitual,
} from "./ficha-proveedor";

describe("ficha del proveedor (SISTEMA-163)", () => {
  it("dice el plazo habitual según la cuenta corriente", () => {
    expect(plazoHabitual({ accountEnabled: false, accountTermDays: 30 })).toBe(
      "Sin cuenta corriente",
    );
    expect(plazoHabitual({ accountEnabled: true, accountTermDays: null })).toBe(
      "Sin plazo definido",
    );
    expect(plazoHabitual({ accountEnabled: true, accountTermDays: 0 })).toBe(
      "Al recibir",
    );
    expect(plazoHabitual({ accountEnabled: true, accountTermDays: 30 })).toBe(
      "30 días",
    );
  });

  it("cuenta si el costo subió o bajó", () => {
    expect(cambioDeCosto(null)).toBeNull();
    expect(cambioDeCosto(12)).toEqual({ texto: "subió 12 %", tono: "sube" });
    expect(cambioDeCosto(-5)).toEqual({ texto: "bajó 5 %", tono: "baja" });
    expect(cambioDeCosto(0)).toEqual({ texto: "sin cambios", tono: "igual" });
  });

  it("junta compras y pagos, lo más nuevo primero, y filtra", () => {
    const compras = [
      { id: "c1", createdAt: "2026-12-01T15:00:00.000Z" },
      { id: "c2", createdAt: "2026-12-10T15:00:00.000Z" },
    ];
    const pagos = [{ id: "p1", paidOn: "2026-12-10" }];
    expect(
      movimientosDelProveedor(compras, pagos, "todo").map((m) =>
        m.tipo === "compra" ? m.compra.id : m.pago.id,
      ),
    ).toEqual(["c2", "p1", "c1"]);
    expect(
      movimientosDelProveedor(compras, pagos, "pagos").map((m) => m.tipo),
    ).toEqual(["pago"]);
    expect(movimientosDelProveedor(compras, pagos, "compras")).toHaveLength(2);
  });

  it("arma el número del comprobante", () => {
    expect(numeroDeComprobante("0003", "00000001")).toBe("0003-00000001");
    expect(numeroDeComprobante(null, "12")).toBe("12");
    expect(numeroDeComprobante("0003", null)).toBe("Sin número");
  });
});
