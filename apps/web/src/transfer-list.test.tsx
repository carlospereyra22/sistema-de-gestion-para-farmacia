import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { BranchListItem, CatalogProduct, Transfer } from "./lib/api";
import { TransferList } from "./transfer-list";

const branches = [
  { id: "source", name: "Casa Central", active: true },
  { id: "destination", name: "Prueba", active: true },
] as BranchListItem[];
const products = [
  { id: "product", name: "ACTRON 400 x20 RÁPIDA ACCIÓN" },
] as CatalogProduct[];
const transfer = {
  id: "transfer",
  status: "IN_TRANSIT",
  sourceBranchId: "source",
  destinationBranchId: "destination",
  createdAt: "2026-11-02T12:00:00.000Z",
  items: [{ id: "item", productId: "product", lotId: "lot", quantity: 1 }],
} as Transfer;

type Opciones = Partial<ComponentProps<typeof TransferList>>;
const lista = (transfers: Transfer[], opciones: Opciones = {}) =>
  renderToStaticMarkup(
    <TransferList
      transfers={transfers}
      branchId="source"
      branches={branches}
      products={products}
      busyId={null}
      onAdvance={() => undefined}
      onCancel={() => undefined}
      {...opciones}
    />,
  );
const dibujar = (cambios: Partial<Transfer> = {}, branchId = "source") =>
  lista([{ ...transfer, ...cambios }], { branchId });
/** El botón de avanzar lleva ícono y texto; el de cancelar, sólo texto. */
const BOTON_DE_CANCELAR = 'aria-label="Cancelar la transferencia';

describe("TransferList", () => {
  it("muestra los borradores sin permitir despacharlos ni recibirlos", () => {
    const html = dibujar({ status: "DRAFT" });
    expect(html).toContain("Borrador");
    expect(html).not.toContain("Despachar");
    expect(html).not.toContain("Recibir");
  });

  it("usa el nombre que manda el servidor aunque la PC no tenga el catálogo (SISTEMA-180)", () => {
    const html = lista(
      [
        {
          ...transfer,
          items: [{ ...transfer.items[0]!, productName: "Ibuprofeno 400" }],
        },
      ],
      { products: [] },
    );
    expect(html).toContain("Ibuprofeno 400");
    expect(html).not.toContain("Producto del catálogo");
  });

  it("dice con quién es, qué lleva y qué falta, visto de cada lado", () => {
    const destino = dibujar({}, "destination");
    expect(destino).toContain("Casa Central");
    expect(destino).toContain("Prueba");
    expect(destino).toContain("ACTRON 400 x20 RÁPIDA ACCIÓN");
    expect(destino).toContain("En tránsito");
    expect(destino).toContain("Recibir");

    const origen = dibujar();
    expect(origen).toContain("Falta que la reciban");
    expect(origen).not.toContain("Recibir");
  });

  it("con varios productos muestra el primero, cuántos más y el total", () => {
    const html = dibujar({
      items: [2, 3, 5].map((quantity, indice) => ({
        ...transfer.items[0]!,
        id: `i${indice}`,
        productId: `p${indice}`,
        productName: `Producto ${indice + 1}`,
        quantity,
      })),
    });
    expect(html).toContain("Producto 1");
    expect(html).toContain("y 2 más · 10 un.");
    // El resto, al desplegarla.
    expect(html).not.toContain("Producto 2");
  });

  it("marca lo hecho sin conexión como por enviar y no ofrece recibirla otra vez", () => {
    const html = dibujar(
      { status: "RECEIVED", porEnviar: true },
      "destination",
    );
    expect(html).toContain("Por enviar");
    expect(html).toContain("Recibida");
    expect(html).not.toContain("Recibir");
  });

  it("pone primero lo que falta terminar", () => {
    const html = lista([
      { ...transfer, id: "a", status: "RECEIVED" },
      { ...transfer, id: "b", status: "PREPARED" },
    ]);
    expect(html).toContain(">Recibida<");
    expect(html.indexOf(">Preparada<")).toBeLessThan(
      html.indexOf(">Recibida<"),
    );
  });
});

it("ofrece armar una nueva o seguir la que quedó, y con el módulo apagado no", () => {
  expect(lista([], { onNueva: () => undefined, sinTerminar: 2 })).toContain(
    "Seguir la que dejaste (2)",
  );
  expect(lista([], { onNueva: () => undefined })).toContain(
    "Nueva transferencia",
  );
  expect(lista([])).not.toContain("<button");
});

describe("TransferList entre empresas (SISTEMA-203)", () => {
  const entreEmpresas = {
    origen: { empresaId: "a", empresa: "Farmacia Sol", sucursal: "Central" },
    destino: { empresaId: "b", empresa: "Pañalera Luna", sucursal: "Norte" },
    mismoCuit: null,
  };

  it("nombra la otra empresa y su sucursal, no la propia", () => {
    const sale = dibujar({ entreEmpresas });
    expect(sale).toContain("Pañalera Luna · Norte");
    expect(sale).toContain("Central");
    expect(sale).not.toContain("Farmacia Sol");
    const llega = dibujar({ entreEmpresas }, "destination");
    expect(llega).toContain("Farmacia Sol · Central");
    expect(llega).not.toContain("Pañalera Luna");
  });

  it("cancela sólo quien envía y mientras no se recibió", () => {
    expect(dibujar({ status: "PREPARED" })).toContain(BOTON_DE_CANCELAR);
    expect(dibujar({ status: "IN_TRANSIT" })).toContain(BOTON_DE_CANCELAR);
    for (const status of ["DRAFT", "RECEIVED", "CANCELLED"] as const)
      expect(dibujar({ status })).not.toContain(BOTON_DE_CANCELAR);
    expect(dibujar({ status: "IN_TRANSIT" }, "destination")).not.toContain(
      BOTON_DE_CANCELAR,
    );
  });

  it("lo hecho sin conexión se cancela recién cuando ya se envió", () => {
    expect(dibujar({ status: "PREPARED", porEnviar: true })).not.toContain(
      BOTON_DE_CANCELAR,
    );
  });
});

describe("TransferList con muchas transferencias", () => {
  it("muestra 8 por página, compactas, y el paginador", () => {
    const html = lista(
      Array.from({ length: 10 }, (_, indice) => ({
        ...transfer,
        id: `t${indice}`,
      })),
    );
    expect(html.match(/<article/g)).toHaveLength(8);
    // Los productos arrancan plegados, con un resumen.
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("<li");
    expect(html).toContain("Páginas de transferencias");
    expect(html).toContain("10 transferencias · 8 por página");
  });

  it("con pocas no muestra paginador", () => {
    expect(dibujar()).not.toContain("Páginas de transferencias");
  });
});
