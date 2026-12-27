import type { NotaDebito, NotasDebitoVenta } from "@gestion/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Sale } from "./lib/api";
import {
  aQueSeSuma,
  estadoDeNotaDebito,
  faltaEnNotaDebito,
  mediosDeNotaDebito,
  tituloDeNotaDebito,
} from "./lib/nota-debito";
import { NotaDebitoBoton, NotaDebitoFormulario } from "./nota-debito-dialogo";

const nada = () => {};
const venta: Sale = {
  id: "c27f01cd-0000-4000-8000-000000000000",
  documentType: "INVOICE",
  status: "COMPLETED",
  totalMinor: "1000000",
  completedAt: "2026-12-27T13:54:27.000Z",
  items: [],
  payments: [{ method: "CASH", amountMinor: "1000000" }],
  fiscalDocuments: [
    { status: "AUTHORIZED", point: 3, number: 128, voucherType: 6 },
  ],
};
const nota: NotaDebito = {
  saleId: "n1",
  date: "2026-12-27T14:00:00.000Z",
  reason: "Interés por pago tarde",
  totalMinor: "242000",
  method: "CASH",
  cancelled: false,
  fiscal: {
    environment: "PRODUCTION",
    status: "AUTHORIZED",
    voucherType: 7,
    point: 3,
    number: 1,
    detail: null,
  },
};
const limpio = (html: string) => html.replace(/<!-- -->/g, "");

describe("botón de nota de débito", () => {
  const boton = (cambios: Partial<Sale> = {}, puedeHacer = true) =>
    limpio(
      renderToStaticMarkup(
        <NotaDebitoBoton
          token="t"
          organizationId="o"
          branchId="b"
          sale={{ ...venta, ...cambios }}
          puedeHacer={puedeHacer}
          puedeFiar
          onVer={nada}
          onDone={nada}
        />,
      ),
    );

  it("con factura aparece recién autorizada, y siempre pide el permiso", () => {
    expect(boton()).toContain("Nota de débito");
    expect(boton({}, false)).toBe("");
    expect(boton({ status: "CANCELLED" })).toBe("");
    expect(
      boton({
        fiscalDocuments: [
          { status: "PENDING", point: 3, number: null, voucherType: 6 },
        ],
      }),
    ).toBe("");
    // A una nota de débito no se le hace otra.
    expect(boton({ notaDeDebitoDe: { saleId: "v0" } })).toBe("");
  });

  it("con un comprobante interno también se puede", () => {
    const interna: Partial<Sale> = {
      documentType: "INTERNAL",
      fiscalDocuments: [],
    };
    expect(boton(interna)).toContain("Nota de débito");
    expect(boton(interna, false)).toBe("");
    expect(boton({ ...interna, status: "CANCELLED" })).toBe("");
    expect(boton({ ...interna, notaDeDebitoDe: { saleId: "v0" } })).toBe("");
  });

  it("si ya tiene, las muestra aunque no se puedan hacer más", () => {
    expect(boton({ notasDebito: 1 }, false)).toContain("Ver nota de débito");
    expect(boton({ notasDebito: 2 })).toContain("Ver 2 notas de débito");
  });
});

describe("ventana de nota de débito", () => {
  const datos: NotasDebitoVenta = {
    tipo: "FACTURA",
    motivo: null,
    cuentaCorriente: false,
    alicuotaSugerida: "IVA_21",
    notas: [],
  };
  const formulario = (
    cambios: Partial<NotasDebitoVenta> = {},
    sale: Partial<Sale> = {},
    puedeFiar = true,
  ) =>
    limpio(
      renderToStaticMarkup(
        <NotaDebitoFormulario
          token="t"
          organizationId="o"
          branchId="b"
          sale={{ ...venta, ...sale }}
          datos={{ ...datos, ...cambios }}
          puedeFiar={puedeFiar}
          enviando={false}
          unaVez={(accion) => accion()}
          onCancelar={nada}
          onHecha={nada}
        />,
      ),
    );

  it("pide qué se cobra, cuánto, el IVA y la caja", () => {
    const html = formulario();
    for (const texto of [
      "Qué se cobra",
      "Importe",
      "IVA 21 %",
      "Efectivo",
      "Entra en la caja",
      "Total a cobrar",
      "nota de débito real",
    ])
      expect(html).toContain(texto);
  });

  it("en una C no pregunta el IVA, y la de prueba lo avisa", () => {
    const html = formulario({ alicuotaSugerida: null, tipo: "FACTURA_PRUEBA" });
    expect(html).not.toContain("IVA");
    expect(html).toContain("no tiene validez fiscal");
    expect(html).not.toContain('type="checkbox"');
  });

  it("la interna no pregunta el IVA ni confirma nada: no va a ARCA", () => {
    const html = formulario({ alicuotaSugerida: null, tipo: "INTERNA" });
    expect(html).toContain("no se manda a ARCA");
    expect(html).not.toContain("IVA");
    expect(html).not.toContain("validez fiscal");
    expect(html).not.toContain('type="checkbox"');
  });

  it("lo que se vendió fiado propone la cuenta corriente, con permiso", () => {
    const fiada = {
      payments: [{ method: "ACCOUNT" as const, amountMinor: "1000000" }],
    };
    const conCuenta = { cuentaCorriente: true };
    expect(formulario(conCuenta, fiada)).toContain("Se suma a lo que debe");
    expect(formulario(conCuenta, fiada, false)).toContain("Entra en la caja");
    expect(formulario(conCuenta)).toContain("Entra en la caja");
  });

  it("dice qué falta antes de mandarla", () => {
    const completa = {
      motivo: "Interés",
      importeMinor: "242000",
      metodo: "CASH" as const,
      caja: "s1",
      confirmado: true,
    };
    expect(faltaEnNotaDebito(datos, completa)).toBeNull();
    for (const [cambio, motivo] of [
      [{ motivo: " a " }, "qué se cobra"],
      [{ importeMinor: "" }, "importe"],
      [{ importeMinor: "0" }, "importe"],
      [{ caja: "" }, "caja"],
      [{ confirmado: false }, "real"],
    ] as const)
      expect(faltaEnNotaDebito(datos, { ...completa, ...cambio })).toContain(
        motivo,
      );
    // A cuenta corriente no entra plata, y la de prueba no se confirma.
    expect(
      faltaEnNotaDebito(
        { tipo: "FACTURA_PRUEBA" },
        { ...completa, metodo: "ACCOUNT", caja: "", confirmado: false },
      ),
    ).toBeNull();
  });

  it("nombra cada nota con su número y su estado", () => {
    expect(tituloDeNotaDebito(nota)).toBe("ND B 00003-00000001");
    expect(estadoDeNotaDebito(nota).texto).toBe("Autorizada");
    const rechazada = {
      ...nota,
      fiscal: { ...nota.fiscal!, status: "REJECTED" },
    };
    expect(tituloDeNotaDebito(rechazada)).toBe("ND B · sin número");
    expect(estadoDeNotaDebito(rechazada).texto).toBe("Rechazada");
    expect(estadoDeNotaDebito({ ...nota, cancelled: true }).texto).toBe(
      "Anulada",
    );
    // La interna, con su código.
    const interna = { ...nota, saleId: "10f20575-0000", fiscal: null };
    expect(tituloDeNotaDebito(interna)).toBe("Nota de débito 10F20575");
    expect(estadoDeNotaDebito(interna)).toEqual({
      texto: "Interna",
      tono: "verde",
    });
    expect(aQueSeSuma({ saleId: "10f20575-0000" })).toBe("venta 10F20575");
    expect(aQueSeSuma({ saleId: "v0", factura: "Fact. C 1-1" })).toBe(
      "Fact. C 1-1",
    );
    expect(mediosDeNotaDebito(false).map((m) => m.value)).not.toContain(
      "ACCOUNT",
    );
  });
});
