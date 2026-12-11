import {
  avisoDeDeudaVencida,
  avisoDeDeudaVencidaAlPortal,
  deudaVencida,
} from "./deuda-vencida";

describe("deudaVencida (SISTEMA-137)", () => {
  const ventas = [
    { id: "a", accountDueDate: new Date("2026-12-01T00:00:00.000Z") },
    { id: "b", accountDueDate: new Date("2026-12-10T00:00:00.000Z") },
    { id: "c", accountDueDate: null },
    { id: "d", accountDueDate: new Date("2026-11-20T00:00:00.000Z") },
  ];

  it("suma sólo lo pendiente de ventas a cuenta con vencimiento anterior a hoy", () => {
    const items = [
      { saleId: "a", pendingMinor: "1000" },
      { saleId: "a", pendingMinor: "500" },
      // Vence hoy: todavía no está vencida.
      { saleId: "b", pendingMinor: "9000" },
      // Sin vencimiento (cliente sin plazo): nunca vence.
      { saleId: "c", pendingMinor: "7000" },
      // Pagada del todo.
      { saleId: "d", pendingMinor: "0" },
    ];
    expect(deudaVencida(items, ventas, "2026-12-10")).toEqual({
      vencidoMinor: 1500n,
      ventas: 1,
    });
  });

  it("sin nada vencido da cero", () => {
    expect(deudaVencida([], ventas, "2026-12-10")).toEqual({
      vencidoMinor: 0n,
      ventas: 0,
    });
  });

  it("los avisos dicen cuánto, cuántas compras y qué hacer", () => {
    const deuda = { vencidoMinor: 9138155n, ventas: 2 };
    const aviso = avisoDeDeudaVencida("Juan Pérez", deuda);
    expect(aviso).toContain("Juan Pérez");
    expect(aviso).toContain("$ 91.381,55");
    expect(aviso).toContain("2 compras a cuenta vencidas");
    expect(aviso).toContain("Permitir seguir comprando con deuda vencida");
    expect(
      avisoDeDeudaVencidaAlPortal({ vencidoMinor: 5n, ventas: 1 }),
    ).toContain("$ 0,05 de deuda vencida (1 compra a cuenta vencida)");
  });
});
