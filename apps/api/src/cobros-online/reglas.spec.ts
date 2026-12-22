import type { OrdenMp } from "../mercado-pago/reglas";
import { transicion } from "./cobros-online.service";
import {
  centavosDeNumero,
  cobraDespuesDeConfirmar,
  datosDeOrdenOnline,
  estadoDeOrdenOnline,
  estadoDePago,
  motivoDeRechazo,
  motivoParaElCliente,
  ordenCoincide,
  pagoCoincide,
  pagoQueManda,
  resumirCuotas,
  sinInteres,
  tasasDeEtiquetas,
  venceElPago,
} from "./reglas";

const intento = {
  id: "7b0f7a4e-0000-4000-8000-000000000001",
  amountMinor: 12_000_000n,
  providerAccount: "3922598890",
};

/** Orden online como la devolvió Mercado Pago con la cuenta de prueba (20/12/2026). */
const ordenPagadaEnCuotas: OrdenMp = {
  id: "ORDTST01",
  status: "processed",
  status_detail: "accredited",
  external_reference: intento.id,
  total_amount: "120000.00",
  total_paid_amount: "138000.00",
  currency: "ARS",
  transactions: {
    payments: [
      {
        id: "PAY01",
        amount: "120000.00",
        paid_amount: "138000.00",
        status: "processed",
        payment_method: {
          id: "visa",
          type: "credit_card",
          installments: 6,
          installment_amount: "23000.00",
        },
      },
    ],
  },
};

describe("estado de una orden online", () => {
  it("lee los estados comprobados contra Mercado Pago", () => {
    expect(estadoDeOrdenOnline(ordenPagadaEnCuotas)).toBe("PAGADO");
    expect(
      estadoDeOrdenOnline({
        id: "x",
        status: "action_required",
        status_detail: "pending_challenge",
      }),
    ).toBe("VALIDANDO");
    expect(estadoDeOrdenOnline({ id: "x", status: "failed" })).toBe(
      "RECHAZADO",
    );
    expect(
      estadoDeOrdenOnline({
        id: "x",
        status: "canceled",
        status_detail: "expired",
      }),
    ).toBe("VENCIDO");
    expect(estadoDeOrdenOnline({ id: "x", status: "charged_back" })).toBe(
      "REVISAR",
    );
    // Lo que no conocemos sigue pendiente: nunca se da por pagado.
    expect(estadoDeOrdenOnline({ id: "x", status: "algo_nuevo" })).toBe(
      "PENDIENTE",
    );
  });

  it("seis cuotas con interés: se pidió el contado y el cliente pagó con el interés", () => {
    // La API recibe $120.000 y el plan; no se suma otra vez el recargo.
    expect(ordenCoincide(ordenPagadaEnCuotas, intento)).toBe(true);
    const datos = datosDeOrdenOnline(ordenPagadaEnCuotas);
    expect(datos.paidTotalMinor).toBe(13_800_000n);
    expect(datos.installments).toBe(6);
    expect(sinInteres(intento.amountMinor, datos.paidTotalMinor)).toBe(false);
  });

  it("tres cuotas sin interés de la farmacia: el cliente paga lo mismo que de contado", () => {
    const orden: OrdenMp = {
      ...ordenPagadaEnCuotas,
      total_paid_amount: "120000.00",
      transactions: {
        payments: [
          {
            id: "PAY02",
            paid_amount: "120000.00",
            payment_method: {
              id: "visa",
              type: "credit_card",
              installments: 3,
            },
          },
        ],
      },
    };
    const datos = datosDeOrdenOnline(orden);
    expect(datos.paidTotalMinor).toBe(12_000_000n);
    expect(sinInteres(intento.amountMinor, datos.paidTotalMinor)).toBe(true);
  });

  it("una orden de otro importe, otra referencia u otra moneda no acredita", () => {
    expect(
      ordenCoincide(
        { ...ordenPagadaEnCuotas, total_amount: "119999.99" },
        intento,
      ),
    ).toBe(false);
    expect(
      ordenCoincide(
        { ...ordenPagadaEnCuotas, external_reference: "otro" },
        intento,
      ),
    ).toBe(false);
    expect(
      ordenCoincide({ ...ordenPagadaEnCuotas, currency: "USD" }, intento),
    ).toBe(false);
  });

  it("guarda la dirección de la validación del banco", () => {
    const datos = datosDeOrdenOnline({
      id: "x",
      status: "action_required",
      status_detail: "pending_challenge",
      transactions: {
        payments: [
          {
            id: "PAY",
            payment_method: {
              transaction_security: {
                url: "https://www.mercadopago.com.ar/auth/x",
              },
            },
          },
        ],
      },
    });
    expect(datos.challengeUrl).toBe("https://www.mercadopago.com.ar/auth/x");
  });
});

describe("pagos de la billetera", () => {
  const pago = {
    id: 196550401356,
    status: "approved",
    external_reference: intento.id,
    transaction_amount: 120000,
    currency_id: "ARS",
    collector_id: 3922598890,
    transaction_details: { total_paid_amount: 120000 },
  };

  it("aprobado acredita si coincide la cuenta que cobró", () => {
    expect(estadoDePago(pago)).toBe("PAGADO");
    expect(pagoCoincide(pago, intento)).toBe(true);
    expect(pagoCoincide({ ...pago, collector_id: 1 }, intento)).toBe(false);
  });

  it("un rechazo no cierra el intento: el cliente puede probar otra vez", () => {
    expect(estadoDePago({ ...pago, status: "rejected" })).toBeNull();
    expect(estadoDePago({ ...pago, status: "in_process" })).toBe("PENDIENTE");
  });

  it("manda el aprobado aunque haya rechazos antes", () => {
    const rechazado = { ...pago, id: 1, status: "rejected" };
    expect(pagoQueManda([rechazado, pago])?.id).toBe(pago.id);
  });

  it("convierte importes con decimales sin errores de redondeo", () => {
    expect(centavosDeNumero(1585.68)).toBe(158_568n);
    expect(centavosDeNumero(33333.33)).toBe(3_333_333n);
    expect(centavosDeNumero(-1)).toBeUndefined();
  });
});

describe("cuotas", () => {
  it("cronograma de $100.000 en tres cuotas: suman exactamente el total", () => {
    const cuotas = [3_333_333n, 3_333_333n, 3_333_334n];
    expect(cuotas.reduce((a, b) => a + b, 0n)).toBe(10_000_000n);
  });

  it("lee CFT y TEA de las etiquetas de Mercado Pago", () => {
    expect(tasasDeEtiquetas(["CFT_249,00%|TEA_184,00%"])).toEqual({
      cft: "249,00%",
      tea: "184,00%",
    });
    expect(tasasDeEtiquetas(undefined)).toEqual({ cft: null, tea: null });
  });

  it("resume lo que tiene activo la cuenta y descarta planes con interés sin CFT", () => {
    const resumen = resumirCuotas("visa", [
      {
        payment_method_id: "visa",
        payment_type_id: "credit_card",
        payer_costs: [
          {
            installments: 1,
            installment_rate: 0,
            labels: ["CFT_0,00%|TEA_0,00%"],
          },
          { installments: 3, installment_rate: 0, labels: [] },
          {
            installments: 6,
            installment_rate: 32.14,
            labels: ["CFT_169,00%|TEA_130,00%"],
          },
          { installments: 12, installment_rate: 50, labels: [] },
        ],
      },
      {
        payment_method_id: "visa",
        payer_costs: [
          {
            installments: 3,
            installment_rate: 19.69,
            labels: ["CFT_199,00%|TEA_150,00%"],
          },
        ],
      },
    ]);
    expect(resumen.planes.map((p) => [p.cuotas, p.sinInteres])).toEqual([
      [1, true],
      [3, true],
      [6, false],
    ]);
    expect(resumen.planes.find((p) => p.cuotas === 3)?.emisores).toBe(2);
  });
});

describe("cuándo se cobra", () => {
  it("con receta o sin stock, después de que confirma el local", () => {
    expect(cobraDespuesDeConfirmar({ conReceta: false, sinStock: false })).toBe(
      false,
    );
    expect(cobraDespuesDeConfirmar({ conReceta: true, sinStock: false })).toBe(
      true,
    );
    expect(cobraDespuesDeConfirmar({ conReceta: false, sinStock: true })).toBe(
      true,
    );
  });

  it("30 minutos al enviarlo; 48 horas desde que se confirma", () => {
    const createdAt = new Date("2026-12-20T12:00:00Z");
    expect(venceElPago({ createdAt, decidedAt: null }).toISOString()).toBe(
      "2026-12-20T12:30:00.000Z",
    );
    expect(
      venceElPago({
        createdAt,
        decidedAt: new Date("2026-12-21T10:00:00Z"),
      }).toISOString(),
    ).toBe("2026-12-23T10:00:00.000Z");
  });
});

describe("transiciones del intento", () => {
  it("de pagado sólo se sale por devolución o contracargo", () => {
    expect(transicion("PAGADO", "PENDIENTE")).toBe("PAGADO");
    expect(transicion("PAGADO", "RECHAZADO")).toBe("PAGADO");
    expect(transicion("PAGADO", "DEVUELTO")).toBe("DEVUELTO");
    expect(transicion("PAGADO", "REVISAR")).toBe("REVISAR");
  });

  it("uno cerrado sólo se reabre si al final se pagó", () => {
    expect(transicion("VENCIDO", "PENDIENTE")).toBe("VENCIDO");
    expect(transicion("VENCIDO", "PAGADO")).toBe("PAGADO");
    expect(transicion("RECHAZADO", "PAGADO")).toBe("PAGADO");
    expect(transicion("DEVUELTO", "PAGADO")).toBe("DEVUELTO");
  });

  it("uno abierto sigue lo que diga el proveedor", () => {
    expect(transicion("CREANDO", "VALIDANDO")).toBe("VALIDANDO");
    expect(transicion("VALIDANDO", "RECHAZADO")).toBe("RECHAZADO");
  });
});

describe("motivos de rechazo", () => {
  it("habla en palabras del cliente y nunca repite datos de la tarjeta", () => {
    expect(motivoDeRechazo("cc_rejected_insufficient_amount")).toMatch(/saldo/);
    expect(motivoDeRechazo("rejected_by_issuer")).toMatch(/banco/);
    expect(motivoDeRechazo("required_call_for_authorize")).toMatch(/autorices/);
    expect(motivoDeRechazo("3ds_challenge_failed")).toMatch(
      /validar la tarjeta/,
    );
    expect(motivoDeRechazo(undefined)).toMatch(/otra tarjeta/);
  });
});

describe("lo que ve el cliente cuando falla el cobro (SISTEMA-182)", () => {
  const rechazo = (texto: string) =>
    `Mercado Pago no aceptó el pedido: ${texto}`;

  it("traduce el rechazo técnico de Mercado Pago a palabras del cliente", () => {
    const visto = motivoParaElCliente(
      rechazo(
        "The following transactions failed: PAY01MADWEK9BPXKPST800GP89GPE: rejected_by_issuer",
      ),
    );
    expect(visto).toBe(
      "Tu banco rechazó el pago. Comunicate con el banco o probá con otra tarjeta.",
    );
    expect(visto).not.toMatch(/PAY|transactions|rejected/);
  });

  it("lo técnico que no conoce queda como aviso general", () => {
    expect(motivoParaElCliente(rechazo("Properties not supported"))).toBe(
      "No pudimos cobrar con esta tarjeta. Probá con otra tarjeta u otra forma de pago.",
    );
    expect(
      motivoParaElCliente(rechazo("Properties not supported"), "Billetera."),
    ).toBe("Billetera.");
  });

  it("los mensajes propios del sistema pasan igual", () => {
    const propio =
      "El local no puede cobrar online en este momento. Elegí otra forma de pago o consultale.";
    expect(motivoParaElCliente(propio)).toBe(propio);
  });
});
