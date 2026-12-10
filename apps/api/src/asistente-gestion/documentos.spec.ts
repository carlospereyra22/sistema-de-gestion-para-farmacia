import { filasDelTexto } from "../catalogo-online/catalogo-chat-lista";
import {
  cuitsDelTexto,
  direccionDicha,
  modoDeIngresoDicho,
  renglonesDeLista,
  renglonesDeStock,
  tipoDicho,
  venceDeLaCelda,
  tipoPorReglas,
  variacion,
} from "./documentos";

describe("documentos del asistente (DRO-46)", () => {
  it("el tipo: lo que dijo el usuario manda, después el contenido", () => {
    expect(tipoPorReglas("doc.pdf", "cargá esta factura", "")).toBe(
      "factura_proveedor",
    );
    expect(tipoPorReglas("x.xlsx", "lista de precios de Bagó", "")).toBe(
      "lista_precios",
    );
    expect(
      tipoPorReglas("x.xlsx", "lo pidió Juan Pérez, cargalo como venta", ""),
    ).toBe("pedido_cliente");
    expect(tipoPorReglas("fc.pdf", "", "FACTURA A | CAE 1234")).toBe(
      "factura_proveedor",
    );
    expect(tipoPorReglas("x.xlsx", "", "Producto | Cantidad")).toBeNull();
  });

  it("los CUIT del texto, con o sin guiones", () => {
    expect(cuitsDelTexto("CUIT: 30-71234567-8 y 20123456786")).toEqual([
      "30712345678",
      "20123456786",
    ]);
  });

  it("una lista con encabezado", () => {
    expect(
      renglonesDeLista([
        ["Laboratorio Bagó", ""],
        ["Código", "Descripción", "Precio"],
        ["7791848259028", "AGIOLAX env.x 250 g", "66.095,00"],
        ["", "ACTRON 600 caps x 10", "$ 1.234,5"],
        ["", "Total", ""],
      ]),
    ).toEqual([
      {
        codigo: "7791848259028",
        nombre: "AGIOLAX env.x 250 g",
        precioMinor: "6609500",
      },
      { codigo: null, nombre: "ACTRON 600 caps x 10", precioMinor: "123450" },
    ]);
  });

  it("una lista sin encabezado: el último importe es el precio", () => {
    expect(renglonesDeLista([["ACTRON 600", "10", "3100,50"]])).toEqual([
      { codigo: null, nombre: "ACTRON 600", precioMinor: "310050" },
    ]);
  });

  it("la variación entre dos precios", () => {
    expect(variacion(10000n, 11250n)).toBe("+12,5 %");
    expect(variacion(10000n, 9700n)).toBe("-3 %");
    expect(variacion(0n, 100n)).toBeNull();
  });

  it("mercadería para sumar al stock: lo que dijo el usuario o el texto", () => {
    expect(
      tipoPorReglas("datos.txt", "No es nada es mercaderia que llego", ""),
    ).toBe("ingreso_stock");
    expect(tipoPorReglas("x.txt", "me sumás el stock de estos", "")).toBe(
      "ingreso_stock",
    );
    expect(
      tipoPorReglas(
        "datos.txt",
        "",
        "Hola, llego mercaderia hoy a la mañana, hay que sumar al stock:",
      ),
    ).toBe("ingreso_stock");
    // Una factura sigue siendo una factura.
    expect(tipoPorReglas("fc.pdf", "", "FACTURA A | CAE 1 | mercadería")).toBe(
      "factura_proveedor",
    );
    // El archivo trae sólo los productos; lo que hay que hacer lo dice el chat.
    for (const dicho of [
      "sumame esto al stock",
      "cargalo al stock",
      "llegaron estos productos",
      "es un ajuste",
      "agregá esto al inventario",
    ])
      expect(tipoPorReglas("productos.txt", dicho, "")).toBe("ingreso_stock");
    expect(tipoPorReglas("x.txt", "me llegó este pedido de Belgrano", "")).toBe(
      "pedido_cliente",
    );
    expect(tipoPorReglas("x.txt", "", "RODILLERA ajustable | 2")).toBeNull();
    // Lo que escribió manda, aunque el archivo se llame «recepcion».
    expect(
      tipoPorReglas(
        "5-recepcion-sin-lote.csv",
        "Necesito que me cargues en compras",
        "",
      ),
    ).toBe("factura_proveedor");
    expect(tipoDicho("cargalo en compras")).toBe("factura_proveedor");
    expect(tipoDicho("hola")).toBeNull();
    expect(modoDeIngresoDicho("es un ajuste de stock")).toBe("ajuste");
    expect(modoDeIngresoDicho("recibí esto, lote nuevo")).toBe("recepcion");
    expect(modoDeIngresoDicho("sumalo")).toBeNull();
  });

  it("renglones escritos: la cantidad adelante o al final; el resto se ignora", () => {
    const texto = [
      "Hola, llego mercaderia hoy a la mañana, hay que sumar al stock:",
      "",
      "- 37 apitena 5 mg x 60",
      "- 14 allopurinol fabra 300 x 30",
      "ibuprofeno 400 - 5",
      "Ya lo controle en el deposito, esta todo bien. Gracias!",
    ].join("\n");
    expect(
      renglonesDeStock(filasDelTexto(texto, false)).map((r) => [
        r.busqueda,
        r.cantidad,
      ]),
    ).toEqual([
      ["apitena 5 mg x 60", 37],
      ["allopurinol fabra 300 x 30", 14],
      ["ibuprofeno 400", 5],
    ]);
  });

  it("con columnas: producto, cantidad, lote, vencimiento y costo", () => {
    const texto = [
      "Producto | Cantidad | Lote | Vencimiento | Costo",
      "APITENA 5 mg comp.x 60 | 37 | A123 | 31/05/2027 | 1.250,50",
      "7791848259028 | 10 | B9 | 08/2028 |",
      "Total | 47 | | |",
    ].join("\n");
    expect(renglonesDeStock(filasDelTexto(texto, false))).toEqual([
      {
        busqueda: "APITENA 5 mg comp.x 60",
        cantidad: 37,
        lote: "A123",
        vence: "2027-05-31",
        costoMinor: "125050",
      },
      {
        busqueda: "7791848259028",
        cantidad: 10,
        lote: "B9",
        vence: "2028-08-31",
        costoMinor: null,
      },
    ]);
  });

  it("muchas columnas: se toman las que sirven y el resto se ignora", () => {
    const filas = [
      ["Remito 0001-00001234", "", "", "", "", "", "", "", ""],
      [
        "Cód. de barras",
        "Troquel",
        "Descripción del producto",
        "Laboratorio",
        "Cant. recibida",
        "Nro. de lote",
        "Fecha de vencimiento",
        "Precio unitario",
        "Total",
      ],
      [
        "7791763001184",
        "1234567",
        "AMINOTERAPIA comp.x 120",
        "Raffo",
        "12",
        "AM555",
        "2027-11-30",
        "1500,00",
        "18000,00",
      ],
      ["", "", "AMPLIAR 20 mg comp.x 60", "Elea", "8", "", "10/2027", "", ""],
    ];
    expect(renglonesDeStock(filas)).toEqual([
      {
        busqueda: "7791763001184",
        otraBusqueda: "AMINOTERAPIA comp.x 120",
        cantidad: 12,
        lote: "AM555",
        vence: "2027-11-30",
        costoMinor: "150000",
      },
      {
        busqueda: "AMPLIAR 20 mg comp.x 60",
        cantidad: 8,
        lote: null,
        vence: "2027-10-31",
        costoMinor: null,
      },
    ]);
  });

  it("renglones con etiquetas, en una línea o de a una", () => {
    const texto = [
      "Llegó mercadería:",
      "- Producto: apitena 5 mg x 60, Cantidad: 37, Lote: AP2701, Vence: 05/2027, Costo: 1250",
      "- Producto: allopurinol fabra 300 x 30 - Cantidad: 14 - Lote: AF-889",
      "",
      "Producto: ampliar 20 mg x 60",
      "Cantidad: 8",
      "Vencimiento: 31/10/2027",
      "Gracias",
    ].join("\n");
    expect(renglonesDeStock(filasDelTexto(texto, false))).toEqual([
      {
        busqueda: "apitena 5 mg x 60",
        cantidad: 37,
        lote: "AP2701",
        vence: "2027-05-31",
        costoMinor: "125000",
      },
      {
        busqueda: "allopurinol fabra 300 x 30",
        cantidad: 14,
        lote: "AF-889",
        vence: null,
        costoMinor: null,
      },
      {
        busqueda: "ampliar 20 mg x 60",
        cantidad: 8,
        lote: null,
        vence: "2027-10-31",
        costoMinor: null,
      },
    ]);
  });

  it("el vencimiento en varios formatos", () => {
    expect(venceDeLaCelda("2027-05-31")).toBe("2027-05-31");
    expect(venceDeLaCelda("31-05-27")).toBe("2027-05-31");
    expect(venceDeLaCelda("2/2028")).toBe("2028-02-29");
    expect(venceDeLaCelda("31/02/2027")).toBeNull();
    expect(venceDeLaCelda("pronto")).toBeNull();
  });
});

describe("mover el stock desde un archivo (DRO-47)", () => {
  it("«ajustar» es un ajuste", () => {
    expect(modoDeIngresoDicho("Necesito ajustar el stock de")).toBe("ajuste");
    expect(tipoDicho("Necesito ajustar el stock de")).toBe("ingreso_stock");
  });

  it("sacar del stock también es mover el stock", () => {
    expect(tipoDicho("sacá esto del stock")).toBe("ingreso_stock");
    expect(tipoDicho("descontalos del inventario")).toBe("ingreso_stock");
  });

  it.each([
    ["sumalos al stock", "sumar"],
    ["agregá estas unidades", "sumar"],
    ["llegaron estos", "sumar"],
    ["sacalos del stock", "sacar"],
    ["descontá estas unidades", "sacar"],
    ["se rompieron estos", "sacar"],
    ["dar de baja los vencidos", "sacar"],
  ] as const)("%s → %s", (mensaje, direccion) => {
    expect(direccionDicha(mensaje)).toBe(direccion);
  });

  it("si no dice si suma o saca, se pregunta", () => {
    expect(direccionDicha("Necesito ajustar el stock de")).toBeNull();
    expect(direccionDicha("")).toBeNull();
  });
});
