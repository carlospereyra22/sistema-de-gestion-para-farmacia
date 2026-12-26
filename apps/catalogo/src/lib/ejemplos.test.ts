import { afterEach, describe, expect, it } from "vitest";

import type { BannerCatalogo } from "./api";
import {
  avisosDelCatalogo,
  avisosDeEjemplo,
  bannersDelCatalogo,
  bannersDeEjemplo,
} from "./ejemplos";
import { fijarRubro } from "./palabras";

const portada = {
  rubro: "FARMACIA",
  hayOfertas: true,
  pickupEnabled: true,
  deliveryEnabled: true,
};
const EJEMPLOS = { banners: true, avisos: true };
const propio: BannerCatalogo = {
  id: "b1",
  title: "Mi promo",
  version: "1",
  destino: null,
};

describe("ejemplos de los diseños", () => {
  afterEach(() => fijarRubro(true));

  it("un diseño nuevo muestra tres banners y avisos sin cargar nada", () => {
    expect(bannersDelCatalogo({ ...portada, banners: [] }, EJEMPLOS)).toEqual(
      bannersDeEjemplo(portada),
    );
    expect(bannersDeEjemplo(portada)).toHaveLength(3);
    expect(
      avisosDelCatalogo({ ...portada, announcements: [] }, EJEMPLOS).length,
    ).toBeGreaterThan(2);
  });

  it("con el primero propio, los de ejemplo dejan de verse", () => {
    expect(
      bannersDelCatalogo({ ...portada, banners: [propio] }, EJEMPLOS),
    ).toEqual([propio]);
    expect(
      avisosDelCatalogo(
        { ...portada, announcements: ["Abrimos los domingos"] },
        EJEMPLOS,
      ),
    ).toEqual(["Abrimos los domingos"]);
  });

  it("apagados, o en un diseño de antes, no aparece nada", () => {
    for (const ejemplos of [undefined, { banners: false, avisos: false }]) {
      expect(bannersDelCatalogo(portada, ejemplos)).toEqual([]);
      expect(avisosDelCatalogo(portada, ejemplos)).toEqual([]);
    }
  });

  it("no promete lo que el negocio no tiene", () => {
    const sinNada = {
      ...portada,
      hayOfertas: false,
      pickupEnabled: false,
      deliveryEnabled: false,
    };
    const textos = [
      ...avisosDeEjemplo(sinNada),
      ...bannersDeEjemplo(sinNada).map(
        (b) => `${b.title} ${b.ejemplo?.bajada}`,
      ),
    ].join(" ");
    expect(textos).not.toMatch(/oferta|envío|retir|gratis|%|descuento/i);
    expect(bannersDeEjemplo(sinNada).every((b) => !b.destino)).toBe(true);
    // Con ofertas, el tercero lleva a Ofertas.
    expect(bannersDeEjemplo(portada)[2]?.destino?.tipo).toBe("ALL_OFFERS");
  });

  it("cada rubro habla de lo suyo", () => {
    const textos = (rubro: string) =>
      bannersDeEjemplo({ ...portada, rubro })
        .map((b) => `${b.title} ${b.ejemplo?.bajada}`)
        .join(" ");
    expect(textos("PANALERA")).toContain("bebé");
    expect(textos("PANALERA")).not.toMatch(/medicamento|salud/i);
    expect(textos("VETERINARIA")).toContain("mascota");
    expect(textos("VETERINARIA")).not.toMatch(/medicamento|salud|bebé/i);
    expect(textos("OPTICA")).toContain("Armazones");
    expect(textos("OPTICA")).not.toMatch(/medicamento|salud|bebé|mascota/i);
    expect(textos("COMERCIO")).not.toMatch(
      /medicamento|salud|bebé|mascota|anteojo/i,
    );
    // Una API de antes no manda el rubro: alcanza con saber si hay medicamentos.
    fijarRubro(false);
    expect(
      bannersDeEjemplo({ ...portada, rubro: undefined })[0]?.title,
    ).not.toContain("salud");
  });
});
