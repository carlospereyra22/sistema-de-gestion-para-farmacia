import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { CatalogProduct } from "./lib/api";
import { previewPurchaseExcel } from "./lib/purchase-excel";
import {
  invoiceMapping,
  invoiceSheet,
  parseInvoiceLines,
} from "./lib/purchase-invoice-pdf";
import {
  PurchaseExcelImport,
  PurchaseExcelReview,
} from "./purchase-excel-import";

const products = [
  {
    id: "uvasal",
    name: "Uvasal",
    active: true,
    barcodes: [{ code: "7790001000011" }],
  },
] as unknown as CatalogProduct[];
const data = [
  ["Código", "Descripción", "Cantidad", "Precio unitario"],
  ["7790001000011", "UVASAL", 2, 1200],
  ["", "UVASAL NARANJA X 10", 1, 1100],
];
const mapping = { code: 0, name: 1, quantity: 2, cost: 3 };
const noop = () => undefined;

describe("PurchaseExcelImport", () => {
  it("muestra el botón y acepta Excel, PDF y fotos de facturas", () => {
    const html = renderToStaticMarkup(
      <PurchaseExcelImport
        products={products}
        existingLines={[]}
        onImport={noop}
        onError={noop}
      />,
    );
    expect(html).toContain("Importar archivo");
    expect(html).toContain(
      'aria-label="Excel, factura PDF o foto de la factura"',
    );
    expect(html).toContain('accept=".xlsx,.pdf,.jpg,.jpeg,.png,.webp');
  });
});

describe("PurchaseExcelReview con producto inexistente", () => {
  it("ofrece crear el producto sólo en los renglones sin vincular", () => {
    const rows = previewPurchaseExcel(data, 0, mapping, products);
    const html = renderToStaticMarkup(
      <PurchaseExcelReview
        fileName="pedido.xlsx"
        sheetNames={["Pedido"]}
        sheetIndex={0}
        sheetData={data}
        headerRow={0}
        mapping={mapping}
        rows={rows}
        products={products}
        existingLines={[]}
        selected={new Set([2])}
        assigned={{}}
        onSheet={noop}
        onMapping={noop}
        onToggle={noop}
        onAssign={noop}
        onCreateProduct={() => Promise.resolve()}
        onCancel={noop}
        onConfirm={noop}
      />,
    );
    expect(html).toContain('aria-label="Crear producto UVASAL NARANJA X 10"');
    expect(html).not.toContain('aria-label="Crear producto UVASAL"');
  });
});

describe("PurchaseExcelReview mientras contesta el servidor (SISTEMA-194)", () => {
  const revision = (reconociendo: boolean) =>
    renderToStaticMarkup(
      <PurchaseExcelReview
        fileName="pedido.xlsx"
        sheetNames={["Pedido"]}
        sheetIndex={0}
        sheetData={data}
        headerRow={0}
        mapping={mapping}
        rows={previewPurchaseExcel(
          [...data, ["7790001000028", "OTRO QUE NO ESTÁ", 1, 900]],
          0,
          mapping,
          products,
        )}
        products={products}
        existingLines={[]}
        selected={new Set()}
        assigned={{}}
        reconociendo={reconociendo}
        onSheet={noop}
        onMapping={noop}
        onToggle={noop}
        onAssign={noop}
        onCreateProduct={() => Promise.resolve()}
        onCreateProducts={() => Promise.resolve({ created: [], failed: [] })}
        onCancel={noop}
        onConfirm={noop}
      />,
    );

  it("no dice que falta un producto ni ofrece crearlo: lo duplicaría", () => {
    const html = revision(true);
    expect(html).toContain("Buscando en tu catálogo…");
    expect(html).not.toContain("y agregar todo");
    expect(html).toContain(
      '>…</dd><dt class="text-slate-600">para revisar</dt>',
    );
    // El que ya se reconoció se ve reconocido.
    expect(html).toContain("Por código");
  });

  it("con la respuesta, lo que falta se puede crear", () => {
    const html = revision(false);
    expect(html).not.toContain("Buscando en tu catálogo…");
    expect(html).toContain("y agregar todo");
  });
});

describe("PurchaseExcelReview de una factura PDF", () => {
  it("muestra renglones y unidades, sin elegir columnas", () => {
    const sheet = invoiceSheet(
      parseInvoiceLines([
        "7795371459115 DICLOGESIC PLUS B12 COM.RE X10 3 13.000,00 48,30 25,00 6.724,14 20.172,42",
        "3664798065213 BUSCAPINA DUO COM.RE X10X10 BLISTER 5 112.780,00 40,00 13,00 67.668,00 338.340,00",
      ]),
    );
    const html = renderToStaticMarkup(
      <PurchaseExcelReview
        source="pdf"
        fileName="FC-A-3146-00044507.pdf"
        sheetNames={["Factura"]}
        sheetIndex={0}
        sheetData={sheet}
        headerRow={-1}
        mapping={invoiceMapping}
        rows={previewPurchaseExcel(sheet, -1, invoiceMapping, products)}
        products={products}
        existingLines={[]}
        selected={new Set()}
        assigned={{}}
        onSheet={noop}
        onMapping={noop}
        onToggle={noop}
        onAssign={noop}
        onCancel={noop}
        onConfirm={noop}
      />,
    );
    expect(html).toContain("Revisar factura");
    // Las cifras del encabezado (SISTEMA-158).
    expect(html).toContain('>2</dd><dt class="text-slate-600">renglones</dt>');
    expect(html).toContain('>8</dd><dt class="text-slate-600">unidades</dt>');
    expect(html).toContain(
      '>2</dd><dt class="text-slate-600">para revisar</dt>',
    );
    expect(html).toContain("Producto en la factura");
    expect(html).toMatch(/\$\s6\.724,14/);
    // Una factura PDF no tiene columnas: ni franja ni selectores.
    expect(html).not.toContain("Columnas reconocidas");
    expect(html).not.toContain("Sin usar");
    // SISTEMA-157: cada renglón se puede quitar (una bonificación, un flete).
    expect(html).toContain(
      'aria-label="Quitar renglón 1 (DICLOGESIC PLUS B12 COM.RE X10)"',
    );
    expect(html).toContain('title="No cargar este renglón"');
  });
});

describe("PurchaseExcelReview", () => {
  it("muestra filas asociadas y pide vincular las que no encontró", () => {
    const rows = previewPurchaseExcel(data, 0, mapping, products);
    const html = renderToStaticMarkup(
      <PurchaseExcelReview
        fileName="pedido-drogueria.xlsx"
        sheetNames={["Pedido"]}
        sheetIndex={0}
        sheetData={data}
        headerRow={0}
        mapping={mapping}
        rows={rows}
        products={products}
        existingLines={[]}
        selected={new Set([2])}
        assigned={{}}
        onSheet={noop}
        onMapping={noop}
        onToggle={noop}
        onAssign={noop}
        onCancel={noop}
        onConfirm={noop}
      />,
    );
    expect(html).toContain("pedido-drogueria.xlsx");
    expect(html).toContain('>2</dd><dt class="text-slate-600">filas</dt>');
    expect(html).toContain(
      '>1</dd><dt class="text-slate-600">para revisar</dt>',
    );
    expect(html).toContain("Por código");
    expect(html).toContain("Elegí un producto");
    expect(html).toContain("Vincular");
    // Las columnas se ven reconocidas, sin selectores (SISTEMA-163).
    expect(html).toContain("Columnas reconocidas");
    expect(html).toContain("Agregar 1 producto al pedido");
  });

  it("en lo ya cargado muestra el precio al que se vende hoy (SISTEMA-159)", () => {
    const conPrecio = [
      { ...products[0], prices: [{ amountMinor: "1250050" }] },
    ] as CatalogProduct[];
    const html = renderToStaticMarkup(
      <PurchaseExcelReview
        fileName="pedido-drogueria.xlsx"
        sheetNames={["Pedido"]}
        sheetIndex={0}
        sheetData={data}
        headerRow={0}
        mapping={mapping}
        rows={previewPurchaseExcel(data, 0, mapping, conPrecio)}
        products={conPrecio}
        existingLines={[]}
        selected={new Set([2])}
        assigned={{}}
        onSheet={noop}
        onMapping={noop}
        onToggle={noop}
        onAssign={noop}
        onCancel={noop}
        onConfirm={noop}
      />,
    );
    expect(html).toMatch(/\$\s12\.500,50/);
    expect(html).toContain("Precio actual");
  });
});

describe("sugerencia de la base de medicamentos (SISTEMA-157)", () => {
  it("muestra el medicamento de la base con su PVP para cambiarlo y crearlo", () => {
    const sheet = invoiceSheet(
      parseInvoiceLines([
        "7795371459115 DICLOGESIC PLUS B12 COM.RE X10 3 13.000,00 48,30 25,00 6.724,14 20.172,42",
      ]),
    );
    const rows = previewPurchaseExcel(sheet, -1, invoiceMapping, products);
    const html = renderToStaticMarkup(
      <PurchaseExcelReview
        source="foto"
        fileName="factura.png"
        sheetNames={["Factura"]}
        sheetIndex={0}
        sheetData={sheet}
        headerRow={-1}
        mapping={invoiceMapping}
        rows={rows}
        products={products}
        existingLines={[]}
        selected={new Set()}
        assigned={{}}
        enLaBase={{
          [rows[0]!.rowNumber]: {
            rowNumber: rows[0]!.rowNumber,
            como: "reglas",
            referencia: {
              source: "official",
              name: "SUPER-O 36",
              presentation: "5 mg comp.rec.x 30",
              laboratory: "Biotenk",
              activeIngredient: "",
              barcode: "7796363003798",
              troquel: "",
              priceMinor: 9201300,
              pamiPriceMinor: null,
              updatedAt: null,
              saleType: "",
            },
          },
        }}
        onSheet={noop}
        onMapping={noop}
        onToggle={noop}
        onAssign={noop}
        onCreateProducts={() => Promise.reject(new Error("x"))}
        onCancel={noop}
        onConfirm={noop}
      />,
    );
    expect(html).toContain("SUPER-O 36 5 mg comp.rec.x 30</strong>");
    expect(html).toContain("Sugerido de la base");
    expect(html).toContain("Biotenk");
    expect(html).toContain('value="92013,00"');
    expect(html).toContain("Crear y vincular");
    expect(html).toContain("En la base: revisalo");
  });
});

describe("precio para crear a mano (SISTEMA-157)", () => {
  it("el renglón sin código de barras ni base pide el precio de venta", () => {
    const sheet = invoiceSheet(
      parseInvoiceLines([
        "7795371459115 DICLOGESIC PLUS B12 COM.RE X10 3 13.000,00 48,30 25,00 6.724,14 20.172,42",
      ]),
    );
    const rows = previewPurchaseExcel(sheet, -1, invoiceMapping, products).map(
      (r) => ({ ...r, code: "0103929" }),
    );
    const html = renderToStaticMarkup(
      <PurchaseExcelReview
        source="foto"
        fileName="factura.png"
        sheetNames={["Factura"]}
        sheetIndex={0}
        sheetData={sheet}
        headerRow={-1}
        mapping={invoiceMapping}
        rows={rows}
        products={products}
        existingLines={[]}
        selected={new Set()}
        assigned={{}}
        onSheet={noop}
        onMapping={noop}
        onToggle={noop}
        onAssign={noop}
        onCreateProducts={() => Promise.reject(new Error("x"))}
        onCancel={noop}
        onConfirm={noop}
      />,
    );
    expect(html).toContain(
      `aria-label="Precio de venta para crear el renglón ${rows[0]!.rowNumber}"`,
    );
    expect(html).toContain("Vinculalo o poné el precio");
    // Sin precio todavía no se puede crear de una.
    expect(html).not.toContain("agregar todo");
  });
});

describe("crear y agregar todo", () => {
  const review = (onCreateProducts?: () => Promise<never>) =>
    renderToStaticMarkup(
      <PurchaseExcelReview
        fileName="pedido.xlsx"
        sheetNames={["Hoja"]}
        sheetIndex={0}
        sheetData={data}
        headerRow={0}
        mapping={mapping}
        rows={previewPurchaseExcel(data, 0, mapping, products).map((r) =>
          // Con código de barras se crea desde la base sin pedir precio.
          r.code ? r : { ...r, code: "7790001000028" },
        )}
        products={products}
        existingLines={[]}
        selected={new Set()}
        assigned={{}}
        onSheet={noop}
        onMapping={noop}
        onToggle={noop}
        onAssign={noop}
        onCreateProducts={onCreateProducts}
        onCancel={noop}
        onConfirm={noop}
      />,
    );

  it("ofrece crear los renglones sin producto", () => {
    expect(review(() => Promise.reject(new Error("x")))).toContain(
      "agregar todo",
    );
  });

  it("sin la acción no aparece", () => {
    expect(review()).not.toContain("agregar todo");
  });
});

describe("PurchaseExcelReview con lo reconocido en el servidor (SISTEMA-137)", () => {
  const catalogo = [
    ...products,
    {
      id: "ibu",
      name: "Ibuprofeno 400 mg x 20 comp",
      active: true,
      barcodes: [],
    },
  ] as unknown as CatalogProduct[];
  const hoja = [
    ["Código", "Descripción", "Cantidad", "Precio unitario"],
    ["", "IBUPROF 400 X20 COMP BAGO", 3, 500],
    ["", "UVASAL LIMON", 1, 1100],
  ];
  const render = (
    reconocidos: Parameters<typeof PurchaseExcelReview>[0]["reconocidos"],
  ) =>
    renderToStaticMarkup(
      <PurchaseExcelReview
        fileName="pedido.xlsx"
        sheetNames={["Hoja 1"]}
        sheetIndex={0}
        sheetData={hoja}
        headerRow={0}
        mapping={mapping}
        rows={previewPurchaseExcel(hoja, 0, mapping, catalogo)}
        products={catalogo}
        existingLines={[]}
        selected={new Set([2])}
        assigned={{}}
        reconocidos={reconocidos}
        onSheet={noop}
        onMapping={noop}
        onToggle={noop}
        onAssign={noop}
        onCancel={noop}
        onConfirm={noop}
      />,
    );

  it("una sugerencia se muestra para confirmar y no se agrega sola", () => {
    const html = render({
      2: { rowNumber: 2, estado: "sugerido", productId: "ibu", como: "nombre" },
    });
    // Como la sugerencia de la base: recuadro y acciones aparte (SISTEMA-160).
    expect(html).toContain("Ya cargado: ¿es este?");
    expect(html).toMatch(/<strong[^>]*>Ibuprofeno 400 mg x 20 comp<\/strong>/);
    expect(html).toContain(
      'aria-label="Aceptar Ibuprofeno 400 mg x 20 comp para el renglón 2"',
    );
    expect(html).toContain("Sugerido: revisalo");
    expect(html).toContain("Aceptar 1 sugerencia");
    expect(html).toContain("Agregar 0 productos al pedido");
  });

  it("una sugerencia de la IA se marca como tal y tampoco se agrega sola (SISTEMA-137)", () => {
    const html = render({
      2: { rowNumber: 2, estado: "sugerido", productId: "ibu", como: "ia" },
    });
    expect(html).toContain("Ya cargado, sugerido con IA");
    expect(html).toMatch(/<strong[^>]*>Ibuprofeno 400 mg x 20 comp<\/strong>/);
    expect(html).toContain("Sugerido por IA: revisalo");
    expect(html).toContain("Agregar 0 productos al pedido");
  });

  it("lo vinculado en el servidor cuenta como elegido", () => {
    const html = render({
      2: {
        rowNumber: 2,
        estado: "vinculado",
        productId: "ibu",
        como: "proveedor",
      },
      3: { rowNumber: 3, estado: "varios", productId: null, como: "nombre" },
    });
    expect(html).toContain("Aprendido del proveedor");
    expect(html).toContain("Hay varios parecidos: elegí cuál");
    expect(html).toContain("Agregar 1 producto al pedido");
    expect(html).not.toContain("sugerencia");
  });
});

describe("PurchaseExcelReview de la foto de una factura (SISTEMA-137)", () => {
  const lineas = [
    { code: "", name: "UVASAL LIMON", quantity: 2, cost: 1100, text: "" },
  ];
  const hoja = invoiceSheet(lineas);
  const render = (source: "pdf" | "foto") =>
    renderToStaticMarkup(
      <PurchaseExcelReview
        source={source}
        fileName="factura.jpg"
        sheetNames={["Factura"]}
        sheetIndex={0}
        sheetData={hoja}
        headerRow={-1}
        mapping={invoiceMapping}
        rows={previewPurchaseExcel(hoja, -1, invoiceMapping, products)}
        products={products}
        existingLines={[]}
        selected={new Set()}
        assigned={{}}
        onSheet={noop}
        onMapping={noop}
        onToggle={noop}
        onAssign={noop}
        onCancel={noop}
        onConfirm={noop}
      />,
    );

  it("se revisa como una factura y avisa que la leyó una IA", () => {
    const html = render("foto");
    expect(html).toContain("Revisar factura");
    expect(html).toContain("Leído con IA de una foto");
  });

  it("una factura PDF no lleva el aviso de la IA", () => {
    expect(render("pdf")).not.toContain("Leído con IA");
  });
});

describe("columnas del Excel reconocidas solas (SISTEMA-163)", () => {
  it("muestra qué columna tomó de cada dato y no pide elegirlas", () => {
    const html = renderToStaticMarkup(
      <PurchaseExcelReview
        fileName="pedido.xlsx"
        sheetNames={["Pedido"]}
        sheetIndex={0}
        sheetData={data}
        headerRow={0}
        mapping={mapping}
        rows={previewPurchaseExcel(data, 0, mapping, products)}
        products={products}
        existingLines={[]}
        selected={new Set()}
        assigned={{}}
        onSheet={noop}
        onMapping={noop}
        onToggle={noop}
        onAssign={noop}
        onCreateProduct={() => Promise.resolve()}
        onCancel={noop}
        onConfirm={noop}
      />,
    );
    expect(html).toContain("Columnas reconocidas");
    expect(html).toContain("Corregir");
    expect(html).not.toContain("Sin usar");
  });

  it("si falta la cantidad, muestra para elegirla", () => {
    const html = renderToStaticMarkup(
      <PurchaseExcelReview
        fileName="pedido.xlsx"
        sheetNames={["Pedido"]}
        sheetIndex={0}
        sheetData={data}
        headerRow={0}
        mapping={{ ...mapping, quantity: null }}
        rows={[]}
        products={products}
        existingLines={[]}
        selected={new Set()}
        assigned={{}}
        onSheet={noop}
        onMapping={noop}
        onToggle={noop}
        onAssign={noop}
        onCreateProduct={() => Promise.resolve()}
        onCancel={noop}
        onConfirm={noop}
      />,
    );
    expect(html).toContain("Faltan columnas por reconocer");
    expect(html).toContain("Cantidad");
  });
});
