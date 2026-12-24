import { describe, expect, it } from "vitest";

import type { Transfer } from "./api";
import {
  accionesDe,
  conQuien,
  enUnidades,
  estaPendiente,
  loQueFalta,
  enOrden,
  productosDistintos,
  productoYLote,
  puntas,
  sinTerminarPrimero,
  unidadesEnviadas,
} from "./transferencias-entre-empresas";

const transfer: Transfer = {
  id: "t",
  sourceBranchId: "s1",
  destinationBranchId: "s2",
  status: "PREPARED",
  createdAt: "2026-12-24T12:00:00.000Z",
  items: [
    { id: "i1", productId: "p", lotId: "l", quantity: 1, receivedQuantity: 0 },
    { id: "i2", productId: "q", lotId: "m", quantity: 4, receivedQuantity: 0 },
  ],
};
const nombre = (id: string) => ({ s1: "Central", s2: "Norte" })[id];

describe("de dónde sale y a dónde va", () => {
  it("dentro de la empresa, la sucursal; entre empresas, también la empresa", () => {
    expect(puntas(transfer, nombre)).toEqual({
      origen: "Central",
      destino: "Norte",
    });
    expect(
      puntas(
        {
          ...transfer,
          entreEmpresas: {
            origen: { empresaId: "a", empresa: "Sol", sucursal: "Central" },
            destino: { empresaId: "b", empresa: "Luna", sucursal: "" },
            mismoCuit: true,
          },
        },
        nombre,
      ),
    ).toEqual({ origen: "Sol · Central", destino: "Luna" });
  });

  it("si no conoce la sucursal no queda vacío", () => {
    expect(puntas(transfer, () => undefined)).toEqual({
      origen: "Origen",
      destino: "Destino",
    });
  });
});

describe("qué puede hacer cada sucursal", () => {
  it("quien envía despacha o cancela; quien recibe, recibe", () => {
    expect(accionesDe(transfer, "s1")).toEqual({
      avanzar: "Despachar",
      cancelar: true,
    });
    expect(accionesDe(transfer, "s2")).toEqual({
      avanzar: null,
      cancelar: false,
    });
    const enCamino: Transfer = { ...transfer, status: "IN_TRANSIT" };
    expect(accionesDe(enCamino, "s1")).toEqual({
      avanzar: null,
      cancelar: true,
    });
    expect(accionesDe(enCamino, "s2")).toEqual({
      avanzar: "Recibir",
      cancelar: false,
    });
  });

  it("está pendiente hasta que se recibe o se cancela", () => {
    expect(
      (
        ["DRAFT", "PREPARED", "IN_TRANSIT", "RECEIVED", "CANCELLED"] as const
      ).filter((status) => estaPendiente({ status })),
    ).toEqual(["PREPARED", "IN_TRANSIT"]);
  });
});

describe("cómo se lee en la lista", () => {
  const entreEmpresas = {
    origen: { empresaId: "a", empresa: "Sol", sucursal: "Central" },
    destino: { empresaId: "b", empresa: "Luna", sucursal: "Norte" },
    mismoCuit: true,
  };

  it("nombra a la otra punta: a quién se manda o quién la manda", () => {
    expect(conQuien(transfer, "s1", nombre)).toEqual({
      sale: true,
      nombre: "Norte",
      sucursal: "",
    });
    expect(conQuien(transfer, "s2", nombre)).toEqual({
      sale: false,
      nombre: "Central",
      sucursal: "",
    });
    expect(conQuien({ ...transfer, entreEmpresas }, "s1", nombre)).toEqual({
      sale: true,
      nombre: "Luna",
      sucursal: "Norte",
    });
    expect(conQuien({ ...transfer, entreEmpresas }, "s2", nombre)).toEqual({
      sale: false,
      nombre: "Sol",
      sucursal: "Central",
    });
    expect(conQuien(transfer, "s1", () => undefined).nombre).toBe(
      "Otra sucursal",
    );
  });

  it("dice qué falta según de qué lado se mira", () => {
    expect(loQueFalta({ status: "PREPARED" }, true)).toBe("Falta despacharla");
    expect(loQueFalta({ status: "PREPARED" }, false)).toBe("Todavía no salió");
    expect(loQueFalta({ status: "IN_TRANSIT" }, true)).toBe(
      "Falta que la reciban",
    );
    expect(loQueFalta({ status: "IN_TRANSIT" }, false)).toBe(
      "Lista para recibir",
    );
    expect(loQueFalta({ status: "RECEIVED" }, true)).toBe("");
  });

  it("pone primero lo que falta terminar, sin mezclar las fechas", () => {
    const lista = (
      ["RECEIVED", "PREPARED", "CANCELLED", "IN_TRANSIT", "DRAFT"] as const
    ).map((status) => ({ status }));
    expect(sinTerminarPrimero(lista).map(({ status }) => status)).toEqual([
      "PREPARED",
      "IN_TRANSIT",
      "DRAFT",
      "RECEIVED",
      "CANCELLED",
    ]);
  });
});

describe("cómo se leen los renglones", () => {
  it("con el lote del que salen, si se conoce", () => {
    const [item] = transfer.items;
    expect(
      productoYLote({ ...item!, productName: "Pañal XG", lotNumber: "A1" }),
    ).toBe("Pañal XG · Lote A1");
    expect(
      productoYLote({
        ...item!,
        productName: "Pañal XG",
        lotNumber: "Sin lote",
      }),
    ).toBe("Pañal XG · Sin lote");
    expect(productoYLote({ ...item!, productName: "Pañal XG" })).toBe(
      "Pañal XG",
    );
  });

  it("siempre en el mismo orden, y el que va en dos lotes es un producto", () => {
    const item = (
      productId: string,
      productName: string,
      lotNumber: string,
    ) => ({
      ...transfer.items[0]!,
      productId,
      productName,
      lotNumber,
    });
    const items = [
      item("b", "Ibuprofeno 600", "L-10"),
      item("a", "Ácido fólico", "A1"),
      item("b", "Ibuprofeno 600", "L-2"),
    ];
    const orden = [items[1], items[2], items[0]];
    expect(enOrden({ items })).toEqual(orden);
    expect(enOrden({ items: [...items].reverse() })).toEqual(orden);
    expect(productosDistintos({ items })).toBe(2);
  });

  it("suma las unidades y las nombra en singular o plural", () => {
    expect(unidadesEnviadas(transfer)).toBe(5);
    expect(enUnidades(1)).toBe("1 unidad");
    expect(enUnidades(1250)).toBe("1.250 unidades");
  });
});
