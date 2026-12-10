import {
  ATAJOS_POR_MENSAJE,
  atajoDelDocumento,
  atajosDeOfertas,
  atajosDePedidos,
  atajosDeProductos,
  atajosDelCatalogo,
  atajosDelSaludo,
  atajosParaLaIa,
  atajosValidos,
  busquedaDeEquivalentes,
  documentoDeLosAtajos,
  productoPuntual,
  textoDeEquivalentes,
  textoDeUnProducto,
  type ProductoParaElAsistente,
} from "./catalogo-chat-asistente";

const ID = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const producto = (
  n: number,
  extra: Partial<ProductoParaElAsistente> = {},
): ProductoParaElAsistente => ({
  id: ID(n),
  name: `Ibupirac ${n}`,
  presentation: "x 20 comp.",
  priceMinor: "123450",
  inStock: true,
  ofertas: [],
  ...extra,
});

describe("atajos del asistente del chat (DRO-39)", () => {
  describe("productos", () => {
    it("uno solo: es puntual y va el botón a su ficha", () => {
      const solo = producto(1);
      expect(productoPuntual("ibupirac", [solo], 1)).toBe(solo);
      expect(atajosDeProductos("ibupirac", [solo], 1, solo)).toEqual([
        {
          tipo: "producto",
          productId: ID(1),
          etiqueta: "Ver la ficha y agregar al carrito",
        },
      ]);
    });

    it("el que se llama exactamente como lo escribió también es puntual", () => {
      const lista = [producto(1), producto(2), producto(3)];
      expect(productoPuntual("IBUPIRAC 2 x 20 comp.", lista, 3)).toBe(lista[1]);
      expect(productoPuntual("ibupirac", lista, 3)).toBeNull();
    });

    it("varios: la búsqueda en el catálogo y la ficha de los primeros", () => {
      const lista = [1, 2, 3, 4, 5].map((n) => producto(n));
      const atajos = atajosDeProductos("ibuprofeno 400", lista, 12, null);
      expect(atajos).toHaveLength(ATAJOS_POR_MENSAJE);
      expect(atajos[0]).toEqual({
        tipo: "busqueda",
        q: "ibuprofeno 400",
        etiqueta: "Ver los 12 resultados de ibuprofeno 400",
      });
      expect(atajos.slice(1).map((a) => a.tipo)).toEqual([
        "producto",
        "producto",
        "producto",
      ]);
      expect(atajosDeProductos("xyz", [], 0, null)).toEqual([]);
    });

    it("la ficha completa de uno, con PVP de referencia, oferta y receta", () => {
      const texto = textoDeUnProducto(
        producto(1, {
          laboratorio: "Bagó",
          stock: "BAJO",
          pvpMinor: "200000",
          ofertas: [{ label: "10% llevando 12" }],
          ficha: {
            droga: "Ibuprofeno",
            concentracion: "400 mg",
            forma: "comprimidos",
            bajoReceta: false,
            codigo: "7790000000001",
          },
        }),
      );
      expect(texto).toBe(
        [
          "Ibupirac 1 x 20 comp. (Bagó):",
          "• Precio: $ 1.234,50 (PVP de referencia $ 2.000,00)",
          "• Stock: stock bajo",
          "• Oferta: 10% llevando 12",
          "• Droga: Ibuprofeno · 400 mg · comprimidos",
          "• Venta libre",
          "• Código: 7790000000001",
        ].join("\n"),
      );
    });

    it("sin stock: busca otros con la misma droga (después se filtra la dosis y la forma)", () => {
      const pedido = producto(1, {
        inStock: false,
        ficha: { droga: "Ibuprofeno", concentracion: "400 mg" },
      });
      expect(busquedaDeEquivalentes(pedido)).toBe("Ibuprofeno");
      expect(busquedaDeEquivalentes(producto(2))).toBeNull();
      expect(
        textoDeEquivalentes(pedido, [
          producto(2),
          producto(3, { inStock: false }),
        ]),
      ).toMatch(
        /^Con la misma droga, dosis y forma que Ibupirac 1 x 20 comp\., tenemos:\n• Ibupirac 2 x 20 comp\./,
      );
      expect(
        textoDeEquivalentes(pedido, [producto(3, { inStock: false })]),
      ).toBe("");
    });
  });

  it("pedidos: el que nombra (o el último) y Mis pedidos", () => {
    const pedidos = [
      {
        id: ID(41),
        number: 41,
        status: "RECEIVED",
        createdAt: "2026-12-05",
        deliveryDate: null,
        totalMinor: "100",
      },
      {
        id: ID(40),
        number: 40,
        status: "DELIVERED",
        createdAt: "2026-12-01",
        deliveryDate: null,
        totalMinor: "100",
      },
    ];
    expect(atajosDePedidos(pedidos)).toEqual([
      { tipo: "pedido", orderId: ID(41), etiqueta: "Ver el pedido N.º 41" },
      { tipo: "pedidos", etiqueta: "Ir a Mis pedidos" },
    ]);
    expect(atajosDePedidos(pedidos, { numero: 40 })[0]).toMatchObject({
      orderId: ID(40),
    });
    expect(atajosDePedidos(pedidos, { numero: 99 })).toEqual([
      { tipo: "pedidos", etiqueta: "Ir a Mis pedidos" },
    ]);
    expect(atajosDePedidos([])).toEqual([]);
  });

  it("ofertas: el apartado y las fichas, nada si no hay ofertas", () => {
    const conOferta = producto(1, { ofertas: [{ label: "6x5" }] });
    expect(atajosDeOfertas([conOferta, producto(2)], "ibu")).toEqual([
      { tipo: "ofertas", q: "ibu", etiqueta: "Ver ofertas de ibu" },
      { tipo: "producto", productId: ID(1), etiqueta: "Ibupirac 1 x 20 comp." },
    ]);
    expect(atajosDeOfertas([producto(2)])).toEqual([]);
  });

  it("dudas del catálogo: va al lugar donde se hace", () => {
    expect(
      atajosDelCatalogo("¿cómo cancelo un pedido?", true).map((a) => a.tipo),
    ).toEqual(["pedidos"]);
    expect(atajosDelCatalogo("¿cuál es el mínimo?", true)).toEqual([
      { tipo: "carrito", etiqueta: "Ir al carrito" },
    ]);
    expect(atajosDelCatalogo("¿dónde veo las promos?", false)).toEqual([]);
    expect(atajosDelSaludo(false).map((a) => a.tipo)).toEqual([
      "pedidos",
      "cuenta",
    ]);
    expect(atajosDelSaludo(true)[0]).toMatchObject({ tipo: "ofertas" });
  });

  it("lo guardado: sólo atajos bien formados, sin repetir y con tope", () => {
    expect(atajosValidos(null)).toEqual([]);
    expect(
      atajosValidos([
        { tipo: "producto", productId: "no-es-uuid", etiqueta: "x" },
        { tipo: "busqueda", q: "  ", etiqueta: "x" },
        { tipo: "cuenta", seccion: "otra", etiqueta: "x" },
        { tipo: "carrito", etiqueta: "" },
        { tipo: "link", url: "https://otra.cosa", etiqueta: "x" },
        { tipo: "carrito", etiqueta: "Ir al carrito" },
        { tipo: "carrito", etiqueta: "Otra vez el carrito" },
      ]),
    ).toEqual([{ tipo: "carrito", etiqueta: "Ir al carrito" }]);
    const muchos = [1, 2, 3, 4, 5, 6].map((n) => ({
      tipo: "producto",
      productId: ID(n),
      etiqueta: `P ${n}`,
    }));
    expect(atajosValidos(muchos)).toHaveLength(ATAJOS_POR_MENSAJE);
  });

  it("el comprobante va como atajo y se recupera para controlar a la IA", () => {
    const documento = {
      saleId: ID(7),
      tipo: "factura" as const,
      nombre: "Factura B 00001-00000007",
    };
    const atajos = [atajoDelDocumento(documento)];
    expect(atajosValidos(atajos)).toEqual(atajos);
    expect(documentoDeLosAtajos(atajos)).toEqual(documento);
    expect(documentoDeLosAtajos([])).toBeNull();
    expect(atajosParaLaIa(atajos)).toMatch(/«Factura B 00001-00000007»/);
    expect(atajosParaLaIa([])).toMatch(/No va ningún botón/);
  });
});
