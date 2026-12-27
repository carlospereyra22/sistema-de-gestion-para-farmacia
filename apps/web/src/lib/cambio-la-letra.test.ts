import { afterEach, expect, it, vi } from "vitest";
import {
  CambioLaLetraError,
  createSale,
  invoiceInternalSale,
  requeueSaleInvoice,
} from "./api";

afterEach(() => vi.unstubAllGlobals());

const responde = (cuerpo: object) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify(cuerpo), {
          status: 409,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    ),
  );
const opciones = { recipient: "CUSTOMER", voucherType: 1 } as const;
const vender = () =>
  createSale("t", "o", "b", {
    fiscalOptions: opciones,
    items: [],
    payments: [],
  });
const enviar = () =>
  invoiceInternalSale("t", "o", "b", "v", {
    fiscalEnvironment: "HOMOLOGATION",
    fiscalOptions: opciones,
  });
const reintentar = () => requeueSaleInvoice("t", "o", "b", "v", opciones);

it.each([
  ["al cobrar", vender],
  ["al enviar una venta ya hecha", enviar],
  ["al reintentar", reintentar],
])("%s, si corresponde otra letra dice cuál", async (_caso, llamar) => {
  responde({
    code: "CAMBIO_LA_LETRA",
    message: "Ahora corresponde Factura B, no Factura A.",
    details: { voucherType: 6 },
  });
  const error = await llamar().catch((causa: unknown) => causa);
  expect(error).toBeInstanceOf(CambioLaLetraError);
  expect(error).toMatchObject({
    voucherType: 6,
    message: "Ahora corresponde Factura B, no Factura A.",
  });
});

it("otro conflicto sigue siendo un error común", async () => {
  responde({ code: "OTRA_COSA", message: "No se pudo." });
  const error = await vender().catch((causa: unknown) => causa);
  expect(error).not.toBeInstanceOf(CambioLaLetraError);
  expect(error).toMatchObject({ message: "No se pudo." });
});
