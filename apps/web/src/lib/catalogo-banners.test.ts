import { describe, expect, it } from "vitest";

import {
  avisosCambiaron,
  avisosLimpios,
  faltaEnBanner,
  moverBanner,
  ofertasParaBanner,
  textoDestino,
} from "./catalogo-banners";

describe("vitrina del catálogo (SISTEMA-124)", () => {
  it("pide imagen, nombre y el valor del destino", () => {
    const base = { title: "Promo", linkType: "" as const, linkValue: "" };
    expect(faltaEnBanner({ ...base, tieneImagen: false })).toBe(
      "Elegí la imagen del banner.",
    );
    expect(faltaEnBanner({ ...base, title: " ", tieneImagen: true })).toBe(
      "Poné un nombre al banner.",
    );
    expect(
      faltaEnBanner({ ...base, linkType: "SEARCH", tieneImagen: true }),
    ).toBe("Escribí qué se busca al tocarlo.");
    expect(
      faltaEnBanner({ ...base, linkType: "PRODUCT", tieneImagen: true }),
    ).toBe("Elegí a dónde lleva.");
    // Todas las ofertas no lleva valor.
    expect(
      faltaEnBanner({ ...base, linkType: "ALL_OFFERS", tieneImagen: true }),
    ).toBe("");
    expect(faltaEnBanner({ ...base, tieneImagen: true })).toBe("");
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
    const nombres = new Map([["lab", "Bagó"]]);
    expect(textoDestino("LABORATORY", "lab", nombres)).toBe(
      "Lleva al laboratorio Bagó",
    );
    expect(textoDestino("SEARCH", "agua", nombres)).toBe("Busca “agua”");
    expect(textoDestino("ALL_OFFERS", null, nombres)).toBe(
      "Lleva a todas las ofertas",
    );
    expect(textoDestino("PRODUCT", "otro", nombres)).toBe(
      "Lleva al producto (ya no existe)",
    );
    expect(textoDestino(null, null, nombres)).toBe("No lleva a ningún lado");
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

  it("todas las ofertas no pide nada más; un producto, cuál (SISTEMA-124)", () => {
    const base = { title: "Ofertas", linkValue: "", tieneImagen: true };
    expect(faltaEnBanner({ ...base, linkType: "ALL_OFFERS" })).toBe("");
    expect(faltaEnBanner({ ...base, linkType: "PRODUCT" })).toContain(
      "a dónde",
    );
    const nombres = new Map([["p-1", "Ibuprofeno 400"]]);
    expect(textoDestino("ALL_OFFERS", null, nombres)).toBe(
      "Lleva a todas las ofertas",
    );
    expect(textoDestino("PRODUCT", "p-1", nombres)).toBe(
      "Lleva al producto Ibuprofeno 400",
    );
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
