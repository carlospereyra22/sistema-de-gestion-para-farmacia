import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { VentaDelHistorial } from "./lib/historial-con-pendientes";
import type { ClienteAFacturar } from "./lib/sale-fiscal-options";
import { DetalleDeVenta } from "./venta-detalle";

const nada = () => {};
const base: VentaDelHistorial = {
  id: "c27f01cd-0000-4000-8000-000000000000",
  documentType: "INTERNAL",
  status: "COMPLETED",
  totalMinor: "2128000",
  completedAt: "2026-12-27T13:54:27.000Z",
  items: [
    {
      id: "i1",
      productId: "p1",
      productName: "ACEITE DE RICINO EWE",
      productCode: "7797811099400",
      lotId: "l1",
      quantity: 2,
      unitPriceMinor: "1064000",
      discountMinor: "0",
    },
  ],
  payments: [{ method: "CASH", amountMinor: "2500000" }],
};
const ver = (
  cambios: Partial<VentaDelHistorial> = {},
  permisos: {
    puedeAnular?: boolean;
    puedeDevolver?: boolean;
    puedeDebitar?: boolean;
  } = {},
  cliente?: ClienteAFacturar,
) =>
  renderToStaticMarkup(
    <DetalleDeVenta
      token="t"
      organizationId="o"
      branchId="b"
      sale={{ ...base, ...cambios }}
      cliente={cliente}
      origen="Mostrador"
      producto={() => undefined}
      capabilities={null}
      puedeAnular={permisos.puedeAnular ?? true}
      puedeDevolver={permisos.puedeDevolver ?? true}
      puedeDebitar={permisos.puedeDebitar ?? true}
      puedeFiar
      onVerComprobante={nada}
      onAnular={async () => ""}
      onCreditNote={nada}
      onRetryInvoice={nada}
      onInvoiced={nada}
      onPrint={nada}
      onClose={nada}
    />,
  );

describe("detalle de una venta", () => {
  it("muestra qué se vendió, cómo se cobró y las acciones", () => {
    const html = ver();
    for (const texto of [
      "Venta C27F01CD",
      "Confirmada",
      "Mostrador",
      "Público general",
      "ACEITE DE RICINO EWE",
      "7797811099400",
      "2 unidades",
      "Efectivo",
      "Recibido $ 25.000,00",
      "Vuelto $ 3.720,00",
      "$ 21.280,00",
      "Comprobante interno",
      "Imprimir comprobante",
      "Nota de crédito",
      "Enviar a ARCA",
      "Anular venta",
    ])
      expect(html.replace(/<!-- -->/g, "")).toContain(texto);
  });

  it("con cliente dice quién es, y la factura lleva su letra y su número", () => {
    const html = ver(
      {
        documentType: "INVOICE",
        fiscalDocuments: [
          { status: "AUTHORIZED", point: 3, number: 128, voucherType: 1 },
        ],
      },
      {},
      { id: "c1", name: "Ana Pérez" } as ClienteAFacturar,
    );
    expect(html).toContain("Ana Pérez");
    expect(html).not.toContain("Público general");
    expect(html).toContain("A 00003-00000128");
    expect(html).toContain("Ver / imprimir factura");
  });

  it("cada acción pide su permiso", () => {
    const html = ver({}, { puedeAnular: false, puedeDevolver: false });
    expect(html).not.toContain("Anular venta");
    expect(html).not.toContain("Nota de crédito");
    expect(html).toContain("Imprimir comprobante");
  });

  it("con nota de crédito, el botón la abre y ya no se ofrece anular", () => {
    expect(ver()).not.toContain("Ver nota de crédito");
    const html = ver({ notasCredito: 1 });
    expect(html).toContain("Ver nota de crédito");
    expect(html).not.toContain("Anular venta");
    expect(ver({ notasCredito: 2 })).toContain("Ver 2 notas de crédito");
    // Verla no pide permiso para devolver.
    expect(ver({ notasCredito: 1 }, { puedeDevolver: false })).toContain(
      "Ver nota de crédito",
    );
  });

  it("anulada: sólo se imprime", () => {
    const html = ver({ status: "CANCELLED" });
    expect(html).toContain("Anulada");
    expect(html).toContain("line-through");
    for (const accion of ["Anular venta", "Nota de crédito", "Enviar a ARCA"])
      expect(html).not.toContain(accion);
  });

  it("sin enviar al servidor: avisa y sólo se imprime", () => {
    const html = ver({ porEnviar: true });
    expect(html).toContain("Venta hecha sin conexión");
    for (const accion of ["Anular venta", "Nota de crédito", "Enviar a ARCA"])
      expect(html).not.toContain(accion);
  });

  it("factura rechazada: reintentar es la acción principal", () => {
    const html = ver({
      documentType: "INVOICE",
      fiscalDocuments: [
        { status: "REJECTED", point: 1, number: null, voucherType: 11 },
      ],
    });
    expect(html).toContain("Reintentar facturar");
    expect(html).toContain("Ver la factura rechazada");
    expect(html).not.toContain("Enviar a ARCA");
  });

  it("una nota de débito dice a qué factura se suma (SISTEMA-207)", () => {
    const deLaFactura = {
      documentType: "INVOICE",
      notaDeDebitoDe: { saleId: "v0", factura: "Fact. B 00003-00000128" },
    } as const;
    const html = ver({
      ...deLaFactura,
      fiscalDocuments: [
        { status: "AUTHORIZED", point: 3, number: 1, voucherType: 7 },
      ],
    });
    for (const texto of [
      "Nota de débito C27F01CD",
      "ND B 00003-00000001",
      "Se suma a la Fact. B 00003-00000128",
      "Ver / imprimir nota",
      "Nota de crédito",
      "Anular nota",
    ])
      expect(html).toContain(texto);
    const rechazada = ver({
      ...deLaFactura,
      fiscalDocuments: [
        { status: "REJECTED", point: 3, number: null, voucherType: 7 },
      ],
    });
    expect(rechazada).toContain("Volver a emitir");
    expect(rechazada).toContain("Ver la nota de débito rechazada");
    expect(rechazada).not.toContain("Reintentar facturar");
  });

  it("una factura autorizada ofrece la nota de débito, con permiso", () => {
    const factura = {
      documentType: "INVOICE",
      fiscalDocuments: [
        { status: "AUTHORIZED", point: 3, number: 128, voucherType: 6 },
      ],
    } as const;
    const html = (cambios = {}, puedeDebitar = true) =>
      ver(
        {
          ...factura,
          fiscalDocuments: [...factura.fiscalDocuments],
          ...cambios,
        },
        { puedeDebitar },
      );
    expect(html()).toContain("Nota de débito");
    expect(html({}, false)).not.toContain("Nota de débito");
    expect(html({ notasDebito: 1 })).toContain("Con nota de débito");
    expect(ver({}, { puedeDebitar: false })).not.toContain("Nota de débito");
  });

  it("un comprobante interno también la ofrece, y con ella no se anula", () => {
    expect(ver()).toContain("Nota de débito");
    expect(ver()).not.toContain("Por qué no se puede anular");
    const conNota = ver({ notasDebito: 1 });
    expect(conNota).toContain("Ver nota de débito");
    expect(conNota).toContain("Por qué no se puede anular");
  });

  it("la nota interna dice a qué venta se suma y se imprime como nota", () => {
    const interna = ver({
      notaDeDebitoDe: { saleId: "10f20575-0000-4000-8000-000000000000" },
    });
    for (const texto of [
      "Nota de débito C27F01CD",
      "Nota de débito interna",
      "Se suma a la venta 10F20575",
      "Imprimir nota",
      "Anular nota",
      "Enviar a ARCA",
    ])
      expect(interna).toContain(texto);
    // A una nota no se le hace otra.
    expect(interna).not.toContain("Ver nota de débito");
  });

  it("con oferta muestra el subtotal y lo que ahorró; sin ella, no", () => {
    expect(ver()).not.toContain("Subtotal");
    const html = ver({
      totalMinor: "1064000",
      items: [
        {
          ...base.items[0]!,
          discountMinor: "1064000",
          offerDiscountMinor: "1064000",
        },
      ],
    });
    expect(html).toContain("Subtotal");
    expect(html).toContain("Ahorro por ofertas");
    expect(html).not.toContain(">Descuento<");
  });
});
