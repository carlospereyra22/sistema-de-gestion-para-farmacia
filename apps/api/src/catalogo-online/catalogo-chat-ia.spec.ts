import {
  cadenaDeModelos,
  configuracionIa,
  esperaDelServicio,
  IaLimitada,
  interpretarConIa,
  libreDelServicio,
  numerosRespaldados,
  olvidarTopes,
  problemaConElBoton,
  redactarConIa,
  type ParaRedactar,
} from "./catalogo-chat-ia";

const configuracion = {
  url: "https://ia.ejemplo",
  modelo: "modelo-de-prueba",
  modeloEntender: "modelo-liviano",
  clave: "clave",
  razonamiento: null,
  redactar: true,
};
const aprendidas = [{ id: "r1", question: "¿Hacen envíos al interior?" }];

/** Un `fetch` falso que devuelve lo que "contestó" el modelo. */
function contesta(contenido: string, ok = true) {
  const llamadas: { url: string; cuerpo: Record<string, unknown> }[] = [];
  const llamar = (async (url: string, init?: RequestInit) => {
    llamadas.push({
      url,
      cuerpo: JSON.parse(String(init?.body)) as Record<string, unknown>,
    });
    return new Response(
      JSON.stringify({ choices: [{ message: { content: contenido } }] }),
      { status: ok ? 200 : 500 },
    );
  }) as unknown as typeof fetch;
  return { llamar, llamadas };
}

type Mensajes = { role: string; content: string }[];

/**
 * Un `fetch` falso donde `topeado` llegó a su tope por minuto y el otro
 * modelo contesta `contenido`.
 */
function topeado(modeloTopeado: string, contenido: string) {
  const modelos: string[] = [];
  const llamar = (async (_url: string, init?: RequestInit) => {
    const { model } = JSON.parse(String(init?.body)) as { model: string };
    modelos.push(model);
    if (model === modeloTopeado)
      return new Response("{}", {
        status: 429,
        headers: { "retry-after": "5" },
      });
    return new Response(
      JSON.stringify({ choices: [{ message: { content: contenido } }] }),
    );
  }) as unknown as typeof fetch;
  return { llamar, modelos };
}

describe("IA opcional del asistente (DRO-39)", () => {
  beforeEach(() => olvidarTopes());
  it("sin URL o sin modelo no se usa; CHAT_IA_REDACTAR=off sólo entiende", () => {
    expect(configuracionIa({})).toBeNull();
    expect(configuracionIa({ CHAT_IA_URL: "https://x" })).toBeNull();
    expect(
      configuracionIa({
        CHAT_IA_URL: "http://localhost:11434/v1/",
        CHAT_IA_MODELO: "llama3.1",
      }),
    ).toEqual({
      url: "http://localhost:11434/v1",
      modelo: "llama3.1",
      modeloEntender: "llama3.1",
      clave: null,
      razonamiento: null,
      redactar: true,
    });
    expect(
      configuracionIa({
        CHAT_IA_URL: "https://x",
        CHAT_IA_MODELO: "grande",
        CHAT_IA_MODELO_ENTENDER: "chico",
        CHAT_IA_RAZONAMIENTO: "LOW",
      }),
    ).toMatchObject({
      modelo: "grande",
      modeloEntender: "chico",
      razonamiento: "low",
    });
    expect(
      configuracionIa({
        CHAT_IA_URL: "https://x",
        CHAT_IA_MODELO: "m",
        CHAT_IA_REDACTAR: "off",
      })?.redactar,
    ).toBe(false);
  });

  describe("entender", () => {
    it("pide JSON con la clave y devuelve lo que entendió", async () => {
      const { llamar, llamadas } = contesta(
        '{"intencion":"producto","busqueda":"ibuprofeno 400","respuestaId":null}',
      );
      await expect(
        interpretarConIa(
          configuracion,
          "che tenés ibu de 400?",
          aprendidas,
          llamar,
        ),
      ).resolves.toEqual({
        intencion: "producto",
        busqueda: "ibuprofeno 400",
      });
      expect(llamadas[0]!.url).toBe("https://ia.ejemplo/chat/completions");
      // Entiende con el modelo liviano.
      expect(llamadas[0]!.cuerpo).toMatchObject({
        model: "modelo-liviano",
        temperature: 0,
        response_format: { type: "json_object" },
      });
    });

    it("entiende cuenta, ofertas, catálogo y consultas generales", async () => {
      for (const [contenido, esperado] of [
        ['{"intencion":"cuenta"}', { intencion: "cuenta" }],
        [
          '{"intencion":"ofertas","busqueda":"bago"}',
          { intencion: "ofertas", busqueda: "bago" },
        ],
        ['{"intencion":"ofertas","busqueda":null}', { intencion: "ofertas" }],
        ['{"intencion":"catalogo"}', { intencion: "catalogo" }],
        [
          '{"intencion":"general","busqueda":"amoxicilina"}',
          { intencion: "general", busqueda: "amoxicilina" },
        ],
      ] as const)
        await expect(
          interpretarConIa(configuracion, "x", [], contesta(contenido).llamar),
        ).resolves.toEqual(esperado);
    });

    it("entiende el pedido de un remito o una factura con su número", async () => {
      for (const [contenido, esperado] of [
        [
          '{"intencion":"comprobante","documento":"remito","comprobante":"R0001-00000002"}',
          {
            intencion: "comprobante",
            documento: "remito",
            comprobante: { punto: 1, numero: 2 },
          },
        ],
        [
          '{"intencion":"comprobante","documento":"Factura","comprobante":12,"numero":null}',
          {
            intencion: "comprobante",
            documento: "factura",
            comprobante: { numero: 12 },
          },
        ],
        [
          '{"intencion":"comprobante","documento":"pdf","comprobante":"ninguno","numero":"40"}',
          { intencion: "comprobante", numero: 40 },
        ],
        [
          '{"intencion":"comprobante","comprobante":"0000-00000000"}',
          { intencion: "comprobante" },
        ],
      ] as const)
        await expect(
          interpretarConIa(configuracion, "x", [], contesta(contenido).llamar),
        ).resolves.toEqual(esperado);
    });

    it("con el botón de un comprobante, la IA tiene que nombrarlo y no negarlo", () => {
      const documento = { nombre: "Remito R 0001-00000023" };
      expect(
        problemaConElBoton(
          "Te paso el Remito R 0001-00000023: abrilo con el botón y guardalo en PDF.",
          documento,
        ),
      ).toBeNull();
      expect(
        problemaConElBoton(
          "No podemos enviarte el PDF por aquí, pero paso la solicitud al equipo.",
          documento,
        ),
      ).toMatch(/no nombra/);
      // Mal escrito tampoco: "Remoto".
      expect(
        problemaConElBoton(
          "Abrí el Remoto R 0001-00000023 con el botón de abajo.",
          documento,
        ),
      ).toMatch(/no nombra/);
      expect(
        problemaConElBoton(
          "El remito R0001-00000023 no te lo puedo mandar por acá.",
          documento,
        ),
      ).toMatch(/no se puede pasar/);
    });

    it("manda la charla de antes y entiende el detalle y el número del pedido", async () => {
      const { llamar, llamadas } = contesta(
        '{"intencion":"pedido","detalle":true,"numero":"40","busqueda":null}',
      );
      await expect(
        interpretarConIa(configuracion, "y el 40 que tenia?", [], llamar, [
          { quien: "farmacia", texto: "como va mi pedido" },
          { quien: "asistente", texto: "Tu último pedido: N.º 41" },
        ]),
      ).resolves.toEqual({ intencion: "pedido", detalle: true, numero: 40 });
      const mensajes = llamadas[0]!.cuerpo.messages as Mensajes;
      expect(mensajes).toHaveLength(3);
      expect(mensajes[1]!.content).toContain("Cliente: como va mi pedido");
      expect(mensajes[1]!.content).toContain("Asistente: Tu último pedido");
      expect(mensajes[2]!.content).toContain("y el 40 que tenia?");
      // Un número que no sirve se ignora.
      await expect(
        interpretarConIa(
          configuracion,
          "mis pedidos",
          [],
          contesta('{"intencion":"pedido","detalle":false,"numero":"abc"}')
            .llamar,
        ),
      ).resolves.toEqual({ intencion: "pedido" });
    });

    it("acepta el JSON envuelto en texto y sólo ids de respuestas que existen", async () => {
      await expect(
        interpretarConIa(
          configuracion,
          "mandan a otras ciudades?",
          aprendidas,
          contesta('```json\n{"intencion":"aprendida","respuestaId":"r1"}\n```')
            .llamar,
        ),
      ).resolves.toEqual({ intencion: "aprendida", respuestaId: "r1" });
      await expect(
        interpretarConIa(
          configuracion,
          "x",
          aprendidas,
          contesta('{"intencion":"aprendida","respuestaId":"inventado"}')
            .llamar,
        ),
      ).resolves.toBeNull();
    });

    it("si falla, tarda o contesta cualquier cosa, devuelve null (siguen las reglas)", async () => {
      await expect(
        interpretarConIa(configuracion, "x", [], contesta("{}", false).llamar),
      ).resolves.toBeNull();
      await expect(
        interpretarConIa(configuracion, "x", [], contesta("no sé").llamar),
      ).resolves.toBeNull();
      await expect(
        interpretarConIa(
          configuracion,
          "x",
          [],
          contesta('{"intencion":"comprar"}').llamar,
        ),
      ).resolves.toBeNull();
      const sinRed = (async () => {
        throw new Error("sin red");
      }) as unknown as typeof fetch;
      await expect(
        interpretarConIa(configuracion, "x", [], sinRed),
      ).resolves.toBeNull();
    });
  });

  it("si el servicio llegó a su tope por minuto, avisa cuánto esperar", async () => {
    const limitado = (async () =>
      new Response("{}", {
        status: 429,
        headers: { "x-ratelimit-reset-tokens": "7.5s" },
      })) as unknown as typeof fetch;
    const error = await interpretarConIa(
      configuracion,
      "x",
      [],
      limitado,
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(IaLimitada);
    expect((error as IaLimitada).esperaMs).toBe(7500);
    expect(esperaDelServicio(new Headers({ "retry-after": "90" }))).toBe(
      30_000,
    );
    expect(
      esperaDelServicio(new Headers({ "x-ratelimit-reset-tokens": "1m2s" })),
    ).toBe(30_000);
    expect(esperaDelServicio(new Headers())).toBe(15_000);
  });

  it("si el modelo de entender está topeado, entiende el otro", async () => {
    const { llamar, modelos } = topeado(
      "modelo-liviano",
      '{"intencion":"saludo"}',
    );
    await expect(
      interpretarConIa(configuracion, "hola", [], llamar),
    ).resolves.toEqual({ intencion: "saludo" });
    expect(modelos).toEqual(["modelo-liviano", "modelo-de-prueba"]);
  });

  it("pide razonar poco si está configurado", async () => {
    const { llamar, llamadas } = contesta('{"intencion":"saludo"}');
    await interpretarConIa(
      { ...configuracion, razonamiento: "low" },
      "hola",
      [],
      llamar,
    );
    expect(llamadas[0]!.cuerpo.reasoning_effort).toBe("low");
  });

  it("sin razonar (tryflama, DRO-40): apaga el razonamiento", async () => {
    const { llamar, llamadas } = contesta('{"intencion":"saludo"}');
    await interpretarConIa(
      { ...configuracion, razonamiento: "no" },
      "hola",
      [],
      llamar,
    );
    expect(llamadas[0]!.cuerpo.thinking).toEqual({ type: "disabled" });
    expect(llamadas[0]!.cuerpo.reasoning_effort).toBeUndefined();
  });

  it("sin razonar en OpenRouter (Nemotron, SISTEMA-164): lo apaga con el campo de OpenRouter", async () => {
    const { llamar, llamadas } = contesta('{"intencion":"saludo"}');
    await interpretarConIa(
      {
        ...configuracion,
        url: "https://openrouter.ai/api/v1",
        razonamiento: "no",
      },
      "hola",
      [],
      llamar,
    );
    expect(llamadas[0]!.cuerpo.reasoning).toEqual({ enabled: false });
    expect(llamadas[0]!.cuerpo.thinking).toBeUndefined();
  });

  describe("redactar", () => {
    const nbsp = "\u00a0";
    const entrada: ParaRedactar = {
      drogueria: "Droguería Norte",
      farmacia: "Farmacia Central",
      usuario: "Ana",
      intencion: "su cuenta corriente",
      datos: `Tenés $${nbsp}49.473,02 por pagar en 1 comprobante:\n• Remito R 0001-00000041 (pedido N.º 41) — $${nbsp}49.473,02 · vence el 10/12`,
      generales: "Horario de atención: Lunes a viernes de 8:00 a 17:00.",
      historial: [{ quien: "farmacia", texto: "hola" }],
      mensaje: "me pasas los remitos que me faltan pagar?",
    };

    it("devuelve el texto natural si cada número está en los datos", async () => {
      const { llamar, llamadas } = contesta(
        JSON.stringify({
          respuesta:
            "Te queda **un** remito por pagar: el R 0001-00000041 del pedido 41, por $ 49.473,02, que vence el 10/12. Lo podés ver e imprimir en Mi cuenta.",
          resuelto: true,
        }),
      );
      await expect(
        redactarConIa(configuracion, entrada, llamar),
      ).resolves.toEqual({
        respuesta:
          "Te queda un remito por pagar: el R 0001-00000041 del pedido 41, por $ 49.473,02, que vence el 10/12. Lo podés ver e imprimir en Mi cuenta.",
        resuelto: true,
      });
      // Redacta con el modelo grande.
      expect(llamadas[0]!.cuerpo.model).toBe("modelo-de-prueba");
      const mensajes = llamadas[0]!.cuerpo.messages as Mensajes;
      expect(mensajes[0]!.role).toBe("system");
      expect(mensajes[0]!.content).toContain("Droguería Norte");
      expect(mensajes[0]!.content).toContain("R 0001-00000041");
      // La charla va como turnos y el mensaje nuevo al final.
      expect(mensajes.slice(1).map((m) => m.role)).toEqual(["user", "user"]);
      expect(mensajes[2]!.content).toBe(entrada.mensaje);
    });

    it("si inventa un número, se descarta (va la respuesta del sistema)", async () => {
      const motivos: string[] = [];
      await expect(
        redactarConIa(
          configuracion,
          entrada,
          contesta(
            JSON.stringify({
              respuesta: "Debés $ 52.000,00 y vence el 15/12.",
              resuelto: true,
            }),
          ).llamar,
          (motivo) => motivos.push(motivo),
        ),
      ).resolves.toBeNull();
      expect(motivos).toEqual([
        'escribió "52.000,00", que no está en los datos',
      ]);
    });

    it("si el servicio rechaza el JSON, usa el texto directo del reintento", async () => {
      let llamada = 0;
      const llamar = (async () => {
        llamada++;
        if (llamada === 1)
          return new Response('{"error":{"code":"json_validate_failed"}}', {
            status: 400,
          });
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    "No tengo ese dato. Le paso la consulta al equipo y le respondemos por acá.",
                },
              },
            ],
          }),
        );
      }) as unknown as typeof fetch;
      await expect(
        redactarConIa(configuracion, entrada, llamar),
      ).resolves.toEqual({
        // Y a la farmacia, siempre de vos.
        respuesta:
          "No tengo ese dato. Paso la consulta al equipo y te respondemos por acá.",
        resuelto: null,
      });
      expect(llamada).toBe(2);
    });

    it("si el modelo de redactar está topeado, redacta el otro", async () => {
      const { llamar, modelos } = topeado(
        "modelo-de-prueba",
        JSON.stringify({
          respuesta: "Hola Ana, ¿en qué te ayudo?",
          resuelto: true,
        }),
      );
      await expect(
        redactarConIa(configuracion, entrada, llamar),
      ).resolves.toEqual({
        respuesta: "Hola Ana, ¿en qué te ayudo?",
        resuelto: true,
      });
      expect(modelos).toEqual(["modelo-de-prueba", "modelo-liviano"]);
    });

    it("si los dos modelos están topeados, avisa cuánto esperar", async () => {
      const limitado = (async () =>
        new Response("{}", {
          status: 429,
          headers: { "retry-after": "5" },
        })) as unknown as typeof fetch;
      const error = await redactarConIa(configuracion, entrada, limitado).catch(
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(IaLimitada);
      expect((error as IaLimitada).esperaMs).toBe(5000);
    });

    it("no redacta si está apagado, si falla o si se pasa de largo", async () => {
      await expect(
        redactarConIa(
          { ...configuracion, redactar: false },
          entrada,
          contesta('{"respuesta":"hola","resuelto":true}').llamar,
        ),
      ).resolves.toBeNull();
      await expect(
        redactarConIa(configuracion, entrada, contesta("{}", false).llamar),
      ).resolves.toBeNull();
      await expect(
        redactarConIa(
          configuracion,
          entrada,
          contesta(
            JSON.stringify({ respuesta: "a".repeat(1200), resuelto: true }),
          ).llamar,
        ),
      ).resolves.toBeNull();
    });
  });

  describe("control de números", () => {
    const fuentes = [
      "Total: $\u00a049.473,02 · pedido N.º 41 del 3/12 · de 8:00 a 17:00",
    ];

    it.each([
      ["El total es $ 49.473,02", true],
      ["Son unos $ 49.473", true],
      ["El pedido 41 del 3/12", true],
      ["Abrimos a las 8:00", true],
      ["Tenés 2 comprobantes", true],
      ["Sin números", true],
      ["El total es $ 49.000,00", false],
      ["El pedido 47", false],
      ["Vence el 5/12", false],
      // Un pedazo de otro número no vale.
      ["Son 473 pesos", false],
    ])("«%s» → %s", (respuesta, esperado) => {
      expect(numerosRespaldados(respuesta, fuentes)).toBe(esperado);
    });
  });

  describe("varios servicios en cadena (para sumar cupos)", () => {
    const conRespaldo = {
      ...configuracion,
      otros: [
        {
          url: "https://respaldo.ejemplo",
          modelo: "respaldo-grande",
          modeloEntender: "respaldo-grande",
          clave: "otra",
          razonamiento: null,
        },
      ],
    };

    it("un servicio caído no se reintenta y queda salteado un rato (DRO-42)", async () => {
      const entrada: ParaRedactar = {
        drogueria: "Droguería Norte",
        farmacia: "Farmacia Central",
        usuario: "Ana",
        intencion: "un saludo",
        datos: "",
        generales: "",
        historial: [],
        mensaje: "hola",
      };
      const pedidos: string[] = [];
      const llamar = (async (url: string) => {
        pedidos.push(url);
        if (url.startsWith("https://ia.ejemplo"))
          return new Response('{"error":"temporalmente fuera de línea"}', {
            status: 503,
          });
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    '{"respuesta":"Hola, ¿qué necesitás?","resuelto":true}',
                },
              },
            ],
          }),
        );
      }) as unknown as typeof fetch;
      await expect(
        redactarConIa(conRespaldo, entrada, llamar),
      ).resolves.toMatchObject({ respuesta: "Hola, ¿qué necesitás?" });
      // Al caído, una sola vez por modelo (sin el reintento sin modo JSON).
      expect(
        pedidos.filter((u) => u.startsWith("https://ia.ejemplo")),
      ).toHaveLength(2);
      pedidos.length = 0;
      await redactarConIa(conRespaldo, entrada, llamar);
      // El mensaje siguiente ya no le pide al caído.
      expect(pedidos).toEqual(["https://respaldo.ejemplo/chat/completions"]);
    });

    it("una clave rechazada (401) no se vuelve a probar en el mensaje siguiente (SISTEMA-137)", async () => {
      const entrada: ParaRedactar = {
        drogueria: "Droguería Norte",
        farmacia: "Farmacia Central",
        usuario: "Ana",
        intencion: "un saludo",
        datos: "",
        generales: "",
        historial: [],
        mensaje: "hola",
      };
      const pedidos: string[] = [];
      const llamar = (async (url: string) => {
        pedidos.push(url);
        if (url.startsWith("https://ia.ejemplo"))
          return new Response('{"message":"Invalid token"}', { status: 401 });
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    '{"respuesta":"Hola, ¿qué necesitás?","resuelto":true}',
                },
              },
            ],
          }),
        );
      }) as unknown as typeof fetch;
      await redactarConIa(conRespaldo, entrada, llamar);
      expect(
        pedidos.filter((u) => u.startsWith("https://ia.ejemplo")),
      ).toHaveLength(2);
      pedidos.length = 0;
      await redactarConIa(conRespaldo, entrada, llamar);
      expect(pedidos).toEqual(["https://respaldo.ejemplo/chat/completions"]);
    });

    it("con el plazo del mensaje vencido no le pide a nadie (DRO-42)", async () => {
      const { llamar, llamadas } = contesta('{"intencion":"saludo"}');
      await expect(
        interpretarConIa(
          { ...conRespaldo, hasta: Date.now() + 500 },
          "hola",
          [],
          llamar,
        ),
      ).resolves.toBeNull();
      expect(llamadas).toHaveLength(0);
    });

    it("cada pedido espera lo que queda del plazo, no más (DRO-42)", async () => {
      let esperado = 0;
      const llamar = (async (_url: string, init?: RequestInit) => {
        // Se corta por tiempo: el AbortSignal del pedido.
        await new Promise((_, rechazar) =>
          init?.signal?.addEventListener("abort", () => {
            esperado = Date.now() - inicio;
            rechazar(new DOMException("tardó", "TimeoutError"));
          }),
        );
        return new Response("{}");
      }) as unknown as typeof fetch;
      const inicio = Date.now();
      await expect(
        interpretarConIa(
          { ...configuracion, hasta: Date.now() + 2_600 },
          "hola",
          [],
          llamar,
        ),
      ).resolves.toBeNull();
      expect(esperado).toBeLessThan(4_000);
      // El tiempo que pasó dejó sin plazo al segundo modelo.
      expect(Date.now() - inicio).toBeLessThan(4_000);
    });

    it("lee hasta CHAT_IA_10_* (10 servicios) y no más allá (DRO-44)", () => {
      const entorno: NodeJS.ProcessEnv = {
        CHAT_IA_URL: "https://uno",
        CHAT_IA_MODELO: "m1",
      };
      for (let n = 2; n <= 11; n++) {
        entorno[`CHAT_IA_${n}_URL`] = `https://servicio-${n}`;
        entorno[`CHAT_IA_${n}_MODELO`] = `m${n}`;
      }
      const leida = configuracionIa(entorno);
      expect(leida?.otros?.map((s) => s.url)).toEqual(
        [2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `https://servicio-${n}`),
      );
    });

    it("lee los respaldos CHAT_IA_2_* a CHAT_IA_6_* en orden", () => {
      const leida = configuracionIa({
        CHAT_IA_URL: "https://uno",
        CHAT_IA_MODELO: "m1",
        CHAT_IA_2_URL: "https://dos/",
        CHAT_IA_2_MODELO: "m2",
        CHAT_IA_2_CLAVE: "c2",
        CHAT_IA_3_URL: "https://sin-modelo",
        CHAT_IA_4_URL: "https://cuatro",
        CHAT_IA_4_MODELO: "m4",
        CHAT_IA_4_MODELO_ENTENDER: "m4-chico",
      });
      expect(leida?.otros).toEqual([
        {
          url: "https://dos",
          modelo: "m2",
          modeloEntender: "m2",
          clave: "c2",
          razonamiento: null,
        },
        {
          url: "https://cuatro",
          modelo: "m4",
          modeloEntender: "m4-chico",
          clave: null,
          razonamiento: null,
        },
      ]);
    });

    it("para entender va primero el liviano; para redactar, el grande", () => {
      const nombres = (paso: "entender" | "redactar") =>
        cadenaDeModelos(conRespaldo, paso).map(
          ({ servicio, modelo }) => `${servicio.url} ${modelo}`,
        );
      expect(nombres("entender")).toEqual([
        "https://ia.ejemplo modelo-liviano",
        "https://ia.ejemplo modelo-de-prueba",
        "https://respaldo.ejemplo respaldo-grande",
      ]);
      expect(nombres("redactar")).toEqual([
        "https://ia.ejemplo modelo-de-prueba",
        "https://ia.ejemplo modelo-liviano",
        "https://respaldo.ejemplo respaldo-grande",
      ]);
    });

    it("si el principal está topeado sigue el respaldo, y no le vuelve a pedir mientras siga topeado", async () => {
      const pedidos: string[] = [];
      const llamar = (async (url: string, init?: RequestInit) => {
        const { model } = JSON.parse(String(init?.body)) as { model: string };
        pedidos.push(model);
        if (url.startsWith("https://ia.ejemplo"))
          return new Response("{}", {
            status: 429,
            // Tope por día: se libera en horas.
            headers: { "x-ratelimit-reset-requests": "2h10m" },
          });
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"intencion":"saludo"}' } }],
          }),
        );
      }) as unknown as typeof fetch;

      await expect(
        interpretarConIa(conRespaldo, "hola", aprendidas, llamar),
      ).resolves.toEqual({ intencion: "saludo" });
      expect(pedidos).toEqual([
        "modelo-liviano",
        "modelo-de-prueba",
        "respaldo-grande",
      ]);

      pedidos.length = 0;
      await expect(
        interpretarConIa(conRespaldo, "hola", aprendidas, llamar),
      ).resolves.toEqual({ intencion: "saludo" });
      expect(pedidos).toEqual(["respaldo-grande"]);
    });

    it("dos cuentas del mismo servicio y modelo tienen cada una su cupo", async () => {
      const dosCuentas = {
        ...configuracion,
        modeloEntender: configuracion.modelo,
        otros: [
          {
            url: configuracion.url,
            modelo: configuracion.modelo,
            modeloEntender: configuracion.modelo,
            clave: "la-de-otra-persona",
            razonamiento: null,
          },
        ],
      };
      const cuentas: string[] = [];
      const llamar = (async (_url: string, init?: RequestInit) => {
        const cuenta = new Headers(init?.headers).get("authorization") ?? "";
        cuentas.push(cuenta);
        if (cuenta === "Bearer clave")
          return new Response("{}", {
            status: 429,
            headers: { "x-ratelimit-reset-requests": "2h10m" },
          });
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"intencion":"saludo"}' } }],
          }),
        );
      }) as unknown as typeof fetch;

      await expect(
        interpretarConIa(dosCuentas, "hola", aprendidas, llamar),
      ).resolves.toEqual({ intencion: "saludo" });
      expect(cuentas).toEqual(["Bearer clave", "Bearer la-de-otra-persona"]);
    });

    it("si todos están topeados avisa que conviene esperar", async () => {
      const llamar = (async () =>
        new Response("{}", {
          status: 429,
          headers: { "retry-after": "7" },
        })) as unknown as typeof fetch;
      await expect(
        interpretarConIa(conRespaldo, "hola", aprendidas, llamar),
      ).rejects.toMatchObject({ esperaMs: 7000 });
    });

    it.each([
      [{ "retry-after": "90" }, 90_000],
      [{ "x-ratelimit-reset-requests": "2h10m" }, 60 * 60_000],
      [{ "x-ratelimit-reset-requests": "12m30s" }, 750_000],
      [
        {
          "x-ratelimit-reset-requests": "2.5s",
          "x-ratelimit-reset-tokens": "40s",
        },
        40_000,
      ],
      [{}, 15_000],
    ])("libre del servicio con %j → %i ms", (encabezados, esperado) => {
      expect(libreDelServicio(new Headers(encabezados))).toBe(esperado);
    });
  });
});
