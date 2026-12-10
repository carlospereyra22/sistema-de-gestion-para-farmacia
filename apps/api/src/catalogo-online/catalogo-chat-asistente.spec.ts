import {
  busquedaDelMensaje,
  comprobanteDeLaCharla,
  datosGenerales,
  textoDeLaFicha,
  delComprobante,
  respuestaDeComprobante,
  type ComprobanteParaElAsistente,
  nombreDeProducto,
  parteDelCatalogo,
  textoDeCuenta,
  textoDelCatalogo,
  textoDeOfertas,
  debeContestar,
  interpretarPorReglas,
  PAUSA_POR_PERSONA_MS,
  pesos,
  SILENCIO_SI_EL_EQUIPO_ESCRIBIO_MS,
  sinDudasPorReglas,
  tandasPorConversacion,
  textoDeHorario,
  textoDePedidos,
  textoDeProductos,
} from "./catalogo-chat-asistente";

const aprendidas = [
  { id: "r1", question: "¿Hacen envíos al interior de la provincia?" },
  { id: "r2", question: "¿Cuáles son los medios de pago?" },
];

describe("asistente del chat (DRO-39)", () => {
  describe("entiende la pregunta sin IA", () => {
    it.each([
      ["Quiero hablar con una persona", "persona"],
      ["¿Cómo va mi pedido?", "pedido"],
      ["cuando llega lo que pedi", "pedido"],
      ["¿Atienden el sábado?", "horario"],
      ["Hola", "saludo"],
      ["Buenas tardes!", "saludo"],
      ["gracias!!", "gracias"],
      ["asdf qwer", "desconocida"],
    ])("«%s» → %s", (mensaje, intencion) => {
      expect(interpretarPorReglas(mensaje, aprendidas).intencion).toBe(
        intencion,
      );
    });

    it("saca el producto de la pregunta", () => {
      expect(interpretarPorReglas("¿Tienen ibuprofeno 400?", [])).toEqual({
        intencion: "producto",
        busqueda: "ibuprofeno 400",
      });
      expect(busquedaDelMensaje("¿cuánto sale el amoxidal 500?")).toBe(
        "amoxidal 500",
      );
      // Sin producto no busca nada.
      expect(interpretarPorReglas("¿tienen?", []).intencion).toBe(
        "desconocida",
      );
    });

    it("usa una respuesta aprendida parecida, aunque esté escrita distinto", () => {
      expect(
        interpretarPorReglas("hacen envios al interior?", aprendidas),
      ).toEqual({ intencion: "aprendida", respuestaId: "r1" });
      expect(
        interpretarPorReglas("que medios de pago aceptan", aprendidas),
      ).toEqual({ intencion: "aprendida", respuestaId: "r2" });
    });
  });

  describe("remitos y facturas", () => {
    it.each([
      ["vos me podrias pasar el remito en pdf ?", "comprobante"],
      ["me mandás la factura del pedido 40?", "comprobante"],
      ["donde veo la factura 0003-00000012", "comprobante"],
      ["necesito una copia del remito", "comprobante"],
      ["pasame en pdf el remito que me falta pagar", "comprobante"],
      ["quiero ver el detalle del remito 0001-00000002", "comprobante"],
      ["y la factura del pedido 41?", "comprobante"],
      ["el remito 0001-00000010", "comprobante"],
      // Sigue siendo la cuenta: lo que debe, no el papel.
      ["me pasas los remitos que me faltan pagar ?", "cuenta"],
      ["tengo facturas vencidas?", "cuenta"],
      // Una política no es pedir un comprobante.
      ["hacen factura A?", "desconocida"],
    ])("«%s» → %s", (mensaje, intencion) => {
      expect(interpretarPorReglas(mensaje, []).intencion).toBe(intencion);
    });

    it("saca el tipo, el número y el pedido", () => {
      expect(delComprobante("pasame el remito R0001-00000002 en pdf")).toEqual({
        documento: "remito",
        comprobante: { punto: 1, numero: 2 },
      });
      expect(delComprobante("la factura A 00003-00000012")).toEqual({
        documento: "factura",
        comprobante: { punto: 3, numero: 12 },
      });
      expect(delComprobante("mandame la factura nro 12")).toEqual({
        documento: "factura",
        comprobante: { numero: 12 },
      });
      // "nro 40" con la palabra pedido es el pedido, no el comprobante.
      expect(delComprobante("el remito del pedido nro 40")).toEqual({
        documento: "remito",
        numero: 40,
      });
      // Dos números distintos: no se adivina cuál.
      expect(
        delComprobante("los remitos 0001-00000002 y 0001-00000003"),
      ).toEqual({ documento: "remito" });
    });

    it("«¿me lo pasás en PDF?» después de hablar de un remito", () => {
      const charla = [
        "que tenia el remito 0001-00000002?",
        "No tengo a mano el detalle del Remito R0001-00000002. Paso la consulta al equipo.",
      ];
      expect(
        interpretarPorReglas("me lo pasas en pdf?", [], [charla[0]!], charla),
      ).toEqual({ intencion: "comprobante" });
      expect(comprobanteDeLaCharla(charla)).toEqual({
        documento: "remito",
        comprobante: { punto: 1, numero: 2 },
      });
      // Si lo último nombró varios (lo que debe), no se adivina.
      expect(
        comprobanteDeLaCharla([
          ...charla,
          "• Remito R 0001-00000040 (pedido N.º 40)\n• Factura A 00003-00000012",
        ]),
      ).toBeNull();
      // Sin comprobantes en la charla, nada.
      expect(comprobanteDeLaCharla(["hola", "como va mi pedido"])).toBeNull();
    });

    // Farmacia (SISTEMA-135): no hay remitos. Cada compra tiene su
    // comprobante interno y, si se facturó, su factura de ARCA.
    const sinFactura: ComprobanteParaElAsistente = {
      saleId: "venta-2",
      fecha: "2026-12-05",
      remito: null,
      factura: null,
      pedidoNumero: null,
    };
    const facturada: ComprobanteParaElAsistente = {
      saleId: "venta-1",
      fecha: "2026-12-04",
      remito: null,
      factura: { nombre: "Factura B 00003-00000012", punto: 3, numero: 12 },
      pedidoNumero: 39,
    };
    const compras = [sinFactura, facturada];

    it("por número de factura pasa esa factura", () => {
      const r = respuestaDeComprobante(compras, {
        documento: "factura",
        comprobante: { punto: 3, numero: 12 },
      });
      expect(r.documento).toEqual({
        saleId: "venta-1",
        tipo: "factura",
        nombre: "Factura B 00003-00000012",
      });
      expect(r.texto).toMatch(/Imprimir o guardar PDF/);
      expect(r.resuelto).toBe(true);
    });

    it("sin número, la última compra: su factura o su comprobante interno", () => {
      expect(respuestaDeComprobante(compras, {}).documento).toEqual({
        saleId: "venta-2",
        tipo: "interno",
        nombre: "Comprobante interno de tu compra del 5/12",
      });
      expect(
        respuestaDeComprobante(compras, { documento: "factura" }).documento
          ?.saleId,
      ).toBe("venta-1");
    });

    it("por pedido del catálogo, la compra de ese pedido", () => {
      expect(
        respuestaDeComprobante(compras, { numero: 39 }).documento?.tipo,
      ).toBe("factura");
    });

    it("si pide un remito, aclara que no hay y pasa el comprobante", () => {
      const r = respuestaDeComprobante(compras, { documento: "remito" });
      expect(r.texto).toMatch(/No emitimos remitos/);
      expect(r.documento?.tipo).toBe("interno");
    });

    it("la factura de una compra que no se facturó: el comprobante y al equipo", () => {
      const r = respuestaDeComprobante([sinFactura], { documento: "factura" });
      expect(r.texto).toMatch(/no tienen factura electrónica/);
      expect(r.documento?.tipo).toBe("interno");
      expect(r.resuelto).toBe(false);
    });

    it("si no la encuentra o no hay compras, lo dice sin botón", () => {
      const r = respuestaDeComprobante(compras, {
        comprobante: { punto: 1, numero: 99 },
      });
      expect(r.texto).toMatch(/^No encontré la factura 00001-00000099/);
      expect(r.documento).toBeNull();
      expect(respuestaDeComprobante([], {}).texto).toMatch(
        /Todavía no tenés compras/,
      );
    });
  });

  describe("cuenta, catálogo y ofertas sin IA", () => {
    it.each([
      ["me pasas los remitos que me faltan pagar ?", "cuenta"],
      ["cuanto debo?", "cuenta"],
      ["tengo facturas vencidas?", "cuenta"],
      ["cual es mi saldo", "cuenta"],
      ["que me queda por pagar", "cuenta"],
      ["cual es el pedido minimo?", "catalogo"],
      ["como hago un pedido", "catalogo"],
      ["quiero cancelar el pedido", "catalogo"],
      ["que ofertas tienen", "ofertas"],
      ["como va mi pedido", "pedido"],
    ])("«%s» → %s", (mensaje, intencion) => {
      expect(interpretarPorReglas(mensaje, []).intencion).toBe(intencion);
    });

    it("el vencimiento de un producto no es la cuenta", () => {
      expect(
        interpretarPorReglas("cuando vence el ibuprofeno que me mandaron?", [])
          .intencion,
      ).not.toBe("cuenta");
    });

    it("las ofertas de algo en particular", () => {
      expect(interpretarPorReglas("hay ofertas de ibuprofeno?", [])).toEqual({
        intencion: "ofertas",
        busqueda: "ibuprofeno",
      });
    });

    it("lo que falta pagar, con lo vencido primero y los mismos números de Mi cuenta", () => {
      const texto = textoDeCuenta({
        saldoMinor: "6000000",
        porPagarMinor: "6000000",
        vencidoMinor: "1000000",
        pendientes: [
          {
            comprobante: "Remito R 0001-00000040",
            pedido: { numero: 40 },
            vence: "2026-12-01",
            estado: "VENCIDO",
            dias: -5,
            saldoMinor: "1000000",
          },
          {
            comprobante: "Factura A 00003-00000012",
            pedido: null,
            vence: "2026-12-07",
            estado: "VENCE_PRONTO",
            dias: 1,
            saldoMinor: "5000000",
          },
        ],
      });
      expect(texto.replace(/\u00a0/g, " ")).toBe(
        "Tenés $ 60.000,00 por pagar en 2 comprobantes ($ 10.000,00 vencido):\n• Remito R 0001-00000040 (pedido N.º 40) — $ 10.000,00 · venció el 1/12 (hace 5 días)\n• Factura A 00003-00000012 — $ 50.000,00 · vence mañana\nLos comprobantes de tus compras, para ver o imprimir, están en Mi cuenta.",
      );
      expect(
        textoDeCuenta({
          saldoMinor: "0",
          porPagarMinor: "0",
          vencidoMinor: "0",
          pendientes: [],
        }),
      ).toBe("No tenés nada por pagar: tu cuenta está al día.");
      expect(
        textoDeCuenta({
          saldoMinor: "-150000",
          porPagarMinor: "0",
          vencidoMinor: "0",
          pendientes: [],
        }).replace(/\u00a0/g, " "),
      ).toBe("No tenés nada por pagar. Tenés $ 1.500,00 a favor.");
    });

    it("las ofertas con su detalle y el catálogo con sus condiciones reales", () => {
      const ofertas = textoDeOfertas(
        [
          {
            name: "Ibupirac 400",
            presentation: null,
            priceMinor: "100000",
            inStock: true,
            ofertas: [
              {
                detalle: ["20% de descuento"],
                precioOfertaMinor: "80000",
                hasta: "2026-12-31T23:59:00.000Z",
              },
            ],
          },
        ],
        1,
      );
      expect(ofertas.replace(/\u00a0/g, " ")).toBe(
        "Algunas ofertas vigentes:\n• Ibupirac 400 — $ 1.000,00 · con stock · oferta: 20% de descuento ($ 800,00 c/u con la oferta, hasta el 31/12)",
      );
      expect(textoDeOfertas([], 0, "bago")).toMatch(
        /Ahora no hay ofertas de «bago»/,
      );
      const guia = textoDelCatalogo({
        minimoMinor: "2000000",
        minimoSoloEnvio: true,
        productosHabilitado: false,
        semaforoHabilitado: true,
      });
      expect(guia.replace(/\u00a0/g, " ")).toContain(
        "Pedido mínimo para el envío a domicilio: $ 20.000,00",
      );
      expect(guia).toContain("semáforo");
      expect(guia).not.toContain("favoritos");
      expect(
        textoDelCatalogo({
          minimoMinor: null,
          minimoSoloEnvio: false,
          productosHabilitado: true,
          semaforoHabilitado: false,
        }),
      ).toContain("No hay pedido mínimo.");
    });

    it("el nombre del producto no repite la presentación", () => {
      expect(
        nombreDeProducto({
          name: "102 PLUS comp.x 30",
          presentation: "comp.x 30",
        }),
      ).toBe("102 PLUS comp.x 30");
      expect(
        nombreDeProducto({ name: "Ibupirac 400", presentation: "x 20 comp." }),
      ).toBe("Ibupirac 400 x 20 comp.");
    });

    it("sin IA, del catálogo contesta sólo lo que preguntó", () => {
      const guia = textoDelCatalogo({
        minimoMinor: "2000000",
        minimoSoloEnvio: false,
        productosHabilitado: true,
        semaforoHabilitado: true,
      });
      expect(
        parteDelCatalogo(guia, "cual es el pedido minimo?").replace(
          /\u00a0/g,
          " ",
        ),
      ).toBe("Pedido mínimo: $ 20.000,00.");
      expect(parteDelCatalogo(guia, "como cancelo un pedido")).toMatch(
        /^En Mis pedidos .*cancelar/,
      );
      expect(parteDelCatalogo(guia, "algo raro")).toBe(guia);
    });

    it("los datos generales dicen qué día y hora es y si se atiende", () => {
      const generales = datosGenerales({
        drogueria: "Droguería Norte",
        farmacia: "Farmacia Central",
        usuario: "Ana",
        momento: { fecha: "2026-12-06", dia: 0, minuto: 2 * 60 + 15 },
        avisoFueraDeHorario: "Te respondemos el lunes a las 8:00.",
        hayHorario: true,
        horario: "Lunes a viernes de 8:00 a 17:00.",
        catalogo: "No hay pedido mínimo.",
      });
      expect(generales).toContain("Ahora es domingo 6/12, 2:15");
      expect(generales).toContain("Ahora no se está atendiendo.");
      expect(generales).toContain("Cliente: Farmacia Central");
      expect(generales).not.toContain("Ficha del cliente");
    });

    it("la ficha del cliente dice plazo y límite (farmacia no carga reparto ni remitos)", () => {
      const ficha = textoDeLaFicha({
        creditEnabled: true,
        creditLimitMinor: "50000000",
        accountTermDays: 30,
      });
      expect(ficha).toContain("plazo de pago de 30 días");
      expect(ficha).toMatch(/límite de crédito de \$\s500\.000,00/);
      expect(ficha).not.toMatch(/remito|transporte|reparto/i);
      const generales = datosGenerales({
        drogueria: "Droguería Norte",
        farmacia: "Farmacia Central",
        usuario: "Ana",
        momento: { fecha: "2026-12-07", dia: 1, minuto: 10 * 60 },
        avisoFueraDeHorario: null,
        hayHorario: false,
        horario: "",
        catalogo: "No hay pedido mínimo.",
        ficha,
      });
      expect(generales).toContain(`Ficha del cliente: ${ficha}`);
    });

    it("la ficha sin cuenta corriente", () => {
      expect(
        textoDeLaFicha({
          creditEnabled: false,
          creditLimitMinor: "0",
          accountTermDays: null,
        }),
      ).toBe("Cuenta corriente no habilitada (no compra a cuenta).");
    });
  });

  describe("pedidos: el detalle, el número y las repreguntas", () => {
    it.each([
      ["que productos habia pedido ?", { detalle: true }],
      ["¿Qué tenía mi último pedido?", { detalle: true }],
      ["el detalle del pedido 41", { detalle: true, numero: 41 }],
      ["como va el pedido nro 41", { numero: 41 }],
      ["¿Cómo va mi pedido?", {}],
    ])("«%s»", (mensaje, esperado) => {
      expect(interpretarPorReglas(mensaje, [])).toEqual({
        intencion: "pedido",
        ...esperado,
      });
    });

    it("entiende la repregunta si venía hablando de pedidos", () => {
      const antes = ["¿Cómo va mi pedido?"];
      expect(interpretarPorReglas("y el 40?", [], antes)).toEqual({
        intencion: "pedido",
        numero: 40,
      });
      expect(interpretarPorReglas("¿qué productos tenía?", [], antes)).toEqual({
        intencion: "pedido",
        detalle: true,
      });
      // Sin la charla de antes, un número suelto no es un pedido.
      expect(interpretarPorReglas("y el 40?", []).intencion).toBe(
        "desconocida",
      );
      // Preguntar por un producto sigue siendo producto.
      expect(
        interpretarPorReglas("¿tienen ibuprofeno 400?", [], antes).intencion,
      ).toBe("producto");
    });
  });

  describe("cuándo contesta", () => {
    const ahora = new Date("2026-12-07T23:00:00Z");
    const base = {
      activo: true,
      modo: "FUERA_DE_HORARIO",
      fueraDeHorario: true,
      pausadoDesde: null,
      ultimoDelEquipo: null,
      ahora,
    };

    it("fuera de horario, sólo cuando no se atiende", () => {
      expect(debeContestar(base)).toBe(true);
      expect(debeContestar({ ...base, fueraDeHorario: false })).toBe(false);
      expect(debeContestar({ ...base, activo: false })).toBe(false);
    });

    it("siempre, salvo que el equipo haya escrito hace poco", () => {
      const siempre = { ...base, modo: "SIEMPRE", fueraDeHorario: false };
      expect(debeContestar(siempre)).toBe(true);
      expect(
        debeContestar({
          ...siempre,
          ultimoDelEquipo: new Date(ahora.getTime() - 60_000),
        }),
      ).toBe(false);
      expect(
        debeContestar({
          ...siempre,
          ultimoDelEquipo: new Date(
            ahora.getTime() - SILENCIO_SI_EL_EQUIPO_ESCRIBIO_MS,
          ),
        }),
      ).toBe(true);
    });

    it("los minutos que se calla los elige la droguería (DRO-40)", () => {
      const siempre = { ...base, modo: "SIEMPRE", fueraDeHorario: false };
      const hace5 = new Date(ahora.getTime() - 5 * 60_000);
      // 0: sigue contestando aunque haya escrito el equipo.
      expect(
        debeContestar({ ...siempre, ultimoDelEquipo: hace5, silencioMs: 0 }),
      ).toBe(true);
      expect(
        debeContestar({
          ...siempre,
          ultimoDelEquipo: hace5,
          silencioMs: 3 * 60_000,
        }),
      ).toBe(true);
      expect(
        debeContestar({
          ...siempre,
          ultimoDelEquipo: hace5,
          silencioMs: 30 * 60_000,
        }),
      ).toBe(false);
    });

    it("fuera de horario también se calla si el equipo escribió (DRO-40)", () => {
      const hace5 = new Date(ahora.getTime() - 5 * 60_000);
      expect(debeContestar({ ...base, ultimoDelEquipo: hace5 })).toBe(false);
      expect(
        debeContestar({ ...base, ultimoDelEquipo: hace5, silencioMs: 0 }),
      ).toBe(true);
      expect(
        debeContestar({
          ...base,
          ultimoDelEquipo: hace5,
          silencioMs: 3 * 60_000,
        }),
      ).toBe(true);
    });

    it("pedir una persona lo calla un día", () => {
      expect(
        debeContestar({
          ...base,
          pausadoDesde: new Date(ahora.getTime() - 60_000),
        }),
      ).toBe(false);
      expect(
        debeContestar({
          ...base,
          pausadoDesde: new Date(ahora.getTime() - PAUSA_POR_PERSONA_MS),
        }),
      ).toBe(true);
    });
  });

  describe("textos", () => {
    it("pesos sin pasar por decimales", () => {
      expect(pesos("123456789")).toBe("$\u00a01.234.567,89");
      expect(pesos("5")).toBe("$\u00a00,05");
      expect(pesos("100")).toBe("$\u00a01,00");
    });

    it("pedidos con su estado y cuándo llegan", () => {
      expect(
        textoDePedidos([
          {
            number: 12,
            status: "CONFIRMED",
            createdAt: "2026-12-05T13:00:00.000Z",
            deliveryDate: "2026-12-08",
            totalMinor: "1250000",
          },
          {
            number: 11,
            status: "DELIVERED",
            createdAt: "2026-12-01T13:00:00.000Z",
            deliveryDate: "2026-12-02",
            totalMinor: "990",
          },
        ]),
      ).toBe(
        "Tus últimos pedidos:\n• N.º 12 del 5/12: Confirmado, llega el 8/12 ($\u00a012.500,00)\n• N.º 11 del 1/12: Entregado ($\u00a09,90)\nSi querés saber qué productos tenía uno, preguntame por su número.",
      );
      expect(textoDePedidos([])).toMatch(/No vemos pedidos/);
    });

    it("qué productos tenía el pedido: el último o el que nombra", () => {
      const pedidos = [
        {
          number: 41,
          status: "RECEIVED",
          createdAt: "2026-12-03T13:00:00.000Z",
          deliveryDate: null,
          totalMinor: "4947302",
          items: [
            {
              productName: "Ibupirac 400",
              quantity: 10,
              totalMinor: "1500000",
            },
            {
              productName: "Amoxidal 500",
              quantity: 2,
              totalMinor: "3447302",
            },
          ],
        },
        {
          number: 40,
          status: "DELIVERED",
          createdAt: "2026-12-01T13:00:00.000Z",
          deliveryDate: null,
          totalMinor: "100",
          items: [{ productName: "Curitas", quantity: 1, totalMinor: "100" }],
        },
      ];
      const nbsp = "\u00a0";
      expect(textoDePedidos(pedidos, { detalle: true })).toBe(
        `N.º 41 del 3/12 (Recibido):\n• 10 × Ibupirac 400 — $${nbsp}15.000,00\n• 2 × Amoxidal 500 — $${nbsp}34.473,02\nTotal: $${nbsp}49.473,02`,
      );
      expect(textoDePedidos(pedidos, { numero: 40 })).toMatch(
        /^N\.º 40 del 1\/12 \(Entregado\):\n• 1 × Curitas/,
      );
      expect(textoDePedidos(pedidos, { numero: 7 })).toMatch(
        /No encontré el pedido N\.º 7/,
      );
      // Uno muy largo se corta y avisa cuántos faltan.
      const largo = {
        ...pedidos[1]!,
        items: Array.from({ length: 13 }, (_, i) => ({
          productName: `Producto ${i + 1}`,
          quantity: 1,
          totalMinor: "100",
        })),
      };
      const texto = textoDePedidos([largo], { detalle: true });
      expect(texto).toContain("Producto 10");
      expect(texto).not.toContain("Producto 11");
      expect(texto).toContain("y 3 productos más");
    });

    it("productos con precio, nivel de stock y oferta, nunca unidades", () => {
      const texto = textoDeProductos(
        "ibuprofeno",
        [
          {
            name: "Ibuprofeno 400",
            presentation: "x 20 comp.",
            priceMinor: "123450",
            inStock: true,
            stock: "ALTO",
            ofertas: [{}],
          },
          {
            name: "Ibuprofeno 600",
            presentation: null,
            priceMinor: null,
            inStock: false,
            ofertas: [],
          },
        ],
        5,
      );
      expect(texto).toBe(
        "Encontré esto:\n• Ibuprofeno 400 x 20 comp. — $\u00a01.234,50 · stock alto · en oferta\n• Ibuprofeno 600 · sin stock\nHay 3 más: los ves todos con el botón de abajo.",
      );
      expect(textoDeProductos("xyz", [], 0)).toMatch(/No encontré «xyz»/);
    });

    it("horario agrupado y los días especiales que vienen", () => {
      const semana = [1, 2, 3, 4, 5].map((day) => ({
        day,
        from: "08:00",
        to: "17:00",
      }));
      expect(
        textoDeHorario(
          [...semana, { day: 6, from: "09:00", to: "13:00" }],
          [
            { date: "2026-12-08", name: "", mode: "cerrado", hours: [] },
            {
              date: "2026-12-24",
              name: "Nochebuena",
              mode: "especial",
              hours: [{ from: "08:00", to: "12:00" }],
            },
          ],
          "2026-12-06",
        ),
      ).toBe(
        "Lunes a viernes de 8:00 a 17:00. Sábado de 9:00 a 13:00. Atención: el 8/12 no atendemos.",
      );
      expect(textoDeHorario([], [], "2026-12-06")).toMatch(/No tenemos/);
    });
  });

  describe("no gasta cupo de la IA en lo que no deja dudas", () => {
    const sinDudas = (mensaje: string, anteriores: string[] = []) =>
      sinDudasPorReglas(interpretarPorReglas(mensaje, aprendidas, anteriores));

    it.each([
      "hola",
      "buen día!",
      "muchas gracias",
      "pasame el remito 0001-00000002",
      "¿hay algo más barato que el amixen?",
    ])("«%s» lo entienden las reglas", (mensaje) => {
      expect(sinDudas(mensaje)).toBe(true);
    });

    it.each([
      "¿hay alguien?",
      "¿tenés ibuprofeno 400?",
      "¿hay algo más barato?",
      "¿cuánto debo?",
      "hola, una consulta sobre un pedido que hice ayer",
    ])("«%s» pasa por la IA", (mensaje) => {
      expect(sinDudas(mensaje)).toBe(false);
    });
  });

  it("contesta varias conversaciones a la vez y cada una en orden", () => {
    expect(
      tandasPorConversacion([
        { id: "m1", chatId: "a" },
        { id: "m2", chatId: "b" },
        { id: "m3", chatId: "a" },
        { id: "m4", chatId: "c" },
      ]),
    ).toEqual([["m1", "m3"], ["m2"], ["m4"]]);
  });
});
