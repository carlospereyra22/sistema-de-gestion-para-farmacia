import { olvidarTopes } from "../ia/ia-cadena";
import {
  hablaDeCompras,
  interpretarConIa,
  leerInterpretacion,
  numeroDePedidoDelMensaje,
  pedidoPorReglas,
  ventaPorReglas,
  pideSoloVencidas,
  preguntaComoSeHace,
  redactarConIa,
} from "./asistente-gestion-ia";

const configuracion = {
  url: "https://ia.ejemplo",
  modelo: "modelo-de-prueba",
  modeloEntender: "modelo-liviano",
  clave: "clave",
  razonamiento: null,
  redactar: true,
};

/** Un `fetch` falso que devuelve lo que "contestó" el modelo. */
const contesta = (contenido: unknown) =>
  jest.fn(
    async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(contenido) } }],
        }),
        { status: 200 },
      ),
  ) as unknown as typeof fetch;

beforeEach(() => olvidarTopes());

describe("leerInterpretacion", () => {
  it("un pedido con sus renglones", () => {
    expect(
      leerInterpretacion({
        intencion: "crear_pedido",
        cliente: "  San Martín ",
        renglones: [
          { busqueda: "ibuprofeno 400", cantidad: 10 },
          { busqueda: "amoxidal 500", cantidad: "5" },
          { busqueda: "x", cantidad: 2 },
          { busqueda: "actron", cantidad: 0 },
        ],
      }),
    ).toEqual({
      intencion: "crear_pedido",
      cliente: "San Martín",
      renglones: [
        { busqueda: "ibuprofeno 400", cantidad: 10 },
        { busqueda: "amoxidal 500", cantidad: 5 },
      ],
    });
  });

  it("un pedido sin farmacia o sin productos no sirve", () => {
    expect(
      leerInterpretacion({
        intencion: "crear_pedido",
        renglones: [{ busqueda: "actron", cantidad: 1 }],
      }),
    ).toBeNull();
    expect(
      leerInterpretacion({ intencion: "crear_pedido", cliente: "Central" }),
    ).toBeNull();
  });

  it("un cobro con importe en pesos y medio", () => {
    expect(
      leerInterpretacion({
        intencion: "cobrar_cliente",
        cliente: "Central",
        importe: "50.000",
        medio: "Transferencia",
      }),
    ).toEqual({
      intencion: "cobrar_cliente",
      cliente: "Central",
      importe: "5000000",
      medio: "TRANSFER",
    });
  });

  it("un cobro sin medio va en efectivo y sin importe queda para completar", () => {
    expect(
      leerInterpretacion({ intencion: "cobrar_cliente", cliente: "Central" }),
    ).toEqual({
      intencion: "cobrar_cliente",
      cliente: "Central",
      importe: null,
      medio: "CASH",
    });
  });

  it("un pago a proveedor con cheque", () => {
    expect(
      leerInterpretacion({
        intencion: "pagar_proveedor",
        proveedor: "Droguería del Sur",
        importe: 120000,
        medio: "cheque",
      }),
    ).toEqual({
      intencion: "pagar_proveedor",
      proveedor: "Droguería del Sur",
      importe: "12000000",
      medio: "CHECK",
    });
  });

  it("una acción de oferta desconocida no sirve", () => {
    expect(
      leerInterpretacion({
        intencion: "cambiar_oferta",
        oferta: "Bagó",
        accion: "borrar",
      }),
    ).toBeNull();
    expect(
      leerInterpretacion({
        intencion: "cambiar_oferta",
        oferta: "Bagó",
        accion: "Pausar",
      }),
    ).toEqual({
      intencion: "cambiar_oferta",
      oferta: "Bagó",
      accion: "pausar",
    });
  });

  it("las ventas sin período son las de hoy (como Inicio)", () => {
    expect(leerInterpretacion({ intencion: "ventas" })).toEqual({
      intencion: "ventas",
      periodo: "hoy",
    });
    expect(
      leerInterpretacion({ intencion: "ventas", periodo: "mes_pasado" }),
    ).toEqual({ intencion: "ventas", periodo: "mes_pasado" });
  });

  it("una oferta nueva con descuento", () => {
    expect(
      leerInterpretacion({
        intencion: "crear_oferta",
        productos: ["ibupirac", "actron"],
        descuento: "10,5",
      }),
    ).toEqual({
      intencion: "crear_oferta",
      productos: ["ibupirac", "actron"],
      descuento: 10.5,
    });
  });

  it("un campo con otra forma no tira toda la respuesta (Farmacia Belgrano)", () => {
    expect(
      leerInterpretacion({
        intencion: "crear_pedido",
        cliente: "Belgrano",
        productos: [{ busqueda: "actron", cantidad: 5 }],
        numero: { raro: true },
        renglones: [
          { busqueda: "actron", cantidad: 10 },
          { busqueda: "agiolax env.x 100 g", cantidad: "5" },
        ],
      }),
    ).toEqual({
      intencion: "crear_pedido",
      cliente: "Belgrano",
      renglones: [
        { busqueda: "actron", cantidad: 10 },
        { busqueda: "agiolax env.x 100 g", cantidad: 5 },
      ],
    });
  });

  it("alta de un cliente con sus datos (y un email mal escrito se descarta)", () => {
    expect(
      leerInterpretacion({
        intencion: "crear_cliente",
        datos: {
          nombre: " Farmacia San Juan ",
          documento: "30-71234567-8",
          condicionIva: "Responsable inscripto",
          telefono: 3794123456,
          email: "no es un mail",
          ciudad: null,
        },
      }),
    ).toEqual({
      intencion: "crear_cliente",
      datos: {
        nombre: "Farmacia San Juan",
        documento: "30-71234567-8",
        condicionIva: "Responsable inscripto",
        telefono: "3794123456",
      },
    });
    // «Quiero crear un cliente»: sin datos todavía.
    expect(leerInterpretacion({ intencion: "crear_proveedor" })).toEqual({
      intencion: "crear_proveedor",
      datos: {},
    });
  });

  it("una intención que no existe no sirve", () => {
    expect(leerInterpretacion({ intencion: "borrar_todo" })).toBeNull();
    expect(leerInterpretacion("hola")).toBeNull();
  });
});

describe("número de pedido", () => {
  it.each([
    ["Dame data de P-00069", 69],
    ["traeme informacion de p00069", 69],
    ["¿cómo va el pedido 41?", 41],
    ["pedido nro 7", 7],
    ["el pedido Nº 12 de Central", 12],
  ])("%s → %d", (mensaje, numero) => {
    expect(numeroDePedidoDelMensaje(mensaje)).toBe(numero);
  });

  it.each([
    "pedido para Central: 10 ibuprofeno 400",
    "¿cuánto debe Farmacia 25 de Mayo?",
    "cobrale 50000 a Central",
  ])("sin número de pedido: %s", (mensaje) => {
    expect(numeroDePedidoDelMensaje(mensaje)).toBeNull();
  });

  it("la IA puede devolverlo como «P-00069»", () => {
    expect(
      leerInterpretacion({ intencion: "pedidos", numero: "P-00069" }),
    ).toEqual({ intencion: "pedidos", numero: 69 });
  });
});

describe("preguntas de cómo se hace algo (DRO-47)", () => {
  it.each([
    "Como creo un nuevo cliente",
    "¿Cómo cargo una compra?",
    "dónde veo los remitos",
    "¿De qué manera facturo un pedido?",
    "qué tengo que hacer para cobrarle a una farmacia",
    "explicame cómo hago una oferta",
  ])("es una pregunta: %s", (mensaje) => {
    expect(preguntaComoSeHace(mensaje)).toBe(true);
  });

  it.each([
    "creá la farmacia Como Nueva, CUIT 30-71234567-8",
    "creame un nuevo cliente",
    "crear un nuevo cliente",
    "cobrale 50 mil a Central",
    "¿cuánto debe Central?",
    "pedido para Central: 10 ibuprofeno 400",
  ])("no es una pregunta de cómo: %s", (mensaje) => {
    expect(preguntaComoSeHace(mensaje)).toBe(false);
  });
});

describe("sólo lo vencido (DRO-47)", () => {
  it.each([
    "tengo duedas vencidas?",
    "¿Tenemos deudas VENCIDAS con Bagó?",
    "qué facturas atrasadas hay",
    "¿qué proveedores están en mora?",
  ])("pide sólo lo vencido: %s", (mensaje) => {
    expect(pideSoloVencidas(mensaje)).toBe(true);
  });

  it.each([
    "¿cuánto le debemos a los proveedores?",
    "¿qué facturas vencen esta semana?",
    "¿cuándo vence lo de Bagó?",
  ])("no es sólo lo vencido: %s", (mensaje) => {
    expect(pideSoloVencidas(mensaje)).toBe(false);
  });
});

describe("pedido de preventa sin IA (los servicios no contestan)", () => {
  it("lee el pedido del usuario, un producto por renglón", () => {
    expect(
      pedidoPorReglas(
        "Armame un pedido para Juan Pérez con AGIOLAX env.x 100 g 5\nActron 5\nAGUA DESTILADA a.x 100 × 5 ml 10",
      ),
    ).toEqual({
      intencion: "crear_pedido",
      cliente: "Juan Pérez",
      renglones: [
        { busqueda: "AGIOLAX env.x 100 g", cantidad: 5 },
        { busqueda: "Actron", cantidad: 5 },
        { busqueda: "AGUA DESTILADA a.x 100 × 5 ml", cantidad: 10 },
      ],
    });
  });

  it("la cantidad de adelante manda sobre la dosis", () => {
    expect(
      pedidoPorReglas(
        "pedido para Juan Pérez: 10 ibuprofeno 400 y 5 amoxidal 500",
      ),
    ).toEqual({
      intencion: "crear_pedido",
      cliente: "Juan Pérez",
      renglones: [
        { busqueda: "ibuprofeno 400", cantidad: 10 },
        { busqueda: "amoxidal 500", cantidad: 5 },
      ],
    });
  });

  it("si no es un pedido, nada", () => {
    expect(pedidoPorReglas("¿cuánto debe Juan Pérez?")).toBeNull();
  });

  it("no cambia las letras «s» por espacios (arreglo de SISTEMA-135)", () => {
    expect(
      pedidoPorReglas("pedido para Ana: 2 aspirinas")?.renglones[0]?.busqueda,
    ).toBe("aspirinas");
  });
});

describe("venta sin IA (SISTEMA-135)", () => {
  it("una venta de mostrador no es un pedido de preventa", () => {
    expect(
      ventaPorReglas("armame una venta con 2 ibuprofeno 400 y 1 actron"),
    ).toEqual({
      intencion: "crear_venta",
      renglones: [
        { busqueda: "ibuprofeno 400", cantidad: 2 },
        { busqueda: "actron", cantidad: 1 },
      ],
    });
  });

  it("si dice pedido, no es una venta", () => {
    expect(ventaPorReglas("pedido para Ana: 2 ibuprofeno")).toBeNull();
  });
});

describe("interpretarConIa", () => {
  it("le pide al modelo de entender y devuelve lo que entendió", async () => {
    const llamar = contesta({ intencion: "saldo_cliente", cliente: "Central" });
    await expect(
      interpretarConIa(configuracion, "¿cuánto debe Central?", [], llamar),
    ).resolves.toEqual({ intencion: "saldo_cliente", cliente: "Central" });
    const [, init] = (llamar as unknown as jest.Mock).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(String(init.body)).model).toBe("modelo-liviano");
  });

  it("si el servicio falla, null", async () => {
    const llamar = jest.fn(
      async () => new Response("roto", { status: 400 }),
    ) as unknown as typeof fetch;
    await expect(
      interpretarConIa(configuracion, "hola", [], llamar),
    ).resolves.toBeNull();
  });
});

describe("redactarConIa", () => {
  const entrada = {
    drogueria: "Droguería Norte",
    usuario: "Ana",
    intencion: "saldo_cliente",
    datos: "Farmacia Central: saldo $ 12.500,00.",
    historial: [],
    mensaje: "¿cuánto debe Central?",
  };

  it("devuelve lo que redactó si los números están en los datos", async () => {
    await expect(
      redactarConIa(
        configuracion,
        entrada,
        contesta({ respuesta: "Central debe $ 12.500,00." }),
      ),
    ).resolves.toBe("Central debe $ 12.500,00.");
  });

  it("descarta un número inventado", async () => {
    const motivos: string[] = [];
    await expect(
      redactarConIa(
        configuracion,
        entrada,
        contesta({ respuesta: "Central debe $ 15.000,00." }),
        (m) => motivos.push(m),
      ),
    ).resolves.toBeNull();
    expect(motivos.join()).toContain("15.000,00");
  });

  it("si inventa un número, le pide una vez que lo corrija (SISTEMA-137)", async () => {
    const respuestas = [
      "Central debe $ 15.000,00.",
      "Central debe $ 12.500,00.",
    ];
    const pedidos: string[] = [];
    const llamar = jest.fn(async (_url: string, init?: RequestInit) => {
      pedidos.push(String(init?.body ?? ""));
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({ respuesta: respuestas.shift() }),
              },
            },
          ],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    await expect(redactarConIa(configuracion, entrada, llamar)).resolves.toBe(
      "Central debe $ 12.500,00.",
    );
    expect(pedidos).toHaveLength(2);
    expect(pedidos[1]).toContain("Escribiste «15.000,00»");
  });

  it("si borra los precios de los datos, se descarta (SISTEMA-164)", async () => {
    const motivos: string[] = [];
    await expect(
      redactarConIa(
        configuracion,
        {
          ...entrada,
          datos:
            "«ibuprofeno 600» no está cargado en la farmacia. En el padrón de medicamentos:\n• IBUPROFENO VENT-3 600 mg comp.x 20 PVP $ 7.834,00",
          mensaje: "precio del ibuprofeno 600",
        },
        contesta({
          respuesta:
            "El ibuprofeno 600 no está cargado: no hay precio disponible.",
        }),
        (m) => motivos.push(m),
      ),
    ).resolves.toBeNull();
    expect(motivos.join()).toContain("sacó los importes");
  });

  it("con la redacción apagada no le pide nada", async () => {
    const llamar = contesta({ respuesta: "x" });
    await expect(
      redactarConIa({ ...configuracion, redactar: false }, entrada, llamar),
    ).resolves.toBeNull();
    expect(llamar).not.toHaveBeenCalled();
  });
});

describe("compras a proveedores (DRO-47)", () => {
  it.each([
    "Cual es la ultima compra que hice",
    "¿qué compramos ayer?",
    "compras pendientes de recibir",
    "¿qué le compré a Bagó?",
  ])("son compras: %s", (mensaje) => {
    expect(hablaDeCompras(mensaje)).toBe(true);
  });

  it.each([
    "¿qué compró el cliente Juan Pérez?",
    "las compras del cliente Gómez",
    "¿cómo van los pedidos?",
  ])("no son compras de la farmacia a sus proveedores: %s", (mensaje) => {
    expect(hablaDeCompras(mensaje)).toBe(false);
  });

  it("la IA puede pedir las compras de un proveedor", () => {
    expect(
      leerInterpretacion({ intencion: "compras", proveedor: "Bagó" }),
    ).toEqual({ intencion: "compras", proveedor: "Bagó" });
  });
});

describe("«cómo hago» y «por qué no puedo» van a la guía (SISTEMA-135)", () => {
  it.each([
    "¿cómo abro la caja?",
    "¿cómo hago una nota de crédito?",
    "¿por qué no puedo cambiar el precio de un medicamento con pvp?",
  ])("%s", (mensaje) => {
    expect(preguntaComoSeHace(mensaje)).toBe(true);
  });
});

describe("ventas puntuales y total del período son distintos (SISTEMA-135)", () => {
  it("«la última venta» es una venta, no el total de hoy", () => {
    expect(leerInterpretacion({ intencion: "ultimas_ventas" })).toEqual({
      intencion: "ultimas_ventas",
      cantidad: 1,
      orden: "reciente",
    });
    expect(
      leerInterpretacion({
        intencion: "ultimas_ventas",
        cantidad: 5,
        cliente: "Juan Pérez",
      }),
    ).toEqual({
      intencion: "ultimas_ventas",
      cantidad: 5,
      cliente: "Juan Pérez",
      orden: "reciente",
    });
    expect(
      leerInterpretacion({ intencion: "ultimas_ventas", numero: "8B855C3B" }),
    ).toEqual({
      intencion: "ultimas_ventas",
      cantidad: 1,
      numero: "8B855C3B",
      orden: "reciente",
    });
  });
});

describe("preguntas del negocio (SISTEMA-137)", () => {
  it("un reporte con sus pestañas y su período", () => {
    expect(
      leerInterpretacion({
        intencion: "reporte",
        temas: ["Rentabilidad", "productos", "inventado", "productos"],
        periodo: "mes_pasado",
      }),
    ).toEqual({
      intencion: "reporte",
      temas: ["rentabilidad", "productos"],
      periodo: "mes_pasado",
    });
  });

  it("sin período van los últimos 30 días; las fechas dichas se guardan", () => {
    expect(
      leerInterpretacion({
        intencion: "reporte",
        temas: ["ventas"],
        desde: "2026-11-01",
        hasta: "2026-11-30",
      }),
    ).toEqual({
      intencion: "reporte",
      temas: ["ventas"],
      periodo: "ultimos_30",
      desde: "2026-11-01",
      hasta: "2026-11-30",
    });
  });

  it("ventas acepta los períodos nuevos y sin período es hoy", () => {
    expect(
      leerInterpretacion({ intencion: "ventas", periodo: "semana_pasada" }),
    ).toEqual({ intencion: "ventas", periodo: "semana_pasada" });
    expect(leerInterpretacion({ intencion: "ventas" })).toEqual({
      intencion: "ventas",
      periodo: "hoy",
    });
  });

  it("«¿cuál es el que más compra?» no son las compras a proveedores", () => {
    expect(hablaDeCompras("¿Cuál es el que más compra?")).toBe(false);
    expect(hablaDeCompras("¿quién me compra más?")).toBe(false);
    expect(hablaDeCompras("¿cuál fue la última compra?")).toBe(true);
  });
});

describe("cómo se hace contra cómo está (SISTEMA-137)", () => {
  it.each(["¿Cómo cargo una compra?", "¿dónde veo los vencimientos?"])(
    "se explica: %s",
    (mensaje) => expect(preguntaComoSeHace(mensaje)).toBe(true),
  );
  it.each([
    "¿Cómo venimos este mes?",
    "¿cómo van las ventas?",
    "¿y cómo está el stock?",
  ])("es una consulta: %s", (mensaje) =>
    expect(preguntaComoSeHace(mensaje)).toBe(false),
  );
});

describe("compra y stock escritos (SISTEMA-137)", () => {
  it("lee los renglones con lote, vencimiento y costo", () => {
    expect(
      leerInterpretacion({
        intencion: "mover_stock",
        renglones: [
          {
            busqueda: "ibuprofeno 400",
            cantidad: 20,
            lote: "A12",
            vence: "05/2027",
          },
          { busqueda: "actron 600", cantidad: "3", costo: 1500 },
          { busqueda: "", cantidad: 2 },
        ],
      }),
    ).toEqual({
      intencion: "mover_stock",
      renglones: [
        {
          busqueda: "ibuprofeno 400",
          cantidad: 20,
          lote: "A12",
          vence: "05/2027",
        },
        { busqueda: "actron 600", cantidad: 3, costo: "1500" },
      ],
    });
  });

  it("la compra no necesita proveedor; la cotización no existe en farmacia", () => {
    expect(
      leerInterpretacion({
        intencion: "crear_compra",
        renglones: [{ busqueda: "amoxidal 500", cantidad: 100 }],
      }),
    ).toEqual({
      intencion: "crear_compra",
      renglones: [{ busqueda: "amoxidal 500", cantidad: 100 }],
    });
    expect(
      leerInterpretacion({
        intencion: "crear_cotizacion",
        renglones: [{ busqueda: "amoxidal 500", cantidad: 1 }],
      }),
    ).toBeNull();
  });

  it("sin renglones no hay compra", () => {
    expect(
      leerInterpretacion({ intencion: "crear_compra", renglones: [] }),
    ).toBeNull();
  });
});

describe("pedir que le enseñe, en cualquier parte del mensaje (SISTEMA-146)", () => {
  it.each([
    "necesito cargar un proveedor nuevo me enseñas?",
    "tengo que dar de alta un cliente, ¿me enseñás?",
    "enseñame a abrir la caja",
    "no sé cómo cargar una compra",
    "quiero saber cómo se hace una nota de crédito",
    "che, cómo hago una oferta",
    "me podés enseñar a facturar",
  ])("se explica: %s", (mensaje) =>
    expect(preguntaComoSeHace(mensaje)).toBe(true),
  );

  it.each([
    "agregá el proveedor Droguería del Sur, CUIT 30-70000000-1",
    "quiero crear un cliente",
    "cargá una compra a Droguería del Sur: 10 ibuprofeno 400",
    "¿cómo venimos este mes?",
  ])("no es una pregunta de cómo: %s", (mensaje) =>
    expect(preguntaComoSeHace(mensaje)).toBe(false),
  );
});
