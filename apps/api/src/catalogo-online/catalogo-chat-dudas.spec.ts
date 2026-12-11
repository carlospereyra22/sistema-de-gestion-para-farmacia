import {
  fichaDeLaBase,
  pideElContenido,
  textoDeLaBase,
  textoDelContenido,
  type ProductoParaElAsistente,
} from "./catalogo-chat-asistente";
import {
  conLaLista,
  faltaLaLista,
  numeroSinRespaldo,
} from "./catalogo-chat-ia";

const producto = (
  n: number,
  nombre: string,
  precio: string,
): ProductoParaElAsistente => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  name: nombre,
  presentation: null,
  priceMinor: precio,
  inStock: true,
  ofertas: [],
  ficha: { droga: "Amoxicilina" },
});

describe("dudas que el asistente contesta sin que se lo enseñen (DRO-39)", () => {
  describe("una marca que no está en el catálogo, por la base de medicamentos", () => {
    const amoxidal = fichaDeLaBase("amoxidal", [
      {
        activeIngredient: "amoxicilina",
        saleCondition: "Venta Bajo Receta Archivada",
        therapeuticAction: "Antibiótico",
      },
      {
        activeIngredient: "amoxicilina",
        saleCondition: "Venta Bajo Receta Archivada",
        therapeuticAction: "Antibiótico",
      },
      // Una combinada de la misma marca: no cambia la droga ni la condición.
      {
        activeIngredient: "amoxicilina + ácido clavulánico",
        saleCondition: "Venta Bajo Receta",
        therapeuticAction: "Antibiótico",
      },
    ]);

    it("toma la droga más común y sus condiciones de venta", () => {
      expect(amoxidal).toEqual({
        nombre: "Amoxidal",
        droga: "amoxicilina",
        condiciones: ["venta bajo receta archivada"],
        accion: "Antibiótico",
      });
      expect(fichaDeLaBase("nada", [])).toBeNull();
    });

    it("dice qué es, si es bajo receta y lo que hay con la misma droga", () => {
      const texto = textoDeLaBase(
        amoxidal!,
        [producto(1, "AMIXEN 500 mg comp.x 16", "746859")],
        1,
      );
      expect(texto).toMatch(
        /^No tenemos Amoxidal en el catálogo\. Según la base de medicamentos, Amoxidal es amoxicilina \(antibiótico\) y es de venta bajo receta archivada\./,
      );
      expect(texto).toMatch(/Con amoxicilina tenemos:\n• AMIXEN 500 mg/);
      expect(textoDeLaBase(amoxidal!, [], 0)).toMatch(
        /tampoco tenemos otro con amoxicilina/,
      );
    });

    it("si la condición cambia según la presentación, lo dice", () => {
      const ficha = fichaDeLaBase("ibupirac", [
        {
          activeIngredient: "ibuprofeno",
          saleCondition: "Venta Bajo Receta",
          therapeuticAction: "",
        },
        {
          activeIngredient: "ibuprofeno",
          saleCondition: "Venta Libre",
          therapeuticAction: "",
        },
      ]);
      expect(textoDeLaBase(ficha!, [], 0)).toMatch(
        /Ibupirac es ibuprofeno y según la presentación es de venta bajo receta o venta libre\./,
      );
    });
  });

  describe("qué tenía un remito", () => {
    it.each([
      ["que tenia el remito 0001-00000002?", true],
      ["el detalle de la factura del pedido 41", true],
      ["pasame la ultima factura", false],
      ["vos me podrias pasar el remito en pdf ?", false],
    ])("«%s» → %s", (mensaje, esperado) => {
      expect(pideElContenido(mensaje)).toBe(esperado);
    });

    it("junta los lotes de un mismo producto y da el total", () => {
      const texto = textoDelContenido(
        "Remito R 0001-00000002",
        [
          {
            productId: "a",
            descripcion: "AMIXEN",
            presentacion: "500 mg comp.x 16",
            cantidad: 6,
            importeMinor: "4481154",
          },
          {
            productId: "a",
            descripcion: "AMIXEN",
            presentacion: "500 mg comp.x 16",
            cantidad: 4,
            importeMinor: "2987436",
          },
          {
            productId: "b",
            descripcion: "ACTRON 400",
            presentacion: null,
            cantidad: 2,
            importeMinor: "618200",
          },
        ],
        "8086790",
      );
      expect(texto).toBe(
        [
          "El Remito R 0001-00000002 tenía:",
          "• 10 × AMIXEN 500 mg comp.x 16 — $ 74.685,90",
          "• 2 × ACTRON 400 — $ 6.182,00",
          "Total: $ 80.867,90.",
        ].join("\n"),
      );
    });
  });

  it("no repite la presentación si la descripción ya la trae", () => {
    expect(
      textoDelContenido(
        "Remito R 0001-00000002",
        [
          {
            productId: "c",
            descripcion: "ACEITE DE RICINO EWE fco.x 50 ml",
            presentacion: "fco.x 50 ml",
            cantidad: 8,
            importeMinor: "4563648",
          },
        ],
        "4563648",
      ),
    ).toMatch(/• 8 × ACEITE DE RICINO EWE fco\.x 50 ml — /);
  });

  describe("si la IA contesta bien pero se come la lista, se le suma", () => {
    const delSistema = [
      "Sí, el alprazolam es de venta bajo receta.",
      "",
      "Las opciones que tenemos:",
      "• ALPLAX 1 mg comp.x 60 — $ 20.357,89",
      "• ALPRAZOL 2 mg comp.x 60 — $ 28.367,53",
      "Hay 2 más: los ves todos con el botón de abajo.",
    ].join("\n");

    it("explicación de la IA y abajo la lista del sistema", () => {
      const ia =
        "El alprazolam es un ansiolítico: se usa para la ansiedad y el pánico.";
      expect(faltaLaLista(ia, delSistema)).toBe(true);
      expect(conLaLista(ia, delSistema)).toBe(
        [
          ia,
          "",
          "Las opciones que tenemos:",
          "• ALPLAX 1 mg comp.x 60 — $ 20.357,89",
          "• ALPRAZOL 2 mg comp.x 60 — $ 28.367,53",
          "Hay 2 más: los ves todos con el botón de abajo.",
        ].join("\n"),
      );
    });

    it("si la IA cortó en «son:», la lista va justo abajo", () => {
      expect(
        conLaLista("Las opciones con alprazolam son:", delSistema).split(
          "\n",
        )[1],
      ).toBe("• ALPLAX 1 mg comp.x 60 — $ 20.357,89");
    });
  });
});

describe("la misma dosis escrita de otra forma", () => {
  const datos = ["• ALPLAX 0.5 mg comp.x 30 — $ 1.500,00"];

  it("acepta 0,50 mg si los datos dicen 0.5 mg", () => {
    expect(numeroSinRespaldo("Viene de 0,50 mg y de 0,5 mg.", datos)).toBe(
      null,
    );
  });

  it("no confunde 1,5 con 1.500 ni acepta otra dosis", () => {
    expect(numeroSinRespaldo("Cuesta $ 1,5.", datos)).toBe("1,5");
    expect(numeroSinRespaldo("Viene de 0,25 mg.", datos)).toBe("0,25");
  });
});

describe("la misma fecha escrita de otra forma (SISTEMA-137)", () => {
  const datos = [
    "• ACIFOL FE (lote L1): 163 u., vence el 1/1 (faltan 23 días)",
  ];

  it("acepta 01/01 y 1/1/2027 si los datos dicen 1/1", () => {
    expect(
      numeroSinRespaldo("Vence el 01/01, o sea el 1/1/2027.", datos),
    ).toBeNull();
  });

  it("no acepta otra fecha ni un año que no corresponde", () => {
    expect(numeroSinRespaldo("Vence el 2/1.", datos)).toBe("2/1");
    expect(numeroSinRespaldo("Vence el 1/1/2019.", datos)).toBe("1/1/2019");
  });
});
