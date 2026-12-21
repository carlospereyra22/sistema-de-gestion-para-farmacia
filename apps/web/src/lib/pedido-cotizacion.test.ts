import { describe, expect, it } from "vitest";
import {
  hojaDeCotizacion,
  numeroDeCotizacion,
  pedidoDeCotizacionHtml,
  type OpcionesDeCotizacion,
  type RenglonDeCotizacion,
} from "./pedido-cotizacion";

const renglon = (
  id: string,
  nombre: string,
  extra: Partial<RenglonDeCotizacion> = {},
): RenglonDeCotizacion => ({
  id,
  nombre,
  detalle: null,
  marca: null,
  codigo: null,
  stock: 0,
  cantidad: null,
  ...extra,
});

const opciones: OpcionesDeCotizacion = {
  empresa: "Farmacia Central",
  sucursal: "Casa Central",
  destinatario: "",
  observaciones: "",
  conStock: false,
  conCodigo: true,
  agrupar: false,
  palabraMarca: "Laboratorio",
  ahora: new Date(2026, 11, 20, 9, 5),
};

describe("pedido de cotización (SISTEMA-178)", () => {
  it("arma la hoja con los productos y la cantidad que se necesita, sin precios ni recuadros", () => {
    const html = hojaDeCotizacion(
      [
        renglon("a", "Ibuprofeno 400", {
          detalle: "x 20 comprimidos",
          marca: "Bagó",
          codigo: "7790001",
          cantidad: 6,
        }),
        renglon("b", "Paracetamol 500"),
      ],
      opciones,
    );
    // Sin el título grande: el encabezado queda chico (pedido del usuario).
    expect(html).not.toContain('class="tipo"');
    expect(html).toContain("N° 20261220-0905");
    expect(html).toContain("20/12/2026");
    expect(html).toContain("Farmacia Central");
    // Producto y presentación en columnas separadas (pedido del usuario).
    expect(html).toContain("<td>x 20 comprimidos</td>");
    for (const titulo of [
      "Código",
      "Producto",
      "Presentación",
      "Laboratorio",
      "Cantidad",
    ])
      expect(html).toContain(`>${titulo}</th>`);
    // Sacado a pedido del usuario: precio, bonificación, letra, recuadros,
    // resumen, aclaración y pie.
    for (const fuera of [
      "Precio unit.",
      "Bonif.",
      ">Stock</th>",
      'class="letra"',
      "Documento no válido",
      'class="recuadro"',
      'class="resumen"',
      "Completá",
      "<footer",
      "No es una orden de compra",
    ])
      expect(html).not.toContain(fuera);
    expect(html).toContain("x 20 comprimidos");
    expect(html).toContain("7790001");
    expect(html).toMatch(/>6<\/td><\/tr>/);
    expect(html).toMatch(/Unidades<\/span><b>6</);
  });

  it("sin código ni droguería no los muestra; con droguería va arriba", () => {
    const sin = hojaDeCotizacion([renglon("a", "Zinc", { codigo: "779" })], {
      ...opciones,
      conCodigo: false,
    });
    expect(sin).not.toContain(">Código</th>");
    expect(sin).not.toContain("779");
    expect(sin).not.toContain("Para:");
    const con = hojaDeCotizacion([renglon("a", "Zinc")], {
      ...opciones,
      destinatario: "Droguería del Sud",
    });
    expect(con).toMatch(/Para:<\/span> Droguería del Sud/);
  });

  it("agrupa por laboratorio, muestra el stock y escapa lo que escribe el usuario", () => {
    const html = hojaDeCotizacion(
      [
        renglon("a", "Zinc", { marca: "Roemmers", stock: 3 }),
        renglon("b", "Aspirina", { marca: "Bayer" }),
        renglon("c", "Algodón"),
      ],
      {
        ...opciones,
        agrupar: true,
        conStock: true,
        conCodigo: false,
        destinatario: "Droguería <Sud>",
        observaciones: "Pago a 30 días & entrega en 48 h",
      },
    );
    expect(html).toContain(">Stock</th>");
    expect(html).not.toContain(">Laboratorio</th>");
    const bayer = html.indexOf(">Bayer<");
    const roemmers = html.indexOf(">Roemmers<");
    expect(bayer).toBeGreaterThan(0);
    expect(roemmers).toBeGreaterThan(bayer);
    expect(html).toContain(">Sin laboratorio<");
    expect(html).toContain("Droguería &lt;Sud&gt;");
    expect(html).toContain("Pago a 30 días &amp; entrega en 48 h");
    expect(html).not.toContain("<Sud>");
  });

  it("es un documento completo con el color de la farmacia", () => {
    const html = pedidoDeCotizacionHtml([renglon("a", "Zinc")], opciones, {
      accentColor: "#123456",
    });
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain("#123456");
    expect(numeroDeCotizacion(new Date(2027, 0, 2, 18, 30))).toBe(
      "20270102-1830",
    );
  });
});
