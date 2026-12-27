import { ConflictException, HttpException } from "@nestjs/common";
import {
  esVentaConOtrosDatos,
  exigirMismaVenta,
  huellaDeVenta,
} from "./operacion-repetida";
import type { SaleInput } from "./sales.service";

const venta: SaleInput = {
  clientOperationId: "operacion",
  customerId: "cliente",
  items: [
    { productId: "a", quantity: 2, expectedUnitPriceMinor: "1000" },
    { description: "Inyección", unitPriceMinor: 500, quantity: 1 },
  ],
  payments: [
    { method: "CASH", amountMinor: 2000, cashSessionId: "caja-1" },
    { method: "CARD", amountMinor: 500 },
  ],
};
const huella = huellaDeVenta(venta);
const [producto, concepto] = venta.items;
const [efectivo, tarjeta] = venta.payments;

describe("venta mandada dos veces (SISTEMA-207)", () => {
  it.each<[string, Partial<SaleInput>]>([
    ["otro orden", { items: [concepto!, producto!] }],
    [
      "el precio que vio la cajera",
      { items: [{ ...producto!, expectedUnitPriceMinor: "1200" }, concepto!] },
    ],
    [
      "la caja",
      { payments: [{ ...efectivo!, cashSessionId: "caja-2" }, tarjeta!] },
    ],
    ["pagos en otro orden", { payments: [tarjeta!, efectivo!] }],
    ["la clave", { clientOperationId: "otra" }],
    ["el comprobante escrito", { documentType: "INTERNAL" }],
  ])("sigue siendo la misma si cambia %s", (_caso, cambio) => {
    expect(huellaDeVenta({ ...venta, ...cambio })).toBe(huella);
  });

  it.each<[string, Partial<SaleInput>]>([
    ["la cantidad", { items: [{ ...producto!, quantity: 3 }, concepto!] }],
    ["un producto más", { items: [...venta.items, { ...producto! }] }],
    [
      "el precio pedido",
      { items: [{ ...producto!, requestedUnitPriceMinor: 900 }, concepto!] },
    ],
    [
      "el descuento",
      { items: [{ ...producto!, discountMinor: 1 }, concepto!] },
    ],
    ["el cliente", { customerId: undefined }],
    [
      "el medio de pago",
      { payments: [efectivo!, { ...tarjeta!, method: "TRANSFER" }] },
    ],
    [
      "el importe",
      { payments: [{ ...efectivo!, amountMinor: 1999 }, tarjeta!] },
    ],
    ["los puntos", { pointsToRedeem: 10 }],
    ["pedir factura", { documentType: "INVOICE" }],
    [
      "el trabajo de óptica que cobra",
      { optica: { parte: "CLIENTE", trabajoIds: ["t1"] } },
    ],
  ])("es otra si cambia %s", (_caso, cambio) => {
    expect(huellaDeVenta({ ...venta, ...cambio })).not.toBe(huella);
  });

  it("distingue a quién se le factura", () => {
    const factura: SaleInput = {
      ...venta,
      documentType: "INVOICE",
      fiscalOptions: { recipient: "FINAL_CONSUMER", voucherType: 11 },
    };
    expect(
      huellaDeVenta({
        ...factura,
        fiscalOptions: {
          recipient: "FINAL_CONSUMER",
          voucherType: 11,
          consumerDocument: "12345678",
        },
      }),
    ).not.toBe(huellaDeVenta(factura));
    expect(
      huellaDeVenta({ ...factura, fiscalEnvironment: "PRODUCTION" }),
    ).not.toBe(huellaDeVenta(factura));
  });

  it("avisa con un código propio, y sólo si las dos tienen huella", () => {
    let causa: unknown;
    try {
      exigirMismaVenta(huella, "otra");
    } catch (error) {
      causa = error;
    }
    expect(causa).toBeInstanceOf(ConflictException);
    expect((causa as HttpException).message).toContain("ya quedó registrada");
    expect(esVentaConOtrosDatos(causa)).toBe(true);
    expect(esVentaConOtrosDatos(new ConflictException("otra cosa"))).toBe(
      false,
    );
    for (const [antes, ahora] of [
      [huella, huella],
      [null, huella],
      [huella, null],
    ])
      expect(() => exigirMismaVenta(antes!, ahora!)).not.toThrow();
  });
});
