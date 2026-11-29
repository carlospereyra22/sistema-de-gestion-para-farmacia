import { describe, expect, it } from "vitest";

import {
  avisosCambiaron,
  avisosLimpios,
  alternarElegido,
  destinoEnEditor,
  destinoParaGuardar,
  faltaEnBanner,
  moverBanner,
  ofertasParaBanner,
  textoDestino,
  type DestinoEnEditor,
} from "./catalogo-banners";
import type { TipoDestinoBanner } from "./catalogo-online-api";

describe("vitrina del catálogo (SISTEMA-124)", () => {
  it("pide imagen, nombre y el valor del destino", () => {
    const vacio = {
      tipo: "" as const,
      elegidos: [],
      busqueda: "",
      todas: false,
    };
    const base = { title: "Promo", destino: vacio };
    expect(faltaEnBanner({ ...base, tieneImagen: false })).toBe(
      "Elegí la imagen del banner.",
    );
    expect(faltaEnBanner({ ...base, title: " ", tieneImagen: true })).toBe(
      "Poné un nombre al banner.",
    );
    const con = (cambio: Partial<DestinoEnEditor>) =>
      faltaEnBanner({
        ...base,
        destino: { ...vacio, ...cambio },
        tieneImagen: true,
      });
    expect(con({ tipo: "SEARCH" })).toBe("Escribí qué se busca al tocarlo.");
    expect(con({ tipo: "PRODUCT" })).toBe("Elegí a dónde lleva.");
    expect(con({ tipo: "OFERTAS" })).toContain("Todas las ofertas");
    // Todas las ofertas no lleva nada más; varias ofertas, sí.
    expect(con({ tipo: "OFERTAS", todas: true })).toBe("");
    expect(con({ tipo: "OFERTAS", elegidos: ["o1", "o2"] })).toBe("");
    expect(con({ tipo: "LABORATORY", elegidos: ["a", "b", "c"] })).toBe("");
    expect(faltaEnBanner({ ...base, tieneImagen: true })).toBe("");
  });

  it("arma el destino del editor y lo que se guarda (SISTEMA-125)", () => {
    expect(
      destinoEnEditor({
        linkType: "ALL_OFFERS",
        linkValue: null,
        linkValues: [],
      }),
    ).toMatchObject({ tipo: "OFERTAS", todas: true, elegidos: [] });
    // Un banner de antes, con un solo id en linkValue.
    expect(
      destinoEnEditor({ linkType: "OFFER", linkValue: "o1", linkValues: [] }),
    ).toMatchObject({ tipo: "OFERTAS", todas: false, elegidos: ["o1"] });
    expect(
      destinoEnEditor({
        linkType: "PRODUCT",
        linkValue: null,
        linkValues: ["p1", "p2"],
      }),
    ).toMatchObject({ tipo: "PRODUCT", elegidos: ["p1", "p2"] });
    expect(destinoEnEditor(null).tipo).toBe("");
    const vacio = {
      tipo: "" as const,
      elegidos: [],
      busqueda: "",
      todas: false,
    };
    expect(
      destinoParaGuardar({ ...vacio, tipo: "OFERTAS", todas: true }),
    ).toEqual({ linkType: "ALL_OFFERS", linkValue: null, linkValues: [] });
    expect(
      destinoParaGuardar({ ...vacio, tipo: "OFERTAS", elegidos: ["o1", "o2"] }),
    ).toEqual({ linkType: "OFFER", linkValue: null, linkValues: ["o1", "o2"] });
    expect(
      destinoParaGuardar({ ...vacio, tipo: "SEARCH", busqueda: " agua " }),
    ).toEqual({ linkType: "SEARCH", linkValue: "agua", linkValues: [] });
    expect(destinoParaGuardar(vacio)).toEqual({
      linkType: null,
      linkValue: null,
      linkValues: [],
    });
    expect(alternarElegido(["a"], "b")).toEqual(["a", "b"]);
    expect(alternarElegido(["a", "b"], "a")).toEqual(["b"]);
  });

  it("mueve un lugar sin salirse de la lista", () => {
    expect(moverBanner(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moverBanner(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(moverBanner(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moverBanner(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });

  it("ofrece sólo ofertas del catálogo que no terminaron", () => {
    expect(
      ofertasParaBanner([
        { id: "1", name: "Mostrador", status: "PUBLISHED", channel: "POS" },
        { id: "2", name: "Verano", status: "PUBLISHED", channel: "CATALOG" },
        { id: "3", name: "Ambos", status: "DRAFT", channel: "BOTH" },
        { id: "4", name: "Vieja", status: "FINISHED", channel: "CATALOG" },
      ]),
    ).toEqual([
      { value: "3", label: "Ambos" },
      { value: "2", label: "Verano" },
    ]);
  });

  it("describe a dónde lleva cada banner", () => {
    const nombres = new Map([
      ["lab", "Bagó"],
      ["lab2", "Roemmers"],
      ["lab3", "Bayer"],
    ]);
    const banner = (
      linkType: TipoDestinoBanner | null,
      linkValues: string[],
      linkValue: string | null = null,
    ) => ({ linkType, linkValue, linkValues });
    expect(textoDestino(banner("LABORATORY", ["lab"]), nombres)).toBe(
      "Lleva al laboratorio Bagó",
    );
    expect(textoDestino(banner("LABORATORY", ["lab", "lab2"]), nombres)).toBe(
      "Lleva a los laboratorios Bagó y Roemmers",
    );
    expect(
      textoDestino(banner("LABORATORY", ["lab", "lab2", "lab3", "x"]), nombres),
    ).toBe("Lleva a los laboratorios Bagó, Roemmers y 1 más (1 ya no existe)");
    expect(textoDestino(banner("SEARCH", [], "agua"), nombres)).toBe(
      "Busca “agua”",
    );
    expect(textoDestino(banner("ALL_OFFERS", []), nombres)).toBe(
      "Lleva a todas las ofertas",
    );
    expect(textoDestino(banner("PRODUCT", [], "otro"), nombres)).toBe(
      "Lleva al producto (ya no existe)",
    );
    expect(textoDestino(banner(null, []), nombres)).toBe(
      "No lleva a ningún lado",
    );
  });

  it("limpia los avisos y detecta cambios", () => {
    expect(avisosLimpios(["  Envío   gratis ", "", " "])).toEqual([
      "Envío gratis",
    ]);
    expect(avisosCambiaron(["Envío gratis ", ""], ["Envío gratis"])).toBe(
      false,
    );
    expect(avisosCambiaron(["Otro"], ["Envío gratis"])).toBe(true);
  });

  it("limpia los avisos y detecta si cambiaron (SISTEMA-124)", () => {
    expect(avisosLimpios(["  Envío   gratis ", "", " "])).toEqual([
      "Envío gratis",
    ]);
    expect(avisosCambiaron(["Envío gratis", ""], ["Envío gratis"])).toBe(false);
    expect(avisosCambiaron(["Otro"], ["Envío gratis"])).toBe(true);
    expect(avisosCambiaron(["A", "B"], ["A"])).toBe(true);
  });
});
