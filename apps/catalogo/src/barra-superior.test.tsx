import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import type { DisenoPublicoCatalogo } from "@gestion/contracts";

import { BarraSuperior } from "./barra-superior";

const ver = (barra: Partial<DisenoPublicoCatalogo["barraSuperior"]>) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <BarraSuperior
        slug="prueba"
        ancho="max-w-6xl"
        diseno={
          {
            conCatalogo: true,
            redes: { instagram: "https://www.instagram.com/prueba" },
            barraSuperior: {
              visible: true,
              color: "OSCURO",
              texto: "Retirá en el local",
              promo: "Mirá las ofertas",
              destino: { tipo: "ENLACE", url: "https://ejemplo.com" },
              redes: true,
              ...barra,
            },
          } as unknown as DisenoPublicoCatalogo
        }
      />
    </MemoryRouter>,
  );
const veces = (html: string, que: string) => html.split(que).length - 1;

describe("barra de arriba en movimiento (SISTEMA-198)", () => {
  it("sin prenderlo queda quieta, como siempre", () => {
    const html = ver({});
    expect(html).not.toContain("cinta-marcas");
    expect(veces(html, "Mirá las ofertas")).toBe(1);
  });

  it("en movimiento repite el texto y la promo, pero no las redes", () => {
    const html = ver({ movimiento: "NORMAL" });
    expect(html).toContain("cinta-marcas");
    const copias = veces(html, "Mirá las ofertas");
    expect(copias).toBeGreaterThan(1);
    expect(copias % 2).toBe(0);
    expect(veces(html, "instagram.com/prueba")).toBe(1);
    // El teclado entra a la promo una sola vez.
    expect(veces(html, 'tabindex="-1"')).toBe(copias - 1);
  });

  it("la lenta tarda más que la rápida", () => {
    const segundos = (velocidad: "LENTA" | "RAPIDA") =>
      Number(
        /--duracion-cinta:(\d+)s/.exec(ver({ movimiento: velocidad }))?.[1],
      );
    expect(segundos("LENTA")).toBeGreaterThan(segundos("RAPIDA"));
  });

  it("sin texto ni promo no hay nada que mover", () => {
    expect(ver({ texto: "", promo: "", movimiento: "NORMAL" })).not.toContain(
      "cinta-marcas",
    );
  });
});
