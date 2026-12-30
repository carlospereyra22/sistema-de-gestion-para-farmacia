import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { CobroMp } from "./lib/mercado-pago-api";
import { EstadoDelCobro } from "./mercado-pago-cobro";
import { textoDevolucion } from "./lib/mercado-pago";
import { AvisoPendientesMp } from "./mercado-pago-pendientes";

const cobro = (cambio: Partial<CobroMp>): CobroMp => ({
  id: "c1",
  estado: "PENDIENTE",
  amountMinor: "15000",
  totalMinor: "15000",
  clientOperationId: "v1",
  qrData: "00020101021243650016com.mercadolibre",
  detalle: null,
  saleId: null,
  venceAt: "2026-12-10T12:05:00.000Z",
  pagadoAt: null,
  ...cambio,
});
const ver = (cambio?: Partial<CobroMp>, error = "", registrando = false) =>
  renderToStaticMarkup(
    <EstadoDelCobro
      importeMinor={15000}
      cobro={cambio && cobro(cambio)}
      registrando={registrando}
      error={error}
      restante="4:05"
    />,
  );

describe("cobro con QR", () => {
  it("muestra el QR, el importe y cuánto falta", () => {
    const html = ver({});
    expect(html).toContain("Código QR para pagar con Mercado Pago");
    expect(html).toMatch(/\$\s150,00/);
    expect(html).toContain("Esperando el pago");
    expect(html).toContain("4:05");
    // Negro sobre blanco también en modo oscuro.
    expect(html).toContain('fill="white"');
    expect(html).toContain('fill="black"');
  });

  it("el recuadro mide lo mismo en todos los estados y entra en cualquier pantalla", () => {
    const medida = "aspect-square w-[min(100%,22rem,max(15rem,90dvh-24rem))]";
    expect(ver({})).toContain(medida);
    expect(ver({ estado: "PAGADO" })).toContain(medida);
    expect(ver(undefined, "Sin respuesta")).toContain(medida);
  });

  it("no muestra un QR que ya no se puede pagar", () => {
    for (const estado of [
      "PAGADO",
      "CANCELADO",
      "VENCIDO",
      "RECHAZADO",
    ] as const)
      expect(ver({ estado })).not.toContain("Código QR");
    expect(ver({ estado: "VENCIDO" })).toContain("No se cobró nada");
  });

  it("con el pago acreditado avisa si la venta no se registró", () => {
    expect(ver({ estado: "PAGADO" }, "", true)).toContain("Registrando");
    const html = ver({ estado: "PAGADO" }, "Sin stock");
    expect(html).toContain("Pago acreditado");
    expect(html).toContain("Falta registrar la venta");
    expect(html).toContain('role="alert"');
  });
});

describe("lo que quedó sin resolver", () => {
  it("avisa sólo si hay algo", () => {
    const aviso = (cantidad: number) =>
      renderToStaticMarkup(
        <AvisoPendientesMp cantidad={cantidad} onVer={() => undefined} />,
      );
    expect(aviso(0)).toBe("");
    expect(aviso(1)).toContain("Hay 1 movimiento");
    expect(aviso(3)).toContain("Hay 3 movimientos");
  });

  it("dice qué pasó con la devolución", () => {
    expect(textoDevolucion({ estado: "HECHA", detalle: null })).toContain(
      "se devolvió",
    );
    expect(textoDevolucion({ estado: "PENDIENTE", detalle: null })).toContain(
      "Se reintenta sola",
    );
    expect(
      textoDevolucion({ estado: "RECHAZADA", detalle: "Sin saldo" }),
    ).toContain("Sin saldo");
    // Lo cobrado con otro procesador lo nombra (SISTEMA-225).
    expect(
      textoDevolucion({ estado: "HECHA", detalle: null, por: "MODO" }),
    ).toBe("La plata se devolvió por MODO.");
  });
});
