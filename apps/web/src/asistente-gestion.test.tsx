import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Burbuja } from "./asistente-gestion";
import { AsistenteGestionConfig } from "./asistente-gestion-config";

const sinAccion = () => undefined;

describe("panel del asistente de la gestión (SISTEMA-135)", () => {
  it("una repregunta muestra un botón por opción", () => {
    const html = renderToStaticMarkup(
      <Burbuja
        mensaje={{
          id: "1",
          quien: "asistente",
          texto: "Encontré 2 con «san». ¿Cuál es?",
          elegir: [
            { campo: "cliente", id: "a", texto: "Farmacia San Martín" },
            { campo: "cliente", id: "b", texto: "Farmacia San Martín Sur" },
          ],
        }}
        ocupado={false}
        onElegir={sinAccion}
        onRevisar={sinAccion}
        onDescartar={sinAccion}
      />,
    );
    expect(html).toContain("Farmacia San Martín Sur");
    expect(html.match(/<button/g)).toHaveLength(2);
  });

  it("un borrador se revisa antes de confirmarse; cerrado ya no ofrece botones", () => {
    const borrador = {
      tipo: "cobrar_cliente" as const,
      customerId: "c",
      customerName: "Juan Pérez",
      saldoMinor: "1250000",
      amountMinor: "2000000",
      method: "TRANSFER" as const,
      cajas: [],
      requiereCaja: false,
    };
    const abierto = renderToStaticMarkup(
      <Burbuja
        mensaje={{ id: "2", quien: "asistente", texto: "Cobro", borrador }}
        ocupado={false}
        onElegir={sinAccion}
        onRevisar={sinAccion}
        onDescartar={sinAccion}
      />,
    );
    expect(abierto).toContain("Cobro a Juan Pérez");
    expect(abierto).toContain("Revisar y confirmar");
    expect(abierto).toContain("Descartar");
    const cerrado = renderToStaticMarkup(
      <Burbuja
        mensaje={{
          id: "2",
          quien: "asistente",
          texto: "Cobro",
          borrador,
          cerrado: "confirmado",
        }}
        ocupado={false}
        onElegir={sinAccion}
        onRevisar={sinAccion}
        onDescartar={sinAccion}
      />,
    );
    expect(cerrado).not.toContain("Revisar y confirmar");
    expect(cerrado).toContain("Listo.");
  });

  it("archivos: pregunta venta o pedido de preventa y lleva la factura a Compras", () => {
    const file = new File(["x"], "pedido.csv");
    const uso = renderToStaticMarkup(
      <Burbuja
        mensaje={{
          id: "3",
          quien: "asistente",
          texto: "¿Los cargo como venta o como pedido de preventa?",
          preguntarUso: true,
          archivo: { file, mensaje: "" },
        }}
        ocupado={false}
        onElegir={sinAccion}
        onRevisar={sinAccion}
        onDescartar={sinAccion}
        onUso={sinAccion}
      />,
    );
    expect(uso).toContain("Como venta");
    expect(uso).toContain("Como pedido de preventa");
    expect(uso).not.toMatch(/cotizaci/i);
    const compra = renderToStaticMarkup(
      <Burbuja
        mensaje={{
          id: "4",
          quien: "asistente",
          texto: "Es una factura de Droguería del Sur.",
          abrirCompra: { supplierId: "s", supplierName: "Droguería del Sur" },
          archivo: { file, mensaje: "" },
        }}
        ocupado={false}
        onElegir={sinAccion}
        onRevisar={sinAccion}
        onDescartar={sinAccion}
        onIrACompras={sinAccion}
      />,
    );
    expect(compra).toContain("Ir a Compras");
  });

  it("la tarjeta de Organización no se ve hasta saber si está habilitado", () => {
    expect(
      renderToStaticMarkup(
        <AsistenteGestionConfig token="t" organizationId="o" />,
      ),
    ).toBe("");
  });
});
