import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import type { DisenoPublicoCatalogo } from "@gestion/contracts";

import { BarraSuperior } from "./barra-superior";

const ver = (
  barra: Partial<DisenoPublicoCatalogo["barraSuperior"]>,
  avisos?: string[],
) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <BarraSuperior
        slug="prueba"
        ancho="max-w-6xl"
        avisos={avisos}
        diseno={
          {
            conCatalogo: true,
            avisos: { velocidad: "LENTA" },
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

describe("la barra y la franja en una sola cinta (SISTEMA-200)", () => {
  it("la separación y la letra se eligen; sin elegir, normales", () => {
    expect(ver({ movimiento: "NORMAL" })).toContain("gap:3rem");
    const html = ver({
      movimiento: "NORMAL",
      separacion: "EXTRA",
      tamano: "GRANDE",
    });
    expect(html).toContain("gap:8rem");
    expect(html).toContain("text-[15px]");
  });

  it("con avisos pasa todo junto y las redes quedan fijas", () => {
    const html = ver({}, ["Envío gratis"]);
    expect(html).toContain("cinta-marcas");
    const copias = veces(html, "Envío gratis");
    expect(copias).toBeGreaterThan(1);
    expect(veces(html, "Mirá las ofertas")).toBe(copias);
    expect(veces(html, "instagram.com/prueba")).toBe(1);
  });

  it("sin texto ni promo muestra igual los avisos", () => {
    const html = ver({ texto: "", promo: "", destino: null, redes: false }, [
      "Envío gratis",
    ]);
    expect(html).toContain("Envío gratis");
    // Nada para tocar: no se frena con el mouse, como la franja.
    expect(html).toContain("cinta-avisos");
    expect(html).not.toContain("cinta-marcas");
  });
});
