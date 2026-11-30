import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { textoPuntosVenta } from "./lib/puntos-texto";
import { SalePoints } from "./sale-points";
import { SaleCurrentPanel } from "./sale-current-panel";
import { detalleMovimiento } from "./lib/puntos-texto";

const base = {
  disponibles: 1250,
  maximo: 500,
  minimo: 0,
  usados: 0,
  descuentoMinor: 0,
  disabled: false,
  sinConexion: false,
  canalActivo: true,
  pedidos: [],
  pedidoId: "",
  onUsar: () => undefined,
  onPedido: () => undefined,
};

describe("puntos en Ventas (SISTEMA-129)", () => {
  it("muestra lo disponible, el máximo y el descuento", () => {
    const libre = renderToStaticMarkup(<SalePoints {...base} />);
    expect(libre).toContain("1.250 disponibles");
    expect(libre).toContain("Hasta 500 en esta compra");
    expect(libre).toContain('aria-label="Puntos a usar"');
    expect(libre).toContain("Usar todos");

    const usados = renderToStaticMarkup(
      <SalePoints {...base} usados={500} descuentoMinor={50000} />,
    );
    expect(usados.split(String.fromCharCode(160)).join(" ")).toContain(
      "−$ 500,00",
    );
    expect(usados).not.toContain("Usar todos");
  });

  it("sin conexión o en pausa no deja usar", () => {
    expect(
      renderToStaticMarkup(<SalePoints {...base} sinConexion />),
    ).toContain("Sin conexión no se usan puntos");
    expect(
      renderToStaticMarkup(<SalePoints {...base} canalActivo={false} />),
    ).toContain("Los puntos están en pausa");
    expect(
      renderToStaticMarkup(<SalePoints {...base} maximo={0} minimo={2000} />),
    ).toContain("Necesita 2.000 para canjear");
  });

  it("ofrece vender un pedido del catálogo con sus puntos apartados", () => {
    const html = renderToStaticMarkup(
      <SalePoints
        {...base}
        pedidos={[
          {
            id: "p",
            number: 12,
            status: "CONFIRMED",
            pointsReserved: 25,
            totalMinor: "10000",
            createdAt: "2026-11-30T12:00:00Z",
          },
        ]}
      />,
    );
    expect(html).toContain("Pedido del catálogo");
  });

  it("sin cliente o sin el módulo el pie de la venta no cambia", () => {
    const props = {
      lineCount: 1,
      unitCount: 1,
      totalMinor: 1000,
      checkoutDisabled: false,
      submitting: false,
      context: null,
      lines: null,
      discount: null,
      onClear: () => undefined,
      onCheckout: () => undefined,
    };
    expect(renderToStaticMarkup(<SaleCurrentPanel {...props} />)).toBe(
      renderToStaticMarkup(<SaleCurrentPanel {...props} points={undefined} />),
    );
  });

  it("la confirmación dice cuántos sumó, usó y el saldo", () => {
    expect(textoPuntosVenta({ earned: 120, redeemed: 50, balance: 1250 })).toBe(
      "Sumó 120 puntos · Usó 50 · Saldo: 1.250 puntos",
    );
    expect(textoPuntosVenta({ earned: 1, balance: 1 })).toBe(
      "Sumó 1 punto · Saldo: 1 punto",
    );
  });

  it("explica cada movimiento en la ficha del cliente", () => {
    expect(
      detalleMovimiento({
        id: "m",
        type: "EARN",
        channel: "CATALOG",
        points: 10,
        remaining: 10,
        expiresAt: null,
        saleId: "abcdef12-0000-0000-0000-000000000000",
        accountMovementId: null,
        catalogOrderId: "p",
        note: null,
        branchName: "Centro",
        createdAt: "2026-11-30T12:00:00Z",
      }),
    ).toBe("Venta #ABCDEF12 · Catálogo online · Centro");
  });
});
