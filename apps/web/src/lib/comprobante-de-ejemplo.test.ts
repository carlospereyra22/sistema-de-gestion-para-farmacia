import { describe, expect, it } from "vitest";
import { a4DocumentHtml } from "./a4-document";
import {
  comercioDelEncabezado,
  comprobanteDeEjemplo,
} from "./comprobante-de-ejemplo";
import { thermalTicketHtml } from "./thermal-ticket";

const datos = {
  name: " Pañalera Centro ",
  address: "San Martín 450",
  city: "Resistencia",
  province: "",
  taxId: "30-00000000-0",
  phone: "",
};
const ejemplo = comprobanteDeEjemplo(
  comercioDelEncabezado(datos),
  "2026-12-23T12:00:00.000Z",
);

describe("comprobante de ejemplo de las vistas previas (SISTEMA-191)", () => {
  it("arma los datos del comercio sin separadores sueltos", () => {
    expect(comercioDelEncabezado(datos)).toEqual({
      name: "Pañalera Centro",
      address: "San Martín 450 · Resistencia",
      contact: "CUIT 30-00000000-0",
    });
    expect(comercioDelEncabezado({ ...datos, name: "  " }).name).toBe(
      "Nombre del comercio",
    );
  });

  it("los importes cierran", () => {
    const suma = ejemplo.items.reduce(
      (total, item) => total + BigInt(item.amountMinor),
      0n,
    );
    for (const item of ejemplo.items)
      expect(BigInt(item.unitPriceMinor!) * BigInt(item.quantity!)).toBe(
        BigInt(item.amountMinor),
      );
    expect(suma.toString()).toBe(ejemplo.subtotalMinor);
    expect((suma - BigInt(ejemplo.discountMinor!)).toString()).toBe(
      ejemplo.totalMinor,
    );
    expect(ejemplo.payments[0]!.amountMinor).toBe(ejemplo.totalMinor);
  });

  it("el ticket y la hoja A4 muestran los mismos productos y el comercio", () => {
    const ticket = thermalTicketHtml(ejemplo, "");
    const hoja = a4DocumentHtml(ejemplo, {
      accentColor: "#0f766e",
      footerText: "",
      logo: null,
    });
    for (const html of [ticket, hoja]) {
      expect(html).toContain("Pañalera Centro");
      for (const item of ejemplo.items) expect(html).toContain(item.name);
    }
  });
});
