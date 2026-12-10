import {
  atajosDelPedido,
  atajosValidos,
  interpretarPorReglas,
  juntarPresentacion,
  opcionElegida,
  repreguntaDeProducto,
  variantesDeBusqueda,
  pedidoDelMensaje,
  renglonesDelPedido,
  textoDelPedido,
  textoDeOfertasPorCantidad,
  sinDudasPorReglas,
  type ProductoDelPedido,
  type ResultadoDelPedido,
} from "./catalogo-chat-asistente";
import { interpretarConIa } from "./catalogo-chat-ia";

const ID = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const producto = (
  n: number,
  nombre: string,
  presentacion: string,
  precio: string,
  extra: Partial<ProductoDelPedido> = {},
): ProductoDelPedido => ({
  id: ID(n),
  name: nombre,
  presentation: presentacion,
  priceMinor: precio,
  inStock: true,
  ofertas: [],
  hasImage: false,
  imageVersion: null,
  ...extra,
});

describe("pedir por el chat (DRO-40)", () => {
  it("lee la lista: cantidades, comas, «y» y la coma decimal", () => {
    expect(
      renglonesDelPedido(
        "agregame 2 actron mujer, alplax 0,5 y un ibupirac 400",
      ),
    ).toEqual([
      { busqueda: "actron mujer", cantidad: 2 },
      { busqueda: "alplax 0,5", cantidad: 1 },
      { busqueda: "ibupirac 400", cantidad: 1 },
    ]);
    expect(
      renglonesDelPedido(
        "quiero:\n3 x amoxidal 500\ndos tafirol\nactron 600 x 20",
      ),
    ).toEqual([
      { busqueda: "amoxidal 500", cantidad: 3 },
      { busqueda: "tafirol", cantidad: 2 },
      // "x 20" es la presentación, no la cantidad.
      { busqueda: "actron 600 x 20", cantidad: 1 },
    ]);
    expect(renglonesDelPedido("sumame actron mujer 4 unidades")).toEqual([
      { busqueda: "actron mujer", cantidad: 4 },
    ]);
    // El mismo producto dos veces se suma.
    expect(renglonesDelPedido("2 tafirol y 3 tafirol")).toEqual([
      { busqueda: "tafirol", cantidad: 5 },
    ]);
  });

  it("la presentación se escribe de muchas formas", () => {
    expect(juntarPresentacion("Actron 600 x 10")).toBe("actron 600 x10");
    expect(juntarPresentacion("actron 400 x10")).toBe("actron 400 x10");
    expect(juntarPresentacion("actron 600 mg")).toBe("actron 600mg");
    expect(juntarPresentacion("alplax 0,5 mg x 30")).toBe("alplax 0,5mg x30");
    // Si así no encuentra nada: sin la unidad, sin la forma y sin las dos.
    expect(variantesDeBusqueda("actron 600 mg x 10 comprimidos")).toEqual([
      "actron 600mg x10 comprimidos",
      "actron 600 x10 comprimidos",
      "actron 600mg x10",
      "actron 600 x10",
    ]);
    expect(variantesDeBusqueda("actron 600mg")).toEqual([
      "actron 600mg",
      "actron 600",
    ]);
  });

  it("distingue un pedido de una consulta", () => {
    expect(pedidoDelMensaje("agregame actron mujer")).toEqual([
      { busqueda: "actron mujer", cantidad: 1 },
    ]);
    expect(pedidoDelMensaje("necesito 3 alplax")).toEqual([
      { busqueda: "alplax", cantidad: 3 },
    ]);
    // Una sola cosa sin cantidad con "necesito" es una consulta.
    expect(pedidoDelMensaje("necesito ibuprofeno")).toBeNull();
    expect(pedidoDelMensaje("¿cómo agrego al carrito?")).toBeNull();
    expect(pedidoDelMensaje("¿tienen actron mujer?")).toBeNull();
  });

  it("las reglas lo toman como pedido, antes que el carrito del catálogo", () => {
    expect(
      interpretarPorReglas("agregame al carrito 2 actron mujer y alplax", []),
    ).toEqual({
      intencion: "pedir",
      renglones: [
        { busqueda: "actron mujer", cantidad: 2 },
        { busqueda: "alplax", cantidad: 1 },
      ],
    });
    expect(interpretarPorReglas("¿cómo agrego al carrito?", [])).toEqual({
      intencion: "catalogo",
    });
  });

  const actron = producto(1, "Actron Mujer", "cáps. x 10", "309100");
  const sinStock = producto(2, "Tafirol 1 g", "comp. x 10", "150000", {
    inStock: false,
  });
  const alplax = [
    producto(3, "Alplax 0,5", "comp. x 30", "800000"),
    producto(4, "Alplax 1", "comp. x 30", "900000"),
  ];
  const resultado: ResultadoDelPedido = {
    listos: [{ producto: actron, cantidad: 2 }],
    sinStock: [{ producto: sinStock, cantidad: 1 }],
    dudas: [{ busqueda: "alplax", opciones: alplax, total: 2 }],
    noEncontrados: ["xyz"],
  };

  it("arma la respuesta: lo listo, lo que hay que elegir y lo que no está", () => {
    const texto = textoDelPedido(resultado);
    expect(texto).toMatch(
      /^Te lo dejo listo para sumar al carrito:\n• 2 × Actron Mujer cáps\. x 10 — \$\s3\.091,00 · con stock/,
    );
    expect(texto).toContain(
      "De «alplax» hay varias opciones, decime cuál querés:",
    );
    expect(texto).toContain(
      "Sin stock por ahora, no lo sumo:\n• Tafirol 1 g comp. x 10",
    );
    expect(texto).toContain("No encontré «xyz» en el catálogo.");
    expect(texto).toMatch(/Tocá «Agregar al carrito» para sumarlo/);
  });

  it("el botón lleva sólo lo listo y sobrevive al control de atajos", () => {
    const atajos = atajosDelPedido(resultado);
    expect(atajos).toEqual([
      {
        tipo: "agregar",
        etiqueta: "Agregar al carrito",
        renglones: [
          {
            productId: ID(1),
            cantidad: 2,
            name: "Actron Mujer",
            presentation: "cáps. x 10",
            priceMinor: "309100",
            hasImage: false,
            imageVersion: null,
          },
        ],
      },
      { tipo: "busqueda", q: "alplax", etiqueta: "Ver las opciones de alplax" },
    ]);
    expect(atajosValidos(JSON.parse(JSON.stringify(atajos)))).toEqual(atajos);
    // Un renglón roto invalida el botón entero.
    expect(
      atajosValidos([
        {
          tipo: "agregar",
          etiqueta: "Agregar al carrito",
          renglones: [{ productId: "no-es-uuid", cantidad: 1, name: "x" }],
        },
      ]),
    ).toEqual([]);
  });

  it("la IA devuelve la lista del pedido", async () => {
    const llamar = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  intencion: "pedir",
                  renglones: [
                    { busqueda: "actron mujer", cantidad: 2 },
                    { busqueda: "alplax", cantidad: null },
                    { busqueda: "", cantidad: 3 },
                  ],
                }),
              },
            },
          ],
        }),
      )) as unknown as typeof fetch;
    await expect(
      interpretarConIa(
        {
          url: "https://ia.ejemplo",
          modelo: "modelo-de-prueba",
          modeloEntender: "modelo-liviano",
          clave: "clave",
          razonamiento: null,
          redactar: true,
        },
        "quiero 2 actron mujer y alplax",
        [],
        llamar,
      ),
    ).resolves.toEqual({
      intencion: "pedir",
      renglones: [
        { busqueda: "actron mujer", cantidad: 2 },
        { busqueda: "alplax", cantidad: 1 },
      ],
    });
  });
});

describe("el asistente entiende más (DRO-40)", () => {
  it("reclamos, envíos, facturas en general y horario, sin IA", () => {
    expect(interpretarPorReglas("me llego roto un frasco", [])).toEqual({
      intencion: "devolucion",
      llegoMal: true,
    });
    expect(
      interpretarPorReglas("me falto un producto del pedido", []).intencion,
    ).toBe("persona");
    expect(
      interpretarPorReglas("hacen envios a cordoba capital?", []).intencion,
    ).toBe("desconocida");
    expect(interpretarPorReglas("donde veo mis facturas?", []).intencion).toBe(
      "catalogo",
    );
    expect(interpretarPorReglas("estan atendiendo?", []).intencion).toBe(
      "horario",
    );
    expect(interpretarPorReglas("cuando les entra losartan 50?", [])).toEqual({
      intencion: "producto",
      busqueda: "losartan 50",
    });
    expect(interpretarPorReglas("cual es el pvp del actron 600?", [])).toEqual({
      intencion: "producto",
      busqueda: "actron 600",
    });
  });

  it("repregunta otra presentación del mismo producto", () => {
    expect(repreguntaDeProducto("y de 600", ["tienen ibuprofeno 400?"])).toBe(
      "ibuprofeno 600",
    );
    expect(repreguntaDeProducto("y de 600", [])).toBeNull();
  });

  it("una lista con cantidades, sin «agregame»", () => {
    expect(
      interpretarPorReglas("2 actron 600\n3 ibupirac 400", []),
    ).toMatchObject({ intencion: "pedir" });
  });

  it("elige una de las opciones que le mostró", () => {
    const opciones =
      "De «actron 600» hay varias opciones, decime cuál querés:\n• Actron 600 cáps. x 10 — $ 3.091,00 · stock alto\n• Actron 600 cáps. x 20 — $ 5.900,00 · stock medio";
    expect(opcionElegida("el de 20", opciones)).toEqual({
      busqueda: "actron 600 caps x 20",
      cantidad: 1,
    });
    expect(opcionElegida("dame 3 del primero", opciones)).toEqual({
      busqueda: "actron 600 caps x 10",
      cantidad: 3,
    });
    // Sin las opciones antes, no es una elección.
    expect(opcionElegida("el de 20", "Hola")).toBeNull();
    // "600" está en las dos: no elige ninguna.
    expect(opcionElegida("el de 600", opciones)).toBeNull();
  });
});

describe("repetir, devoluciones y descuentos por cantidad (DRO-40)", () => {
  it.each([
    ["mandame lo mismo que la semana pasada", { intencion: "repetir" }],
    ["repetime el ultimo pedido", { intencion: "repetir" }],
    ["lo de siempre porfa", { intencion: "repetir" }],
    ["quiero repetir el pedido 41", { intencion: "repetir", numero: 41 }],
    [
      "me llego vencido un ibupirac",
      { intencion: "devolucion", llegoMal: true },
    ],
    [
      "llegaron rotas 2 cajas de actron",
      { intencion: "devolucion", llegoMal: true },
    ],
    [
      "tengo 3 cajas vencidas de tafirol",
      { intencion: "devolucion", llegoMal: true },
    ],
    ["aceptan devoluciones de vencidos?", { intencion: "devolucion" }],
    [
      "me hacen un descuento si pido 100 cajas?",
      { intencion: "ofertas", porCantidad: true },
    ],
    [
      "tienen descuento por cantidad?",
      { intencion: "ofertas", porCantidad: true },
    ],
    [
      "hay escalonados en el actron?",
      { intencion: "ofertas", porCantidad: true, busqueda: "actron" },
    ],
    [
      "si llevo 10 tafirol me hacen precio?",
      { intencion: "ofertas", porCantidad: true, busqueda: "tafirol" },
    ],
    // Lo de antes no cambia.
    ["me falto un producto en el pedido", { intencion: "persona" }],
    ["que tengo vencido?", { intencion: "cuenta" }],
    ["que ofertas tienen?", { intencion: "ofertas" }],
  ])("«%s»", (mensaje, esperado) => {
    expect(interpretarPorReglas(mensaje, [])).toEqual(esperado);
  });

  it("si le llegó mal, no gasta la IA en entenderlo", () => {
    expect(sinDudasPorReglas({ intencion: "devolucion", llegoMal: true })).toBe(
      true,
    );
    expect(sinDudasPorReglas({ intencion: "devolucion" })).toBe(false);
  });

  it("descuentos por cantidad: sólo las escalonadas y las de cantidad", () => {
    const escalonada = {
      tipo: "TIERED",
      detalle: ["Llevando 10 o más: 10 %", "Llevando 50 o más: 15 %"],
    };
    const texto = textoDeOfertasPorCantidad([
      producto(1, "Actron 600", "x 10", "309100", { ofertas: [escalonada] }),
      producto(2, "Tafirol 1 g", "x 24", "250000", {
        ofertas: [{ tipo: "PERCENT", detalle: ["10 %"] }],
      }),
    ]);
    expect(texto).toContain("Descuentos por cantidad");
    expect(texto).toContain("Llevando 10 o más: 10 %, Llevando 50 o más: 15 %");
    expect(texto).not.toContain("Tafirol");
    expect(textoDeOfertasPorCantidad([], "actron")).toBe(
      "Ahora «actron» no tiene descuento por cantidad cargado en el catálogo.",
    );
  });

  it.each([
    [
      { intencion: "repetir", numero: "41" },
      { intencion: "repetir", numero: 41 },
    ],
    [{ intencion: "repetir", numero: null }, { intencion: "repetir" }],
    [
      { intencion: "devolucion", detalle: true },
      { intencion: "devolucion", llegoMal: true },
    ],
    [{ intencion: "devolucion", detalle: false }, { intencion: "devolucion" }],
    [
      { intencion: "ofertas", busqueda: "actron", criterio: "por_cantidad" },
      { intencion: "ofertas", busqueda: "actron", porCantidad: true },
    ],
  ])("la IA: %j", async (salida, esperado) => {
    const llamar = (async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(salida) } }],
        }),
      )) as unknown as typeof fetch;
    await expect(
      interpretarConIa(
        {
          url: "https://ia.ejemplo",
          modelo: "modelo-de-prueba",
          modeloEntender: "modelo-liviano",
          clave: "clave",
          razonamiento: null,
          redactar: true,
        },
        "mensaje",
        [],
        llamar,
      ),
    ).resolves.toEqual(esperado);
  });
});
