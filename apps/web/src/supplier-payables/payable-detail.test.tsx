import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { CreditNote, Invoice } from "./api";
import {
  explicacionDelDescuento,
  notaInicial,
  saldoDescontandoEsperadas,
} from "./credit-note-rules";
import { PayableDetail } from "./payable-detail";

/** Compra de 10 ACTRON a $300: llegaron 5, se canceló el resto. */
function deuda(extra: Partial<Invoice> = {}): Invoice {
  return {
    id: "d1",
    branchId: "b",
    supplierId: "s",
    supplierName: "Droguería del Sur",
    purchaseId: "c1",
    purchaseReference: "2133",
    purchaseEstimatedMinor: "150000",
    differenceMinor: "150000",
    receiptId: "r1",
    documentType: "FACTURA_A",
    pointOfSale: "0003",
    documentNumber: "00001245",
    issuedOn: "2026-12-16",
    amountMinor: "300000",
    balanceMinor: "300000",
    paidMinor: "0",
    paymentStatus: "PENDING",
    payments: [],
    reference: null,
    notes: null,
    createdAt: "2026-12-16T15:00:00.000Z",
    createdByName: "Carlos",
    dues: [
      {
        id: "v1",
        sequence: 1,
        dueOn: "2027-01-16",
        amountMinor: "300000",
        balanceMinor: "300000",
      },
    ],
    overdueMinor: "0",
    todayMinor: "0",
    next7Minor: "0",
    next30Minor: "0",
    nextDueOn: "2027-01-16",
    dueStatus: "UPCOMING",
    creditNotes: [],
    creditedMinor: "0",
    expectedCreditMinor: "0",
    productos: [
      {
        productId: "p1",
        name: "ACTRON",
        presentation: "x 10",
        imageUpdatedAt: null,
        orderedQuantity: 10,
        quantity: 5,
        cancelledQuantity: 5,
        unitCostMinor: "30000",
        totalMinor: "150000",
      },
    ],
    faltantes: {
      totalMinor: "150000",
      receivedValueMinor: "150000",
      incluidosEnLaDeuda: true,
      nota: null,
      items: [
        {
          productId: "p1",
          name: "ACTRON",
          presentation: "x 10",
          imageUpdatedAt: null,
          quantity: 5,
          unitCostMinor: "30000",
          totalMinor: "150000",
        },
      ],
    },
    ...extra,
  };
}

const ver = (detail: Invoice, canManage = true) =>
  renderToStaticMarkup(
    <PayableDetail
      detail={detail}
      scope={{ token: "t", organizationId: "o", branchId: "b" }}
      branchName="Casa Central"
      canPay
      canManage={canManage}
      pagoGuardado={false}
      porEnviar={null}
      onPay={() => undefined}
      onVoidPayment={() => undefined}
      onCreditNote={() => undefined}
      onCreditNoteArrived={() => undefined}
      onVoidCreditNote={() => undefined}
      onPurchase={() => undefined}
    />,
  );

describe("detalle de la deuda con proveedor (SISTEMA-163)", () => {
  it("muestra lo facturado, los productos y pregunta por la nota de los faltantes", () => {
    const html = ver(deuda());
    for (const texto of [
      "Facturado",
      "Notas de crédito",
      "Saldo",
      "ACTRON",
      "Productos de esta entrega",
      "Faltaron 5 unidades",
      "¿El proveedor te hizo la nota de crédito?",
      "Todavía no, la espero",
      "Sí, cargarla",
    ])
      expect(html).toContain(texto);
  });

  it("sin permiso para cargar, informa pero no ofrece botones", () => {
    const html = ver(deuda(), false);
    expect(html).toContain("Faltaron 5 unidades");
    expect(html).not.toContain("Sí, cargarla");
  });

  it("con la nota esperada, ofrece cargarla cuando llegue y muestra el saldo neto", () => {
    const nota: CreditNote = {
      id: "n1",
      status: "EXPECTED",
      reason: "MISSING",
      appliesToBalance: true,
      amountMinor: "150000",
      pointOfSale: null,
      documentNumber: null,
      issuedOn: null,
      notes: null,
      createdByName: "Carlos",
      createdAt: "2026-12-17T10:00:00.000Z",
      receivedAt: null,
      receivedByName: null,
      voidedAt: null,
      voidedByName: null,
      voidReason: null,
      items: [],
    };
    const detail = deuda({
      creditNotes: [nota],
      expectedCreditMinor: "150000",
      faltantes: {
        ...deuda().faltantes!,
        nota: { id: "n1", status: "EXPECTED", invoiceId: "d1" },
      },
    });
    const html = ver(detail);
    expect(html).toContain("Ya llegó: cargarla");
    expect(html).toContain("Esperando que llegue");
    expect(saldoDescontandoEsperadas(detail)).toBe(150000n);
  });

  it("la nota arranca por los faltantes y no los descuenta dos veces", () => {
    const completa = notaInicial(deuda());
    expect(completa).toMatchObject({
      reason: "MISSING",
      amountMinor: "150000",
      appliesToBalance: true,
    });
    expect(completa.items).toEqual([
      {
        productId: "p1",
        productName: "ACTRON x 10",
        quantity: 5,
        unitCostMinor: "30000",
      },
    ]);
    // La deuda se cargó sólo por lo recibido: la nota no baja el saldo.
    const soloRecibido = deuda({
      faltantes: { ...deuda().faltantes!, incluidosEnLaDeuda: false },
    });
    expect(notaInicial(soloRecibido).appliesToBalance).toBe(false);
    expect(explicacionDelDescuento(soloRecibido, "MISSING", true)).toContain(
      "dos veces",
    );
    // Sin faltantes, arranca vacía por devolución.
    expect(notaInicial(deuda({ faltantes: null }))).toMatchObject({
      reason: "RETURN",
      amountMinor: "",
    });
  });
});
