import { expect, it } from "vitest";
import {
  barcodeLabelsHtml,
  etiquetasDeProductosHtml,
  internalBarcodeSvg,
  MAXIMO_DE_ETIQUETAS,
  porHoja,
  TAMANOS_DE_ETIQUETA,
  type TamanoDeEtiqueta,
} from "./barcode-labels";
it("draws an actual Code 128 symbol with quiet zones", () => {
  const svg = internalBarcodeSvg("SG123456789012");
  expect(svg).toContain('<rect x="20"');
  expect(svg).toContain('aria-label="SG123456789012"');
  expect(svg.match(/fill="black"/g)!.length).toBeGreaterThan(30);
  expect(() => internalBarcodeSvg("<script>")).toThrow();
});
it("prints only the requested number of labels on A4 with 21 per page", () => {
  const html = barcodeLabelsHtml("Actron 400", "Blíster", "SG123456789012", 22);
  expect(html.match(/<article>/g)).toHaveLength(22);
  expect(html.match(/<section>/g)).toHaveLength(2);
  expect(html).toContain("size:A4 portrait");
  expect(html).toContain("Blíster");
  expect(html).not.toContain('class="ticket"');
});
it("escapes product text and validates the copy count", () => {
  const html = barcodeLabelsHtml(
    '<img src=x onerror="alert(1)">',
    "Caja",
    "SG123456789012",
    1,
  );
  expect(html).not.toContain("<img");
  expect(html).toContain("&lt;img");
  for (const count of [0, 211, 1.5, NaN])
    expect(() =>
      barcodeLabelsHtml("A", "Caja", "SG123456789012", count),
    ).toThrow();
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
  for (const clave of Object.keys(TAMANOS_DE_ETIQUETA) as TamanoDeEtiqueta[]) {
    const { columnas, filas, ancho, alto } = TAMANOS_DE_ETIQUETA[clave];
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
