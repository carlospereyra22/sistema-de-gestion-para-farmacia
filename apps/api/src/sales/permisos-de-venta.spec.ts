import { permisosQuePideLaVenta } from "./permisos-de-venta";

const producto = { productId: "p1", quantity: 1 };
const efectivo = [{ method: "CASH" }];
const codigos = (venta: Parameters<typeof permisosQuePideLaVenta>[0]) =>
  permisosQuePideLaVenta(venta).map(({ code }) => code);

describe("permisos detallados de una venta (SISTEMA-152)", () => {
  it("una venta común sólo pide vender", () => {
    expect(codigos({ items: [producto], payments: efectivo })).toEqual([]);
  });

  it("un descuento pide su permiso", () => {
    expect(
      codigos({
        items: [{ ...producto, discountMinor: 500 }],
        payments: efectivo,
      }),
    ).toEqual(["SALE_DISCOUNT"]);
  });

  it("bajar el precio de un renglón es un descuento; subirlo, cambiar el precio", () => {
    expect(
      codigos({
        items: [
          {
            ...producto,
            requestedUnitPriceMinor: 900,
            expectedUnitPriceMinor: "1000",
          },
        ],
        payments: efectivo,
      }),
    ).toEqual(["SALE_DISCOUNT"]);
    expect(
      codigos({
        items: [
          {
            ...producto,
            requestedUnitPriceMinor: 1100,
            expectedUnitPriceMinor: "1000",
          },
        ],
        payments: efectivo,
      }),
    ).toEqual(["SALE_PRICE_OVERRIDE"]);
    expect(
      codigos({
        items: [
          {
            ...producto,
            requestedUnitPriceMinor: 1000,
            expectedUnitPriceMinor: "1000",
          },
        ],
        payments: efectivo,
      }),
    ).toEqual([]);
  });

  it("el aumento general de la venta pide cambiar el precio (SISTEMA-184)", () => {
    expect(
      codigos({
        items: [{ ...producto, surchargeUnitMinor: 100 }],
        payments: efectivo,
      }),
    ).toEqual(["SALE_PRICE_OVERRIDE"]);
  });

  it("un concepto manual y el fiado piden los suyos", () => {
    expect(
      codigos({
        items: [
          { description: "Inyección", unitPriceMinor: 2000, quantity: 1 },
        ],
        payments: [{ method: "ACCOUNT" }],
      }),
    ).toEqual(["SALE_MANUAL_ITEM", "SALE_ACCOUNT"]);
  });
});
