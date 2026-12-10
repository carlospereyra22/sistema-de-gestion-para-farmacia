import {
  alternativasDe,
  comoAlternativa,
  interpretarPorReglas,
  precioPorUnidad,
  productoDeLaCharla,
  productoDelMensaje,
  referenciaDeLaMarca,
  respuestaDeLaFicha,
  type ProductoParaElAsistente,
} from "./catalogo-chat-asistente";
import { faltaLaLista, productoSinRespaldo } from "./catalogo-chat-ia";

const ID = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const producto = (
  n: number,
  nombre: string,
  presentacion: string,
  precio: string,
  ficha: { droga: string; concentracion?: string },
  extra: Partial<ProductoParaElAsistente> = {},
): ProductoParaElAsistente => ({
  id: ID(n),
  name: nombre,
  presentation: presentacion,
  priceMinor: precio,
  inStock: true,
  ofertas: [],
  ficha,
  ...extra,
});

const IBU_400 = { droga: "Ibuprofeno", concentracion: "400 mg" };
// $ 3.000 x 10 = $ 300 por unidad.
const actron = producto(1, "Actron 400", "cáps. x 10", "300000", IBU_400);
// $ 5.000 x 20 = $ 250 por unidad: el envase sale más, la unidad menos.
const ibupirac = producto(2, "Ibupirac 400", "comp. x 20", "500000", IBU_400);
// $ 4.000 x 10 = $ 400 por unidad.
const caro = producto(3, "Ibuevanol 400", "comp. x 10", "400000", IBU_400);
const otraDosis = producto(4, "Ibupirac 600", "comp. x 10", "200000", {
  droga: "ibuprofeno",
  concentracion: "600 mg",
});
const combinado = producto(5, "Aseptobron", "comp. x 10", "100000", {
  droga: "Ibuprofeno + pseudoefedrina",
});

describe("alternativas en el chat (DRO-39)", () => {
  it("entiende el pedido de alternativas y el producto de la charla", () => {
    expect(
      interpretarPorReglas("¿tienen algo más barato que el actron 400?", []),
    ).toEqual({
      intencion: "alternativas",
      criterio: "mas_baratas",
      busqueda: "actron 400",
    });
    expect(
      interpretarPorReglas(
        "¿me pasás otras alternativas con la misma droga?",
        [],
        ["¿tienen actron 400?"],
      ),
    ).toEqual({
      intencion: "alternativas",
      criterio: "misma_droga",
      busqueda: "actron 400",
    });
    expect(
      interpretarPorReglas("y para qué sirve?", [], ["¿tienen actron 400?"]),
    ).toEqual({ intencion: "general", busqueda: "actron 400" });
    expect(
      interpretarPorReglas("¿el amoxidal 500 necesita receta?", []),
    ).toEqual({ intencion: "general", busqueda: "amoxidal 500" });
    expect(productoDelMensaje("¿hay genéricos más económicos?")).toBeNull();
    expect(
      productoDeLaCharla(["hola", "precio del ibupirac 600?", "gracias"]),
    ).toBe("ibupirac 600");
  });

  it("precio por unidad: compara envases de distinto tamaño", () => {
    expect(precioPorUnidad(actron)).toBe(30000n);
    expect(precioPorUnidad(ibupirac)).toBe(25000n);
    expect(
      precioPorUnidad(
        producto(9, "Jarabe", "jbe. x 120 ml", "100000", IBU_400),
      ),
    ).toBeNull();
  });

  it("más baratas: sólo las que salen menos por unidad, de menor a mayor", () => {
    const { texto, elegidos } = alternativasDe({
      de: "Actron 400 cáps. x 10",
      referencia: actron,
      droga: "Ibuprofeno",
      candidatos: [actron, caro, ibupirac, otraDosis, combinado],
      criterio: "mas_baratas",
    });
    expect(elegidos.map((p) => p.id)).toEqual([ID(2)]);
    expect(texto).toMatch(
      /^Más baratas que Actron 400 cáps\. x 10 \(\$\s3\.000,00, \$\s300,00 por unidad\), con Ibuprofeno 400 mg en la misma forma:/,
    );
    expect(texto).toMatch(
      /Ibupirac 400 comp\. x 20 — \$\s5\.000,00 · con stock · \$\s250,00 por unidad/,
    );
  });

  it("misma droga: con stock primero y sin las combinaciones", () => {
    const sinStock = producto(
      6,
      "Ibu genérico",
      "comp. x 10",
      "100000",
      IBU_400,
      {
        inStock: false,
      },
    );
    const { elegidos } = alternativasDe({
      de: "Actron 400",
      referencia: actron,
      droga: "Ibuprofeno",
      candidatos: [sinStock, caro, ibupirac, combinado, otraDosis],
      criterio: "misma_droga",
    });
    expect(elegidos.map((p) => p.id)).toEqual([ID(2), ID(3), ID(6)]);
  });

  it("si no hay más baratas, lo dice y muestra las otras", () => {
    const { texto, elegidos } = alternativasDe({
      de: "Ibupirac 400",
      referencia: ibupirac,
      droga: "Ibuprofeno",
      candidatos: [actron, caro],
      criterio: "mas_baratas",
    });
    expect(texto).toMatch(/^No tenemos una opción más barata que Ibupirac 400/);
    expect(elegidos).toHaveLength(2);
  });

  it("sin otra de la misma dosis: las de otra, con el aviso", () => {
    const { texto, elegidos } = alternativasDe({
      de: "Actron 400",
      referencia: actron,
      droga: "Ibuprofeno",
      candidatos: [actron, otraDosis, combinado],
      criterio: "misma_droga",
    });
    expect(elegidos.map((p) => p.id)).toEqual([ID(4)]);
    expect(texto).toMatch(/no la misma dosis que Actron 400/);
  });

  it("primero la respuesta de la ficha: receta y droga", () => {
    const receta = (bajoReceta: boolean, n: number) =>
      producto(
        n,
        `Alplax ${n} mg`,
        "comp. x 30",
        "100000",
        {
          droga: "Alprazolam",
        },
        { ficha: { droga: "Alprazolam", bajoReceta } },
      );
    expect(
      respuestaDeLaFicha("el alprazolam necesita receta?", "alprazolam", [
        receta(true, 1),
        receta(true, 2),
      ]),
    ).toBe("Sí, alprazolam es de venta bajo receta.");
    expect(
      respuestaDeLaFicha("¿es venta libre?", "x", [receta(false, 1)]),
    ).toBe("No, Alplax 1 mg comp. x 30 figura como venta libre.");
    expect(
      respuestaDeLaFicha("necesita receta?", "alplax", [
        receta(true, 1),
        receta(false, 2),
      ]),
    ).toMatch(
      /^Depende de la presentación: Alplax 1 mg comp\. x 30 es bajo receta, y Alplax 2 mg comp\. x 30 figura como venta libre\.$/,
    );
    expect(
      respuestaDeLaFicha("¿qué droga tiene el alplax?", "alplax", [
        receta(true, 1),
      ]),
    ).toBe("Alplax 1 mg comp. x 30 tiene Alprazolam.");
    expect(
      respuestaDeLaFicha("¿para qué sirve?", "alplax", [receta(true, 1)]),
    ).toBeNull();
  });

  it("la IA no puede listar un producto que no está en los datos", () => {
    const permitidos = [
      "AMOXICILINA SANT GALL FRIBURG 500 mg comp.x 16",
      "AMOXICLER 500 comp.x 21",
    ];
    expect(
      productoSinRespaldo(
        "Sí, hay una más barata:\n• AMOXICILINA SANT GALL FRIBURG 500 mg comp. x 16 — $ 5.997,31 (stock alto)",
        permitidos,
      ),
    ).toBeNull();
    expect(
      productoSinRespaldo(
        "Sí:\n• AMOXICILINA SANT GALL FRIBURG 500 mg comp. x 16 — $ 5.997,31\n• AMIXEN 500 mg comp. x 16 — $ 7.468,59",
        permitidos,
      ),
    ).toMatch(/^• AMIXEN 500 mg/);
    // Renglones sin precio (una aclaración) no se controlan.
    expect(
      productoSinRespaldo(
        "• Fijate la presentación antes de cambiar.",
        permitidos,
      ),
    ).toBeNull();
  });

  it("nada para ofrecer", () => {
    expect(
      alternativasDe({
        de: "Actron 400",
        referencia: actron,
        droga: "Ibuprofeno",
        candidatos: [actron, combinado],
        criterio: "misma_droga",
      }),
    ).toEqual({
      texto:
        "No tenemos otro producto con Ibuprofeno 400 mg en la misma forma que Actron 400 en el catálogo.",
      elegidos: [],
    });
  });

  it("sin la dosis cargada, la lee del nombre; y no mezcla comprimidos con suspensión", () => {
    const amoxi = { droga: "Amoxicilina" };
    const pedido = producto(
      10,
      "AMIXEN 500 mg comp.x 16",
      "500 mg comp.x 16",
      "800000",
      amoxi,
    );
    const mismo = producto(
      11,
      "AMOXICILINA FECOFAR 500 mg comp.x 8",
      "500 mg comp.x 8",
      "300000",
      amoxi,
    );
    const suspension = producto(
      12,
      "AMOXITRAL 500 mg susp.x 90 ml",
      "500 mg susp.x 90 ml",
      "100000",
      amoxi,
    );
    const de1g = producto(
      13,
      "AMOXICILINA RICHET 1 g comp.x 8",
      "1 g comp.x 8",
      "200000",
      amoxi,
    );
    expect(comoAlternativa(pedido, mismo)).toBe("igual");
    expect(comoAlternativa(pedido, suspension)).toBe("otra forma");
    expect(comoAlternativa(pedido, de1g)).toBe("otra dosis");
    // La ficha dice sólo "amoxicilina", pero el nombre dice que lleva clavulánico.
    const conClavulanico = producto(
      14,
      "AMOXICILINA CLAVULANICO RICHET 500 mg comp.x 16",
      "500 mg comp.x 16",
      "200000",
      amoxi,
    );
    expect(comoAlternativa(pedido, conClavulanico)).toBe("otra droga");
    const { elegidos } = alternativasDe({
      de: "AMIXEN 500 mg comp.x 16",
      referencia: pedido,
      droga: null,
      candidatos: [pedido, mismo, suspension, de1g],
      criterio: "mas_baratas",
    });
    // $ 3.000 / 8 = $ 375 por unidad, contra $ 500 del pedido.
    expect(elegidos.map((p) => p.id)).toEqual([ID(11)]);
  });

  describe("si la IA se come la lista, va la del sistema", () => {
    const datos = [
      "Más baratas que AMIXEN 500 mg comp.x 16:",
      "• AMOXICILINA FECOFAR 500 mg comp.x 8 · $ 3.000,00",
      "• AMOXICILINA SANT GALL 500 mg comp.x 16 · $ 5.000,00",
    ].join("\n");

    it.each([
      [
        "Sí, hay alternativas más baratas. Las opciones con amoxicilina son:",
        true,
      ],
      ["Sí, hay más baratas: tocá el botón de abajo.", true],
      [
        "Sí:\n• AMOXICILINA FECOFAR 500 mg comp.x 8 · $ 3.000,00\n• AMOXICILINA SANT GALL 500 mg comp.x 16 · $ 5.000,00",
        false,
      ],
    ])("«%s» → %s", (respuesta, esperado) => {
      expect(faltaLaLista(respuesta, datos)).toBe(esperado);
    });

    it("con un solo producto puede contestarlo en una oración", () => {
      expect(
        faltaLaLista(
          "El AMIXEN 500 mg cuesta $ 6.000,00 y hay stock.",
          "• AMIXEN 500 mg comp.x 16 · $ 6.000,00",
        ),
      ).toBe(false);
    });
  });

  it("de una marca con varias presentaciones compara con la más barata de las simples", () => {
    const AMOXI = { droga: "Amoxicilina" };
    const x16 = producto(
      20,
      "AMIXEN 500 mg comp.x 16",
      "500 mg comp.x 16",
      "746859",
      AMOXI,
    );
    const x8 = producto(
      21,
      "AMIXEN 500 mg comp.x 8",
      "500 mg comp.x 8",
      "420000",
      AMOXI,
    );
    const conClavulanico = producto(
      22,
      "AMIXEN CLAVULANICO 1 G",
      "1 g comp.rec.x 14",
      "100000",
      AMOXI,
    );
    // Por unidad, la de 16 sale menos ($ 466,79 contra $ 525).
    expect(referenciaDeLaMarca([x8, conClavulanico, x16])).toBe(x16);
    expect(referenciaDeLaMarca([conClavulanico])).toBeNull();
    // Una presentación de la marca con otra droga no es la referencia.
    const respiratorio = producto(
      23,
      "AMIXEN RESPIRATORIO 1 g iny.x 1",
      "1 g iny.x 1",
      "100000",
      { droga: "Ambroxol" },
    );
    expect(referenciaDeLaMarca([respiratorio, x16], "amoxicilina")).toBe(x16);
  });
});
