import { expect, it } from "vitest";
import {
  etiquetasDeProductosHtml,
  MAXIMO_DE_ETIQUETAS,
  porHoja,
  TAMANOS_DE_ETIQUETA,
} from "./barcode-labels";
it("dibuja un Code 128 con sus márgenes y rechaza otros códigos", () => {
  const una = (codigo: string) =>
    etiquetasDeProductosHtml([{ nombre: "A", codigo, copias: 1 }], "chica");
  const html = una("SG123456789012");
  expect(html).toContain('aria-label="SG123456789012"');
  // Empieza después de las 10 barras blancas que necesita el lector.
  expect(html).toContain('<path d="M10 0h2v1h-2z');
  expect(() => una("<script>")).toThrow("Código interno inválido");
});

it("junta varios productos en la misma hoja, con sus copias y en orden", () => {
  const html = etiquetasDeProductosHtml(
    [
      { nombre: "Pañal <G>", codigo: "SG123456789012", copias: 79 },
      { nombre: "Óleo", codigo: "SG210987654321", copias: 2 },
    ],
    "chica",
  );
  expect(porHoja("chica")).toBe(80);
  expect(html.match(/<article>/g)).toHaveLength(81);
  // 79 + 1 en la primera hoja; la otra pasa a la segunda.
  const hojas = html.split('<section class="hoja">').slice(1);
  expect(hojas).toHaveLength(2);
  expect(hojas[0]!.match(/Óleo/g)).toHaveLength(1);
  expect(html).toContain("Pañal &lt;G&gt;");
});
it("cada tamaño entra en la A4 y su barra más fina se puede leer", () => {
  const html = etiquetasDeProductosHtml(
    [{ nombre: "A", codigo: "SG123456789012", copias: 1 }],
    "chica",
  );
  const modulos = Number(/viewBox="0 0 (\d+) 1"/.exec(html)![1]);
  for (const { columnas, filas, ancho, alto } of Object.values(
    TAMANOS_DE_ETIQUETA,
  )) {
    expect(columnas * ancho).toBeLessThanOrEqual(194.01);
    expect(filas * alto).toBeLessThanOrEqual(281);
    expect(ancho / modulos).toBeGreaterThanOrEqual(0.25);
  }
});
it("rechaza cantidades fuera de rango", () => {
  for (const copias of [0, 1.5, MAXIMO_DE_ETIQUETAS + 1])
    expect(() =>
      etiquetasDeProductosHtml(
        [{ nombre: "A", codigo: "SG123456789012", copias }],
        "chica",
      ),
    ).toThrow("Elegí entre");
});
