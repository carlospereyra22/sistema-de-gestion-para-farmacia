import { configuracionIa, configuracionIaDeGestion } from "../ia/ia-cadena";
import {
  aCentavos,
  accionPosible,
  busquedaAflojada,
  busquedasPosibles,
  coincidencias,
  completarConElMensaje,
  enSingular,
  productoExacto,
  productoPorPalabras,
  sinRepetir,
  rangoDelPeriodo,
  estadosDelMensaje,
  SIN_ENTREGAR,
  clienteDeLaCharla,
  esSeguimientoDeCuenta,
  NO_TE_ENTENDI,
  pideLaAyuda,
  SALUDO,
  esSaludo,
  esAgradecimiento,
} from "./asistente-gestion-reglas";
import { ordenarProductos } from "./asistente-gestion.service";

const farmacias = [
  { id: "1", nombre: "Farmacia San Martín" },
  { id: "2", nombre: "Farmacia San Martín 2" },
  { id: "3", nombre: "Farmacia Central" },
  { id: "4", nombre: "Farmacia Martinez" },
];

describe("coincidencias", () => {
  it("encuentra sin tildes, sin mayúsculas y sin la palabra farmacia", () => {
    expect(
      coincidencias(farmacias, "la farmacia central").map((f) => f.id),
    ).toEqual(["3"]);
  });

  it("con un nombre exacto no pregunta por los parecidos", () => {
    expect(coincidencias(farmacias, "san martin").map((f) => f.id)).toEqual([
      "1",
    ]);
  });

  it("varios si la búsqueda no alcanza", () => {
    expect(coincidencias(farmacias, "san").map((f) => f.id)).toEqual([
      "1",
      "2",
    ]);
  });

  it("las palabras tienen que empezar una palabra del nombre", () => {
    // «martin» no es «Martinez» entero, pero empieza esa palabra: entra.
    expect(coincidencias(farmacias, "martin").map((f) => f.id)).toEqual([
      "1",
      "2",
      "4",
    ]);
    expect(coincidencias(farmacias, "artin")).toEqual([]);
  });

  it("sin palabras útiles no encuentra nada", () => {
    expect(coincidencias(farmacias, "farmacia")).toEqual([]);
  });
});

describe("búsquedas de productos (actrones es Actron)", () => {
  it.each([
    ["actrones", "actron"],
    ["ibuprofenos", "ibuprofeno"],
    ["amoxicilinas", "amoxicilina"],
    ["ibupirac", "ibupirac"],
    ["400", "400"],
    ["gas", "gas"],
  ])("%s → %s", (palabra, singular) => {
    expect(enSingular(palabra)).toBe(singular);
  });

  it("lenguaje natural: saca las palabras de relleno", () => {
    expect(busquedasPosibles("cajas de agiolax de 100")[0]).toBe("agiolax 100");
    expect(busquedasPosibles("el actron de 600 unidades")[0]).toBe(
      "actron 600",
    );
  });

  it("prueba tal cual, en singular y por último sólo la marca", () => {
    const busquedas = busquedasPosibles("Actrones 600 mg");
    // Como el chat del catálogo: la unidad se junta al número.
    expect(busquedas[0]).toBe("actrones 600mg");
    expect(busquedas).toContain("actron 600");
    expect(busquedas.at(-1)).toBe("actron");
  });

  it("aflojada: encontró sólo con una palabra de una búsqueda más larga (SISTEMA-164)", () => {
    // «ibuprofeno 600» encontró los ACTRON por «ibuprofeno»: mirar el padrón.
    expect(busquedaAflojada("precio del ibuprofeno 600", "ibuprofeno")).toBe(
      true,
    );
    expect(busquedaAflojada("ibuprofeno 600", "ibuprofeno 600")).toBe(false);
    // Una palabra sola no se aflojó.
    expect(busquedaAflojada("tafirol", "tafirol")).toBe(false);
  });
});

describe("nombre pegado del catálogo", () => {
  it("saca la presentación repetida", () => {
    expect(sinRepetir("AGIOLAX env.x 100 g env.x 100 g")).toBe(
      "agiolax env x 100 g",
    );
    expect(
      sinRepetir(
        "ASPIRINA 500 VENT-3 500mg blist.x10 ×10comp. 500mg blist.x10 ×10comp.",
      ),
    ).toBe("aspirina 500 vent 3 500mg blist x10 x10comp");
    expect(sinRepetir("actron 600")).toBe("actron 600");
  });

  it("elige el que se llama exactamente así", () => {
    const productos = [
      { id: "1", name: "AGIOLAX env.x 100 g", presentation: "env.x 100 g" },
      { id: "2", name: "AGIOLAX env.x 250 g", presentation: "env.x 250 g" },
    ];
    expect(
      productoExacto(productos, "AGIOLAX env.x 100 g env.x 100 g")?.id,
    ).toBe("1");
    expect(productoExacto(productos, "agiolax")).toBeNull();
  });

  it("los productos reales del pedido de Farmacia Belgrano", () => {
    const catalogo = [
      ["AGIOLAX env.x 100 g", "env.x 100 g"],
      ["AGIOLAX env.x 250 g", "env.x 250 g"],
      ["AGLIPTIN MET 50/1000 mg comp.x 30", "50/1000 mg comp.x 30"],
      ["AGLIPTIN MET 50/1000 mg comp.x 60", "50/1000 mg comp.x 60"],
      ["AGUA DESTILADA GEMEPE a.x 100 x 10 ml", "a.x 100 x 10 ml"],
      ["AGUA DESTILADA GEMEPE a.x 100 x 3 ml", "a.x 100 x 3 ml"],
    ].map(([name, presentation]) => ({
      name: name!,
      presentation: presentation!,
    }));
    // Como los escribió (pegados de la pantalla, con «×» y repetidos).
    expect(
      productoExacto(catalogo, "AGIOLAX env.x 100 g env.x 100 g")?.name,
    ).toBe("AGIOLAX env.x 100 g");
    expect(
      productoExacto(
        catalogo,
        "AGLIPTIN MET 50/1000 mg comp.x 60 50/1000 mg comp.x 60",
      )?.name,
    ).toBe("AGLIPTIN MET 50/1000 mg comp.x 60");
    expect(
      productoExacto(
        catalogo,
        "AGUA DESTILADA GEMEPE a.x 100 × 10 ml a.x 100 × 10 ml",
      )?.name,
    ).toBe("AGUA DESTILADA GEMEPE a.x 100 x 10 ml");
    // Como los dejó la IA (sin repetir).
    expect(
      productoExacto(catalogo, "AGUA DESTILADA GEMEPE a.x 100 × 10 ml")?.name,
    ).toBe("AGUA DESTILADA GEMEPE a.x 100 x 10 ml");
  });
});

describe("elegir por lo que escribió (lenguaje natural)", () => {
  const catalogo = [
    ["AGUA DESTILADA GEMEPE a.x 100 x 3 ml", "a.x 100 x 3 ml"],
    ["AGUA DESTILADA GEMEPE a.x 100 x 5 ml", "a.x 100 x 5 ml"],
    ["AGUA DESTILADA GEMEPE a.x 100 x 10 ml", "a.x 100 x 10 ml"],
    ["AGIOLAX env.x 100 g", "env.x 100 g"],
    ["AGIOLAX env.x 250 g", "env.x 250 g"],
    ["ACTRON", "cáps.gelat.blanda x 10"],
    ["ACTRON 600", "cáps.gelat.blanda x 10"],
  ].map(([name, presentation]) => ({
    name: name!,
    presentation: presentation!,
  }));

  it.each([
    ["agua destilada gemepe 10 ml", "AGUA DESTILADA GEMEPE a.x 100 x 10 ml"],
    ["cajas de agua destilada de 5 ml", "AGUA DESTILADA GEMEPE a.x 100 x 5 ml"],
    ["agiolax de 250", "AGIOLAX env.x 250 g"],
    ["actrones 600", "ACTRON 600"],
  ])("%s → %s", (busqueda, nombre) => {
    expect(productoPorPalabras(catalogo, busqueda)?.name).toBe(nombre);
  });

  it("si no alcanza para distinguir, no adivina", () => {
    expect(productoPorPalabras(catalogo, "agua destilada")).toBeNull();
    expect(productoPorPalabras(catalogo, "actron")).toBeNull();
  });
});

describe("lo que escribió el usuario manda sobre el resumen de la IA", () => {
  it("recupera la presentación que la IA se comió", () => {
    expect(
      completarConElMensaje(
        [
          { busqueda: "agua destilada gemepe", cantidad: 3 },
          { busqueda: "actron", cantidad: 10 },
        ],
        [
          { busqueda: "cajas de agua destilada gemepe de 10 ml", cantidad: 3 },
          { busqueda: "actrones", cantidad: 10 },
        ],
      ),
    ).toEqual([
      { busqueda: "cajas de agua destilada gemepe de 10 ml", cantidad: 3 },
      { busqueda: "actron", cantidad: 10 },
    ]);
  });
});

describe("no confunde renglones del mismo producto", () => {
  it("«10 ibuprofeno 400, 2 ibuprofeno»: el de 2 queda como está", () => {
    expect(
      completarConElMensaje(
        [
          { busqueda: "ibuprofeno 400", cantidad: 10 },
          { busqueda: "ibuprofeno", cantidad: 2 },
        ],
        [
          { busqueda: "ibuprofeno 400", cantidad: 10 },
          { busqueda: "ibuprofeno", cantidad: 2 },
        ],
      ).map((r) => r.busqueda),
    ).toEqual(["ibuprofeno 400", "ibuprofeno"]);
  });
});

describe("aCentavos", () => {
  it.each([
    [50000, "5000000"],
    ["50.000", "5000000"],
    ["$ 1.234,56", "123456"],
    ["50000,5", "5000050"],
    ["1234.56", "123456"],
    ["50 mil", "5000000"],
    ["2,5k", "250000"],
    ["12k", "1200000"],
    [12500.5, "1250050"],
  ])("%p → %p", (valor, centavos) => {
    expect(aCentavos(valor)).toBe(centavos);
  });

  it("nada que no sea un importe positivo", () => {
    expect(aCentavos(null)).toBeNull();
    expect(aCentavos(0)).toBeNull();
    expect(aCentavos(-5)).toBeNull();
    expect(aCentavos("mucho")).toBeNull();
  });
});

describe("rangoDelPeriodo", () => {
  // Lunes 7/12/2026 a las 10 de Argentina.
  const ahora = new Date("2026-12-07T13:00:00Z");

  it("hoy, ayer y la semana desde el lunes", () => {
    expect(rangoDelPeriodo("hoy", ahora)).toEqual({
      desde: "2026-12-07",
      hasta: "2026-12-07",
    });
    expect(rangoDelPeriodo("ayer", ahora)).toEqual({
      desde: "2026-12-06",
      hasta: "2026-12-06",
    });
    expect(rangoDelPeriodo("semana", ahora)).toEqual({
      desde: "2026-12-07",
      hasta: "2026-12-07",
    });
    expect(rangoDelPeriodo("semana", new Date("2026-12-10T13:00:00Z"))).toEqual(
      {
        desde: "2026-12-07",
        hasta: "2026-12-10",
      },
    );
  });

  it("el mes y el mes pasado", () => {
    expect(rangoDelPeriodo("mes", ahora)).toEqual({
      desde: "2026-12-01",
      hasta: "2026-12-07",
    });
    expect(rangoDelPeriodo("mes_pasado", ahora)).toEqual({
      desde: "2026-11-01",
      hasta: "2026-11-30",
    });
  });

  it("a la noche de Argentina sigue siendo el mismo día", () => {
    // 23:30 del 7/12 en Argentina son las 2:30 del 8/12 en UTC.
    expect(rangoDelPeriodo("hoy", new Date("2026-12-08T02:30:00Z")).desde).toBe(
      "2026-12-07",
    );
  });
});

describe("accionPosible", () => {
  it("las mismas reglas que el módulo de ofertas", () => {
    expect(accionPosible("DRAFT", "publicar")).toBe(true);
    expect(accionPosible("PUBLISHED", "pausar")).toBe(true);
    expect(accionPosible("PAUSED", "pausar")).toBe(false);
    expect(accionPosible("PAUSED", "reanudar")).toBe(true);
    expect(accionPosible("PAUSED", "finalizar")).toBe(true);
    expect(accionPosible("FINISHED", "finalizar")).toBe(false);
  });
});

describe("ordenarProductos", () => {
  it("primero los que tienen todas las palabras y el nombre más corto", () => {
    const productos = [
      { name: "Ibuprofeno 400 suspensión pediátrica", presentation: null },
      { name: "Ibupirac", presentation: "400 mg x 20" },
      { name: "Ibuprofeno 400", presentation: "x 10" },
      { name: "Ibuprofeno", presentation: "600 mg" },
    ];
    expect(
      ordenarProductos(productos, "ibuprofeno 400").map((p) => p.name),
    ).toEqual([
      "Ibuprofeno 400",
      "Ibuprofeno 400 suspensión pediátrica",
      // Una palabra cada uno: el de nombre más corto.
      "Ibupirac",
      "Ibuprofeno",
    ]);
  });
});

describe("configuracionIaDeGestion", () => {
  it("usa GESTION_IA_* si están", () => {
    const entorno = {
      GESTION_IA_URL: "https://gestion.ejemplo/v1/",
      GESTION_IA_MODELO: "modelo-gestion",
      GESTION_IA_2_URL: "https://respaldo.ejemplo",
      GESTION_IA_2_MODELO: "otro",
      CHAT_IA_URL: "https://chat.ejemplo",
      CHAT_IA_MODELO: "modelo-chat",
    };
    const config = configuracionIaDeGestion(entorno);
    expect(config?.url).toBe("https://gestion.ejemplo/v1");
    expect(config?.modelo).toBe("modelo-gestion");
    expect(config?.otros?.map((s) => s.modelo)).toEqual(["otro"]);
  });

  it("sin GESTION_IA_* usa los del chat del catálogo", () => {
    const config = configuracionIaDeGestion({
      CHAT_IA_URL: "https://chat.ejemplo",
      CHAT_IA_MODELO: "modelo-chat",
    });
    expect(config?.modelo).toBe("modelo-chat");
  });

  it("sin ninguno, sin IA", () => {
    expect(configuracionIaDeGestion({})).toBeNull();
  });

  it("el catálogo sigue leyendo sólo CHAT_IA_*", () => {
    expect(
      configuracionIa({
        GESTION_IA_URL: "https://gestion.ejemplo",
        GESTION_IA_MODELO: "modelo-gestion",
      }),
    ).toBeNull();
  });

  it("cada asistente apaga su redacción por separado", () => {
    const config = configuracionIaDeGestion({
      GESTION_IA_URL: "https://gestion.ejemplo",
      GESTION_IA_MODELO: "m",
      GESTION_IA_REDACTAR: "off",
      CHAT_IA_REDACTAR: "on",
    });
    expect(config?.redactar).toBe(false);
  });
});

describe("estadosDelMensaje (SISTEMA-137)", () => {
  it("pendientes o sin entregar son todos los que faltan entregar", () => {
    expect(estadosDelMensaje("¿Qué pedidos están pendientes?")).toEqual([
      ...SIN_ENTREGAR,
    ]);
    expect(estadosDelMensaje("pedidos sin entregar")).toEqual([
      ...SIN_ENTREGAR,
    ]);
  });

  it("cada estado por su nombre, de preventa y del catálogo", () => {
    expect(estadosDelMensaje("¿qué pedidos están en reparto?")).toEqual([
      "IN_DELIVERY",
    ]);
    expect(estadosDelMensaje("pedidos por confirmar")).toEqual(["RECEIVED"]);
    expect(estadosDelMensaje("los cancelados")).toEqual([
      "CANCELLED",
      "REJECTED",
    ]);
    expect(estadosDelMensaje("¿qué pedidos entregamos?")).toEqual([
      "DELIVERED",
    ]);
  });

  it("sin estado, null", () => {
    expect(estadosDelMensaje("pedidos de Juan Pérez")).toBeNull();
  });
});

describe("seguimiento de la cuenta de un cliente (SISTEMA-137)", () => {
  it.each([
    "esta vencida ?",
    "¿Está vencida?",
    "¿y cuánto debe?",
    "¿tiene compras sin pagar?",
    "¿cuánto tiene de fiado?",
    "¿está al día?",
  ])("«%s» es una pregunta sobre la cuenta", (mensaje) => {
    expect(esSeguimientoDeCuenta(mensaje)).toBe(true);
  });

  it.each([
    "hola",
    "¿qué ofertas hay activas?",
    "armame una venta con 10 actron",
  ])("«%s» no lo es", (mensaje) => {
    expect(esSeguimientoDeCuenta(mensaje)).toBe(false);
  });

  it("toma el cliente más reciente de la charla, con el nombre más largo", () => {
    const nombres = ["Juan Pérez", "Juan Pérez Gómez", "Clínica Norte"];
    expect(
      clienteDeLaCharla(
        [
          { texto: "¿cuánto debe Clínica Norte?" },
          { texto: "de cuanto es la deuda de juan perez gomez ?" },
          { texto: "Juan Pérez Gómez: saldo $ 63.288,55." },
        ],
        nombres,
      ),
    ).toBe("Juan Pérez Gómez");
    expect(clienteDeLaCharla([{ texto: "hola" }], nombres)).toBeNull();
  });

  it("cuando no entiende contesta corto, sin la lista de todo", () => {
    expect(NO_TE_ENTENDI.length).toBeLessThan(220);
    expect(NO_TE_ENTENDI).toContain("ayuda");
  });
});

describe("coincidencias con texto de más (SISTEMA-137)", () => {
  const clientes = [
    { id: "1", nombre: "Juan Pérez" },
    { id: "2", nombre: "Juan Pérez Gómez" },
    { id: "3", nombre: "Clínica Norte" },
  ];

  it("encuentra el cliente cuyo nombre entero está dentro de la búsqueda", () => {
    expect(
      coincidencias(clientes, "deuda de clinica norte").map((c) => c.id),
    ).toEqual(["3"]);
    expect(
      coincidencias(clientes, "saldo del señor juan perez gomez hoy").map(
        (c) => c.id,
      ),
    ).toEqual(["2"]);
  });

  it("sin nombre adentro no inventa", () => {
    expect(coincidencias(clientes, "deuda de clinica sur")).toEqual([]);
  });
});

describe("saludo corto y ayuda entera (SISTEMA-137)", () => {
  it.each(["ayuda", "¿qué podés hacer?", "como te uso", "¿qué sabés hacer?"])(
    "«%s» pide la lista entera",
    (mensaje) => {
      expect(pideLaAyuda(mensaje)).toBe(true);
    },
  );

  it.each(["hola", "buenas", "buen día"])("«%s» es un saludo", (mensaje) => {
    expect(pideLaAyuda(mensaje)).toBe(false);
  });

  it("el saludo es corto y dice cómo ver todo", () => {
    expect(SALUDO.length).toBeLessThan(220);
    expect(SALUDO).toContain("ayuda");
  });
});

describe("el saludo va sólo a un saludo (SISTEMA-146)", () => {
  it.each(["hola", "Hola!", "buen día", "buenas tardes", "hola, ¿cómo andás?"])(
    "«%s» es un saludo",
    (mensaje) => expect(esSaludo(mensaje)).toBe(true),
  );

  it.each([
    "necesito cargar un proveedor nuevo me enseñas?",
    "hola, necesito cargar un proveedor",
    "hola cuánto debe Juan Pérez",
    "gracias",
  ])("«%s» no es sólo un saludo", (mensaje) =>
    expect(esSaludo(mensaje)).toBe(false),
  );

  it.each(["gracias", "¡Muchas gracias!", "dale, perfecto", "ok listo"])(
    "«%s» es un agradecimiento",
    (mensaje) => expect(esAgradecimiento(mensaje)).toBe(true),
  );

  it("un pedido no es un agradecimiento", () => {
    expect(esAgradecimiento("dale, cobrale 5000 a Juan")).toBe(false);
  });
});
