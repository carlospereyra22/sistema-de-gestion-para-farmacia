import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PlazoDeProveedor } from "@gestion/contracts";

import { ReceiptDebtFields } from "./receipt-debt";
import {
  diasDelProducto,
  receiptDebtBody,
  repartirPorPlazo,
  suggestedDebt,
} from "./receipt-debt-rules";

const plazo = (
  tipo: PlazoDeProveedor["tipo"],
  id: string,
  dias: number,
  subcategorias?: string[],
): PlazoDeProveedor => ({ tipo, id, nombre: id, dias, subcategorias });
const proveedor = {
  accountEnabled: true,
  accountTermDays: 30,
  plazos: [
    plazo("CATEGORIA", "perfumeria", 60, ["cremas"]),
    plazo("LABORATORIO", "lab", 45),
    plazo("PRODUCTO", "leche", 7),
  ],
};
const productos: Record<
  string,
  { id: string; laboratory?: { id: string }; category?: { id: string } }
> = {
  leche: {
    id: "leche",
    laboratory: { id: "lab" },
    category: { id: "perfumeria" },
  },
  jarabe: {
    id: "jarabe",
    laboratory: { id: "lab" },
    category: { id: "perfumeria" },
  },
  crema: { id: "crema", category: { id: "cremas" } },
  gasa: { id: "gasa" },
};
const deId = (id: string) => productos[id];
const borrador = { enabled: true, dueOn: "2027-01-25", desde: "2026-12-26" };

describe("deuda separada por el plazo de cada producto (SISTEMA-204)", () => {
  it("manda el producto, después el laboratorio, la categoría y el habitual", () => {
    const dias = (id: string) => diasDelProducto(proveedor, id, deId(id));
    expect(dias("leche")).toBe(7);
    expect(dias("jarabe")).toBe(45);
    expect(dias("crema")).toBe(60);
    expect(dias("gasa")).toBe(30);
  });

  it("junta los renglones por fecha y manda un vencimiento por plazo", () => {
    const reparto = repartirPorPlazo(
      borrador,
      "1000,00",
      [
        { productId: "leche", minor: 30_000n },
        { productId: "gasa", minor: 50_000n },
        { productId: "leche", minor: 20_000n },
      ],
      proveedor,
      deId,
    );
    expect(reparto).toEqual([
      { dueOn: "2027-01-02", amountMinor: "50000" },
      { dueOn: "2027-01-25", amountMinor: "50000" },
    ]);
    expect(receiptDebtBody(borrador, "1000,00", reparto)).toEqual({
      amountMinor: "100000",
      dueOn: "2027-01-02",
      dues: reparto,
    });
  });

  it("un importe corregido se reparte en proporción y suma justo", () => {
    const reparto = repartirPorPlazo(
      { ...borrador, amount: "100,01" },
      "3,00",
      [
        { productId: "leche", minor: 100n },
        { productId: "jarabe", minor: 100n },
        { productId: "gasa", minor: 100n },
      ],
      proveedor,
      deId,
    )!;
    expect(reparto).toHaveLength(3);
    expect(reparto.reduce((s, v) => s + BigInt(v.amountMinor), 0n)).toBe(
      10_001n,
    );
  });

  it("con un solo plazo usa esa fecha, sin dividir", () => {
    const reparto = repartirPorPlazo(
      borrador,
      "10,00",
      [{ productId: "leche", minor: 1000n }],
      proveedor,
      deId,
    );
    expect(receiptDebtBody(borrador, "10,00", reparto)).toEqual({
      amountMinor: "1000",
      dueOn: "2027-01-02",
    });
  });

  it("sin plazos propios, o eligiendo una sola fecha, queda como siempre", () => {
    const renglones = [{ productId: "leche", minor: 1000n }];
    const repartir = (
      draft: Parameters<typeof repartirPorPlazo>[0],
      p: Parameters<typeof repartirPorPlazo>[3],
    ) => repartirPorPlazo(draft, "10,00", renglones, p, deId);
    expect(
      repartir({ ...borrador, unaFecha: true }, proveedor),
    ).toBeUndefined();
    expect(repartir(borrador, { ...proveedor, plazos: [] })).toBeUndefined();
    expect(
      repartir({ ...borrador, desde: undefined }, proveedor),
    ).toBeUndefined();
    expect(
      suggestedDebt(
        { ...proveedor, plazos: [] },
        new Date("2026-12-26T15:00Z"),
      ),
    ).toEqual({ enabled: true, dueOn: "2027-01-25" });
    expect(suggestedDebt(proveedor, new Date("2026-12-26T15:00Z")).desde).toBe(
      "2026-12-26",
    );
  });

  it("muestra cuánto vence en cada fecha", () => {
    const html = renderToStaticMarkup(
      <ReceiptDebtFields
        value={borrador}
        estimated="1000,00"
        reparto={[
          { dueOn: "2027-01-02", amountMinor: "50000" },
          { dueOn: "2027-01-25", amountMinor: "50000" },
        ]}
        onChange={() => undefined}
      />,
    );
    expect(html).toContain("Vence en 2 fechas");
    expect(html).toContain("Usar el plazo de cada producto");
  });
});
