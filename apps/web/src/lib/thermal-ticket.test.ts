import { describe, expect, it } from "vitest";
import type { ThermalTicket } from "@gestion/contracts";
import { thermalTicketHtml } from "./thermal-ticket";
import { usesV24StoreName, v24Logo, v24StoreName } from "./v24/header";
import logo from "./v24/logo-bitmap.json";
import name from "./v24/store-name-bitmap.json";

const ticket: ThermalTicket = {
  kind: "sale",
  id: "sale",
  number: "ABC12345",
  date: "2026-09-20T15:00:00Z",
  store: { name: "Farmacia Juncos" },
  branch: "Central",
  customer: "Público general",
  items: [
    {
      name: "Producto",
      quantity: 2,
      unitPriceMinor: "10000",
      amountMinor: "20000",
    },
  ],
  subtotalMinor: "20000",
  discountMinor: "1000",
  totalMinor: "19000",
  payments: [{ method: "CASH", amountMinor: "19000" }],
};
describe("browser ticket based on V24", () => {
  it.each([
    [logo, v24Logo],
    [name, v24StoreName],
  ] as const)(
    "preserves every black pixel from the approved bitmap",
    (bitmap, url) => {
      const blackBits = [...atob(bitmap.dataBase64)].reduce(
        (sum, byte) =>
          sum + byte.charCodeAt(0).toString(2).replaceAll("0", "").length,
        0,
      );
      const svg = decodeURIComponent(url.split(",")[1]);
      const blackArea = [...svg.matchAll(/M\d+ \d+h(\d+)v1H\d+z/g)].reduce(
        (sum, match) => sum + Number(match[1]),
        0,
      );
      expect(blackArea).toBe(blackBits);
      expect(svg).toContain(`viewBox="0 0 ${bitmap.width} ${bitmap.height}"`);
    },
  );
  it("uses the original name only for the matching business and never inserts sample contact data", () => {
    expect(usesV24StoreName("farmacia juncos")).toBe(true);
    const html = thermalTicketHtml(ticket, "https://gestion.test");
    expect(html).toContain('class="store-name"');
    for (const data of ["Centenario", "24723783", "035705"])
      expect(html).not.toContain(data);
    const other = thermalTicketHtml(
      {
        ...ticket,
        store: { name: "Otro comercio", logoRaster: "00".repeat(2048) },
      },
      "https://gestion.test",
    );
    expect(other).not.toContain('class="store-name"');
    expect(other).toContain("Otro comercio</h1>");
    expect(other).toContain('class="logo custom"');
  });
  it("retains authoritative totals, discounts, normal dollar weight and fixed physical sizes", () => {
    const html = thermalTicketHtml(ticket, "https://gestion.test");
    expect(html).toContain("width:80mm");
    expect(html).toContain("width:64mm;height:5.5mm");
    expect(html).toContain("font-size:5mm;line-height:7.5mm");
    expect(html).toContain("-".repeat(48));
    expect(html).toContain('font-weight:400">$</span> 190,00');
    expect(html).toContain("DESCUENTO");
    expect(html).toContain('aria-label="Código ABC12345"');
    expect(html).not.toContain("127.0.0.1");
  });
  it("does not truncate long receipts or interpret customer input as HTML", () => {
    const html = thermalTicketHtml(
      {
        ...ticket,
        items: Array.from({ length: 150 }, (_, index) => ({
          ...ticket.items[0],
          name: `Producto ${index} <img onerror='x'> con nombre largo ${"x".repeat(100)}`,
        })),
      },
      "https://gestion.test",
    );
    expect(html.match(/class="item"/g)).toHaveLength(150);
    expect(html).toContain("Producto 149 &lt;img");
    expect(html).not.toContain("<img onerror");
  });
});

describe("ofertas en el ticket (SISTEMA-103)", () => {
  it("muestra cada oferta, el resto como descuento y el ahorro", () => {
    const html = thermalTicketHtml(
      {
        ...ticket,
        discountMinor: "6000",
        offerDiscountMinor: "5000",
        offers: [{ label: "2x1", name: "Shampoo", amountMinor: "5000" }],
        savingsMinor: "6000",
        totalMinor: "14000",
      },
      "https://gestion.test",
    );
    expect(html).toContain("Oferta 2x1 Shampoo");
    expect(html).toContain("DESCUENTO");
    expect(html).toContain("USTED AHORRÓ");
  });

  it("en los renglones con importe el número no se parte y las ofertas restan", () => {
    const html = thermalTicketHtml(
      {
        ...ticket,
        subtotalMinor: "10625000",
        discountMinor: "1062500",
        offerDiscountMinor: "1062500",
        offers: [
          {
            label: "Desde $100.000 -10%",
            name: "supera los 100k",
            amountMinor: "1062500",
          },
        ],
        totalMinor: "9562500",
      },
      "https://gestion.test",
    );
    expect(html).toContain(
      ".row.amount{grid-template-columns:minmax(0,1fr) max-content}",
    );
    expect(html).toContain(".row.amount>span:last-child{white-space:nowrap}");
    expect(html).toContain(
      '<div class="row amount"><span>Oferta Desde $100.000 -10% supera los 100k</span><span>- <span style="font-weight:400">$</span> 10.625,00</span></div>',
    );
  });
});

describe("nota de débito interna (SISTEMA-207)", () => {
  it("se titula como tal y no agradece una compra", () => {
    const html = thermalTicketHtml({ ...ticket, debitNote: true }, "");
    expect(html).toContain("<span>NOTA DE DÉBITO</span><span>#ABC12345</span>");
    expect(html).not.toContain("GRACIAS");
    expect(thermalTicketHtml(ticket, "")).toContain("<span>TICKET</span>");
  });
});

describe("puntos en el ticket (SISTEMA-129)", () => {
  it("separa el canje del descuento y muestra lo que sumó", () => {
    const html = thermalTicketHtml(
      {
        ...ticket,
        discountMinor: "3000",
        pointsDiscountMinor: "2000",
        points: { earned: 8, redeemed: 20, balance: 28 },
        totalMinor: "8000",
      },
      "https://gestion.test",
    );
    expect(html).toContain("PUNTOS CANJEADOS (20)");
    expect(html).toContain(
      '<div class="row amount"><span>DESCUENTO</span><span>- <span style="font-weight:400">$</span> 10,00</span></div>',
    );
    expect(html).toContain("SUMASTE 8 PUNTOS · SALDO 28");
  });

  it("sin puntos no agrega nada", () => {
    expect(thermalTicketHtml(ticket, "https://gestion.test")).not.toContain(
      "PUNTOS",
    );
  });
});
