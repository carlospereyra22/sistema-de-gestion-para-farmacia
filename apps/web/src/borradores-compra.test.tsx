import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { BorradoresCompra } from "./borradores-compra";
import type { BorradorCompra } from "./lib/borradores-compra";

const borrador: BorradorCompra = {
  id: "b1",
  operationId: "op1",
  supplierId: "p1",
  supplierName: "Droguería del Sur",
  content: {
    mode: "order",
    supplierId: "p1",
    reference: "Pedido lunes",
    notes: "",
    orderedAt: "",
    lines: [{ productId: "x", quantity: "3", cost: "100" }],
  },
  createdAt: "2026-12-10T12:00:00.000Z",
  updatedAt: "2026-12-10T12:00:00.000Z",
  expiresAt: "2026-12-17T12:00:00.000Z",
};

const render = (borradores: BorradorCompra[]) =>
  renderToStaticMarkup(
    <BorradoresCompra
      borradores={borradores}
      ocupado={false}
      ahora={new Date("2026-12-10T12:00:00.000Z")}
      onContinuar={() => undefined}
      onDescartar={() => undefined}
    />,
  );

it("sin borradores no muestra nada", () => {
  expect(render([])).toBe("");
});

it("muestra cada borrador con su proveedor, productos y vencimiento", () => {
  const html = render([borrador]);
  expect(html).toContain("Borradores (1)");
  expect(html).toContain("Droguería del Sur");
  expect(html).toContain("Pedido lunes");
  expect(html).toContain("1 producto");
  expect(html).toContain("Vence en 7 días");
  expect(html).toContain(
    'aria-label="Continuar borrador de Droguería del Sur"',
  );
  expect(html).toContain(
    'aria-label="Descartar borrador de Droguería del Sur"',
  );
});

it("un borrador sin proveedor se lee igual", () => {
  const html = render([
    {
      ...borrador,
      supplierId: null,
      supplierName: null,
      content: { ...borrador.content, supplierId: "", reference: "" },
    },
  ]);
  expect(html).toContain("Sin proveedor");
});

it("con muchos borradores muestra los 3 más recientes y ofrece ver todos", () => {
  const muchos = Array.from({ length: 5 }, (_, i) => ({
    ...borrador,
    id: `b${i}`,
    supplierName: `Proveedor ${i}`,
  }));
  const html = render(muchos);
  expect(html).toContain("Borradores (5)");
  expect(html).toContain("Proveedor 2");
  expect(html).not.toContain("Proveedor 3");
  expect(html).toContain("Ver todos (");
});
