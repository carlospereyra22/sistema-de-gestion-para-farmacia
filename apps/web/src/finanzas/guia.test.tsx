import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { guiaA4Html } from "../lib/guia-impresion";
import GuiaContabilidad from "./guia-contabilidad";
import GuiaTesoreria from "./guia-tesoreria";

const guias = [
  {
    nombre: "Tesorería",
    html: renderToStaticMarkup(<GuiaTesoreria onIr={() => undefined} />),
  },
  {
    nombre: "Contabilidad",
    html: renderToStaticMarkup(<GuiaContabilidad onIr={() => undefined} />),
  },
];

describe.each(guias)("guía de $nombre", ({ html }) => {
  it("cada enlace del índice lleva a su sección y no falta ninguna", () => {
    const enlaces = [...html.matchAll(/href="#([^"]+)"/g)].map(([, id]) => id);
    const secciones = [...html.matchAll(/<section id="([^"]+)"/g)].map(
      ([, id]) => id,
    );
    expect(secciones.length).toBeGreaterThan(8);
    expect(new Set(secciones).size).toBe(secciones.length);
    // El índice está dos veces: fijo en escritorio y plegable en el celular.
    expect(enlaces).toEqual([...secciones, ...secciones]);
  });

  it("sirve para cualquier empresa: no habla de farmacias ni remedios", () => {
    expect(html).not.toMatch(/farmacia|medicament|remedio|droguer/i);
  });

  it("el glosario sale en orden alfabético", () => {
    const palabras = [...html.matchAll(/<dt[^>]*>([^<]+)<\/dt>/g)].map(
      ([, palabra]) => palabra!,
    );
    expect(palabras.length).toBeGreaterThan(8);
    expect(palabras).toEqual(
      [...palabras].sort((a, b) => a.localeCompare(b, "es")),
    );
  });

  it("no quedan importes sin calcular ni datos vacíos", () => {
    expect(html).not.toMatch(/NaN|undefined|\[object/);
    expect(html).not.toContain(">—<");
  });

  it("al imprimir, las preguntas salen abiertas y los botones no se ven", () => {
    const hoja = guiaA4Html({ titulo: "Guía", cuerpo: html, estilos: "" });
    const plegables = hoja.match(/<details[^>]*>/g) ?? [];
    expect(plegables.length).toBeGreaterThan(5);
    expect(plegables.every((etiqueta) => etiqueta.includes("open"))).toBe(true);
    expect(hoja).toContain("button,[data-solo-pantalla]{display:none");
    expect(hoja).toContain('<main class="hoja">');
  });
});

describe("hoja A4 de la guía", () => {
  it("escapa el título y no vuelve a abrir lo que ya estaba abierto", () => {
    const hoja = guiaA4Html({
      titulo: "A < B & C",
      cuerpo: '<details open="" class="x"></details><details></details>',
      estilos: "",
    });
    expect(hoja).toContain("<title>A &lt; B &amp; C</title>");
    expect(hoja).toContain(
      '<details open="" class="x"></details><details open=""></details>',
    );
  });
});
