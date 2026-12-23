import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { CatalogProduct, StockLot } from "./lib/api";
import {
  AbrirCajaPastilla,
  AbrirEnNuevaDialog,
  SplitBoxesDialog,
} from "./split-boxes-dialog";
import { ReceiptOpenBoxes } from "./purchase-receipt-table";

const lote = {
  id: "l1",
  productId: "x100",
  number: "L1",
  expiresAt: "2027-05-31",
  sellableQuantity: 3,
} as StockLot;

const vinculado = [
  { id: "x10", label: "Buscapina x10", factor: 10 },
  { id: "x20", label: "Buscapina x20", factor: 5 },
  { id: "otro", label: "Buscapina suelta", factor: null },
];
const render = (lots: StockLot[], online = true, targets = vinculado) =>
  renderToStaticMarkup(
    <SplitBoxesDialog
      boxName="Buscapina x100"
      targets={targets}
      lots={lots}
      online={online}
      onSubmit={vi.fn()}
      onClose={vi.fn()}
    />,
  );

it("abre por defecto en el vínculo y muestra el resultado", () => {
  const html = render([lote]);
  expect(html).toContain("Abrir en");
  expect(html).toContain('value="10"');
  expect(html).toContain(
    "1 caja de Buscapina x100 (lote L1, vence 05/2027) → +10 Buscapina x10, mismo lote y vencimiento.",
  );
  expect(html).toContain("Abrir 1 caja");
});

it("mientras viene la presentación vinculada no pide elegirla (SISTEMA-194)", () => {
  const ver = (conVinculo: boolean) =>
    renderToStaticMarkup(
      <SplitBoxesDialog
        boxName="Buscapina x100"
        targets={[]}
        lots={[lote]}
        vinculado={conVinculo}
        online
        onSubmit={vi.fn()}
        onClose={vi.fn()}
      />,
    );
  expect(ver(true)).toContain("aparece-si-tarda");
  expect(ver(false)).not.toContain("aparece-si-tarda");
  expect(ver(false)).toContain("Elegí en qué presentación abrir la caja.");
});

it("avisa cuando no hay cajas para abrir", () => {
  expect(render([])).toContain("No hay cajas para abrir");
});

it("sin conexión deja abrir y avisa que queda en la PC", () => {
  const html = render([lote], false);
  expect(html).toContain("se guarda en la PC");
  expect(
    html.match(/<button[^>]*>(?:(?!<\/button>).)*Abrir 1 caja/)?.[0],
  ).not.toContain('disabled=""');
});

it("en la recepción muestra cuánto suma abrir cajas", () => {
  const props = {
    name: "Buscapina x100",
    index: 0,
    maximum: 3,
    factor: 10,
    targetName: "Buscapina x10",
    onChange: vi.fn(),
  };
  expect(
    renderToStaticMarkup(<ReceiptOpenBoxes {...props} value="" />),
  ).toContain("Cada caja = 10 de Buscapina x10");
  expect(
    renderToStaticMarkup(<ReceiptOpenBoxes {...props} value="2" />),
  ).toContain("+20 Buscapina x10");
  expect(
    renderToStaticMarkup(<ReceiptOpenBoxes {...props} value="5" />),
  ).toContain("Hasta 3");
});

it("con otra presentación sin número pide las unidades por caja", () => {
  const html = render([lote], true, [vinculado[2]!]);
  expect(html).toContain("Indicá cuántas unidades trae cada caja");
});

it("sin vínculo pide elegir la presentación", () => {
  expect(render([lote], true, [])).toContain(
    "Elegí en qué presentación abrir la caja.",
  );
});

it("«Abrir caja» en Ventas dice en qué se abre y es un botón chico (SISTEMA-137)", () => {
  const html = renderToStaticMarkup(
    <AbrirCajaPastilla destino="Actron blíster x10" onClick={vi.fn()} />,
  );
  expect(html).toContain("Abrir caja");
  expect(html).toContain(
    'title="Abrir caja en Actron blíster x10 para venderlo así"',
  );
  // La letra va en el span (la del botón la pisa `font: inherit`).
  expect(html).toMatch(/<span class="[^"]*text-xs[^"]*">Abrir caja<\/span>/);
});

const actron = {
  id: "x100",
  name: "ACTRON",
  presentation: "cáps.gelat.blanda x 20",
  saleUnit: "BOX",
  prices: [{ amountMinor: "800000" }],
} as CatalogProduct;
const nueva = (props: { online?: boolean; existente?: boolean } = {}) =>
  renderToStaticMarkup(
    <AbrirEnNuevaDialog
      token="t"
      organizationId="o"
      branchId="b"
      product={actron}
      stock={[lote]}
      online={props.online ?? true}
      onUsarExistente={props.existente ? vi.fn() : undefined}
      onDone={vi.fn()}
      onClose={vi.fn()}
    />,
  );

it("caja sin vínculo: propone el blíster con el precio repartido y recargo (SISTEMA-137)", () => {
  const html = nueva();
  expect(html).toContain('value="blíster x 10"');
  expect(html).toContain('value="2"');
  // Caja $ 8.000 ÷ 2, sin recargo todavía; el recargo va en % o en $.
  expect(html).toMatch(/Caja \$\s8\.000,00 ÷ 2 = \$\s4\.000,00/);
  expect(html).toContain("Recargo por vender suelto");
  expect(html).toContain("precio a mano");
  expect(html).toContain("+2");
  expect(html).toContain("Crear y abrir");
  expect(html).not.toContain("Ya la tengo cargada");
  expect(
    html.match(/<button[^>]*>(?:(?!<\/button>).)*Crear y abrir/)?.[0],
  ).not.toContain('disabled=""');
});

it("caja sin vínculo: sin conexión no deja crear y ofrece la cargada", () => {
  const html = nueva({ online: false, existente: true });
  expect(html).toContain("Sin conexión no se puede crear");
  expect(html).toContain("Ya la tengo cargada");
  expect(
    html.match(/<button[^>]*>(?:(?!<\/button>).)*Crear y abrir/)?.[0],
  ).toContain('disabled=""');
});
