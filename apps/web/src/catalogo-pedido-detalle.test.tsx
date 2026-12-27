import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DetallePedidoCatalogo } from "./catalogo-pedido-detalle";
import type { PedidoDeLaFarmacia } from "./lib/catalogo-online-api";

const pedido = {
  id: "p19",
  number: 19,
  status: "CONFIRMED",
  createdAt: "2026-12-22T21:20:00.000Z",
  customerId: "c1",
  customerName: "Nahuel",
  branchName: "Farmacia Lider 1",
  delivery: "PICKUP",
  deliveryAddress: null,
  notes: null,
  decisionNote: null,
  paymentMethod: "CASH",
  pointsReserved: 561,
  stockDeducted: false,
  ahorroMinor: "2591800",
  totalMinor: "11228100",
  items: [
    {
      productId: "a",
      productName: "ACTRON RAPIDA ACCION NF",
      quantity: 1,
      unitPriceMinor: "860900",
      discountMinor: "0",
      totalMinor: "860900",
    },
    {
      productId: "b",
      productName: "AFNAN 9PM",
      quantity: 1,
      unitPriceMinor: "12959000",
      discountMinor: "2591800",
      totalMinor: "10367200",
    },
  ],
} as unknown as PedidoDeLaFarmacia;

const ver = (cambios: Partial<PedidoDeLaFarmacia> = {}, canManage = true) =>
  renderToStaticMarkup(
    <DetallePedidoCatalogo
      pedido={{ ...pedido, ...cambios }}
      canManage={canManage}
      descuentaStock={false}
      onDecidir={async () => {}}
      onClose={() => {}}
    />,
  ).replace(/<!-- -->/g, "");

describe("detalle de un pedido del catálogo", () => {
  it("confirmado: los datos, los productos y las dos acciones", () => {
    const html = ver();
    for (const texto of [
      "Pedido 000019",
      "Confirmado",
      "Nahuel",
      "Farmacia Lider 1",
      "Efectivo",
      "AFNAN 9PM",
      "Ahorro por ofertas",
      "561 puntos",
      "Rechazar",
      "Marcar entregado",
    ])
      expect(html).toContain(texto);
    expect(html).not.toContain("Confirmar pedido");
  });

  it("por confirmar ofrece confirmar", () => {
    const html = ver({ status: "RECEIVED" });
    expect(html).toContain("Confirmar pedido");
    expect(html).not.toContain("Marcar entregado");
  });

  it("sin permiso, entregado o cancelado no hay acciones", () => {
    for (const html of [
      ver({}, false),
      ver({ status: "DELIVERED" }),
      ver({ status: "CANCELLED" }),
    ]) {
      expect(html).not.toContain("<footer");
      expect(html).not.toContain("Marcar entregado");
    }
  });
});
