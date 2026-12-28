import { expect, it } from "vitest";
import {
  BARRA_MINIMA,
  barraMasFina,
  etiquetasDeProductosHtml,
  MAXIMO_DE_ETIQUETAS,
  porHoja,
  TAMANOS_DE_ETIQUETA,
} from "./barcode-labels";
import { PLANTILLA_INICIAL } from "./plantilla-etiqueta";

const una = (codigo: string) =>
  etiquetasDeProductosHtml([{ nombre: "A", codigo, copias: 1 }], "chica");

it("dibuja un Code 128 con sus márgenes y rechaza lo que no se puede dibujar", () => {
  const html = una("SG123456789012");
  expect(html).toContain('aria-label="SG123456789012"');
  // Empieza después de las 10 barras blancas que necesita el lector.
  expect(html).toContain('<path d="M10 0h2v1h-2z');
  expect(() => una("PAÑAL")).toThrow("no se puede imprimir");
  expect(una('<b>"')).not.toContain('<b>"');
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

/** Lee las barras dibujadas como lo haría un lector de EAN y UPC. */
function leerEan(html: string) {
  const ancho = Number(/viewBox="0 0 (\d+) 1"/.exec(html)![1]);
  const bits = Array<string>(ancho).fill("0");
  const trazo = /<path d="(M\d[^"]*)"/.exec(html)![1]!;
  for (const [, x, largo] of trazo.matchAll(/M(\d+) 0h(\d+)v1/g))
    bits.fill("1", Number(x), Number(x) + Number(largo));
  const todo = bits.join("");
  expect(todo).toMatch(/^0{11}101.*1010{11}$/);
  const L =
    "0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011".split(
      " ",
    );
  const R = L.map((d) => d.replace(/./g, (b) => (b === "1" ? "0" : "1")));
  const G = R.map((d) => [...d].reverse().join(""));
  const PRIMERO =
    "LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL".split(
      " ",
    );
  const util = todo.slice(14, -14);
  const mitad = (util.length - 5) / 2;
  expect(util.slice(mitad, mitad + 5)).toBe("01010");
  const deASiete = (texto: string) => texto.match(/.{7}/g)!;
  let clases = "";
  const izquierda = deASiete(util.slice(0, mitad)).map((d) => {
    clases += L.includes(d) ? "L" : "G";
    return L.includes(d) ? L.indexOf(d) : G.indexOf(d);
  });
  const derecha = deASiete(util.slice(mitad + 5)).map((d) => R.indexOf(d));
  const primero = clases.length === 6 ? String(PRIMERO.indexOf(clases)) : "";
  return primero + [...izquierda, ...derecha].join("");
}

it("los códigos de los envases salen con las barras de siempre", () => {
  for (const codigo of ["7790040872202", "4006381333931", "96385074"])
    expect(leerEan(una(codigo))).toBe(codigo);
  // El UPC de 12 es el mismo dibujo que el EAN con un cero adelante.
  expect(leerEan(una("036000291452"))).toBe("0036000291452");
});

it("con el dígito verificador mal, o si no es un EAN, sale en Code 128", () => {
  for (const codigo of ["7790040872203", "12345", "ABC-1 X"]) {
    const html = una(codigo);
    // Todo Code 128 empieza con dos barras negras y una blanca.
    expect(html).toMatch(/<path d="M10 0h2v1h-2zM13 /);
    expect(html).toContain(`aria-label="${codigo}"`);
  }
});

it("un código largo tiene las barras más finas; el de un envase, no", () => {
  const fina = (codigo?: string) =>
    barraMasFina("chica", PLANTILLA_INICIAL, codigo)!;
  expect(fina("7790040872202")).toBeGreaterThan(fina());
  expect(fina("LOTE-ABCDEFGHIJ-0123456789")).toBeLessThan(BARRA_MINIMA);
});
