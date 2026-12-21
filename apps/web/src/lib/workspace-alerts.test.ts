import { expect, it } from "vitest";
import {
  accountAlerts,
  alertasDeStockDelServidor,
  AVISOS_SUELTOS,
  stockAlerts,
} from "./workspace-alerts";
import type { AccountDueRow } from "./account-due-dates";
import type { StockLot } from "./api";
const row: AccountDueRow = {
  saleId: "sale",
  customerId: "client",
  customerName: "Ana",
  saleDate: "2026-09-01",
  dueDate: "2026-10-01",
  pendingMinor: "10000",
  daysOverdue: 2,
  status: "OVERDUE",
  reviewReason: null,
};
it("only warns about confirmed overdue pending balances", () => {
  expect(
    accountAlerts([
      row,
      { ...row, saleId: "today", status: "TODAY" },
      { ...row, saleId: "review", status: "REVIEW", pendingMinor: null },
      { ...row, saleId: "paid", pendingMinor: "0" },
    ]),
  ).toHaveLength(1);
  expect(accountAlerts([row])[0].detail).toContain("2 días de atraso");
});
const products = [
  { id: "one", name: "Uno", active: true },
  { id: "two", name: "Dos", active: true },
  { id: "archived", name: "Archivado", active: false },
];
const lot: StockLot = {
  id: "lot",
  productId: "one",
  productName: "Uno",
  number: "A",
  quantity: 8,
  sellableQuantity: 8,
  expiredQuantity: 0,
  expiryStatus: "AVAILABLE",
  expiresAt: null,
  unitCostMinor: "100",
  metadataVersion: 1,
};
it("sums sellable lots and ignores archived products", () => {
  const alerts = stockAlerts(
    products,
    [
      { ...lot, quantity: 3, sellableQuantity: 3 },
      { ...lot, id: "lot2", quantity: 3, sellableQuantity: 3 },
    ],
    5,
  );
  expect(alerts.map((alert) => alert.id)).toEqual(["stock:two"]);
  expect(
    stockAlerts(
      products,
      [{ ...lot, quantity: 5, sellableQuantity: 5 }],
      5,
    ).map((alert) => alert.id),
  ).toContain("stock:one");
});
it("includes expired and upcoming lots without treating expired stock as sellable", () => {
  const alerts = stockAlerts(
    products,
    [
      {
        ...lot,
        sellableQuantity: 0,
        expiredQuantity: 8,
        expiryStatus: "EXPIRED",
        expiresAt: "2026-10-01",
      },
      {
        ...lot,
        id: "soon",
        expiryStatus: "EXPIRING_SOON",
        expiresAt: "2026-11-01",
      },
    ],
    5,
  );
  expect(alerts.map((alert) => alert.id)).toContain("expiry:lot");
  expect(alerts.map((alert) => alert.id)).toContain("expiry:soon");
  expect(
    stockAlerts(
      products,
      [
        {
          ...lot,
          sellableQuantity: 0,
          expiredQuantity: 8,
          expiryStatus: "EXPIRED",
        },
      ],
      0,
    ).find((alert) => alert.id === "stock:one")?.detail,
  ).toContain("Sin stock");
  expect(
    stockAlerts(
      products,
      [{ ...lot, quantity: 0, sellableQuantity: 0, expiryStatus: "EXPIRED" }],
      0,
    ).some((alert) => alert.id === "expiry:lot"),
  ).toBe(false);
});
it("con muchos productos agrupa los avisos en uno por tipo (SISTEMA-175)", () => {
  const muchos = Array.from({ length: 6000 }, (_, i) => ({
    id: `p${i}`,
    name: `Producto ${i}`,
    active: true,
  }));
  const alerts = stockAlerts(muchos, [], 5);
  expect(alerts).toEqual([
    expect.objectContaining({
      id: "stock-resumen:sin-stock",
      title: "6.000 productos sin stock",
      urgent: true,
    }),
  ]);
  // Hasta el tope, uno por uno.
  expect(stockAlerts(muchos.slice(0, AVISOS_SUELTOS), [], 5)).toHaveLength(
    AVISOS_SUELTOS,
  );
});

it("los avisos del servidor salen iguales a los calculados en la PC (SISTEMA-177)", () => {
  const lotes: StockLot[] = [
    { ...lot, quantity: 3, sellableQuantity: 3 },
    {
      ...lot,
      id: "vencido",
      productId: "two",
      productName: "Dos",
      number: "V",
      sellableQuantity: 0,
      expiredQuantity: 8,
      expiryStatus: "EXPIRED",
      expiresAt: "2026-10-01",
    },
  ];
  const enLaPc = stockAlerts(products, lotes, 5);
  const delServidor = alertasDeStockDelServidor({
    minimo: 5,
    sinStock: { total: 1, items: [{ id: "two", name: "Dos", disponible: 0 }] },
    bajo: { total: 1, items: [{ id: "one", name: "Uno", disponible: 3 }] },
    vencidos: {
      total: 1,
      items: [
        {
          id: "vencido",
          name: "Dos",
          number: "V",
          expiresAt: "2026-10-01T00:00:00.000Z",
        },
      ],
    },
    porVencer: { total: 0, items: [] },
  });
  expect(delServidor).toEqual(enLaPc);
  // Con más de 20 de un tipo va un resumen con el total.
  const muchos = alertasDeStockDelServidor({
    minimo: 5,
    sinStock: { total: AVISOS_SUELTOS + 500, items: [] },
    bajo: { total: 0, items: [] },
    vencidos: { total: 0, items: [] },
    porVencer: { total: 0, items: [] },
  });
  expect(muchos).toHaveLength(1);
  expect(muchos[0]!.title).toContain("520");
});

it("con los mínimos de la sucursal cada aviso dice el de su producto (SISTEMA-178)", () => {
  const vacio = { total: 0, items: [] };
  const avisos = alertasDeStockDelServidor({
    minimo: null,
    sinStock: vacio,
    bajo: {
      total: 1,
      items: [{ id: "one", name: "Uno", disponible: 12, minimo: 20 }],
    },
    vencidos: vacio,
    porVencer: vacio,
  });
  expect(avisos[0]!.detail).toBe(
    "Stock bajo: 12 unidades disponibles · mínimo para volver a pedir 20.",
  );
  const resumen = alertasDeStockDelServidor({
    minimo: null,
    sinStock: vacio,
    bajo: { total: AVISOS_SUELTOS + 1, items: [] },
    vencidos: vacio,
    porVencer: vacio,
  });
  expect(resumen[0]!.detail).toContain("Con su mínimo para volver a pedir");
});
