import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  filasDelArchivo,
  filasDelTexto,
  renglonesDeFilas,
  textoDelArchivo,
} from "./catalogo-chat-lista";
import { estaEscribiendo } from "./catalogo-chat-reglas";
import {
  textoDelPedido,
  type ProductoDelPedido,
} from "./catalogo-chat-asistente";

const fixture = (nombre: string) =>
  readFileSync(join(__dirname, "../../test/fixtures", nombre));

describe("lista de productos en un archivo del chat (DRO-40)", () => {
  it("TXT: un producto por renglón, con la cantidad como venga", () => {
    const filas = filasDelTexto(
      "2 actron mujer\nalplax 0,5\nactron 600 x10 - 3\n\ntres tafirol",
      false,
    );
    expect(renglonesDeFilas(filas)).toEqual([
      { busqueda: "actron mujer", cantidad: 2 },
      { busqueda: "alplax 0,5", cantidad: 1 },
      { busqueda: "actron 600 x10", cantidad: 3 },
      { busqueda: "tafirol", cantidad: 3 },
    ]);
  });

  it("CSV con encabezado, comillas y la coma decimal", () => {
    const filas = filasDelTexto(
      'Producto;Cantidad\n"Alplax 0,5";2\nActron 600 x10;1\nActron 600 x10;4',
      true,
    );
    expect(renglonesDeFilas(filas)).toEqual([
      { busqueda: "alplax 0,5", cantidad: 2 },
      // Repetido: se suma.
      { busqueda: "actron 600 x10", cantidad: 5 },
    ]);
    // Sin encabezado: la cantidad es el número chico.
    expect(
      renglonesDeFilas(filasDelTexto("3,Ibupirac 400\nAmoxidal 500,2", true)),
    ).toEqual([
      { busqueda: "ibupirac 400", cantidad: 3 },
      { busqueda: "amoxidal 500", cantidad: 2 },
    ]);
  });

  it("Excel: con código de barras busca por el código", async () => {
    const filas = await filasDelArchivo(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      fixture("lista-pedido.xlsx"),
    );
    expect(renglonesDeFilas(filas!)).toEqual([
      { busqueda: "actron 600 x10", cantidad: 2 },
      { busqueda: "7790010001234", cantidad: 3 },
      { busqueda: "alplax 0,5", cantidad: 1 },
    ]);
  });

  it("Latin-1 (Excel de Windows guardado como CSV) y archivos sin lista", async () => {
    expect(textoDelArchivo(Buffer.from("Jabón;2", "latin1"))).toBe("Jabón;2");
    expect(await filasDelArchivo("image/png", Buffer.from(""))).toBeNull();
    expect(renglonesDeFilas([["Total"], ["", "12"]])).toEqual([]);
  });

  it("una lista larga entra en un mensaje: va resumida", () => {
    const listos = Array.from({ length: 40 }, (_, i) => ({
      producto: {
        id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
        name: `Producto de prueba número ${i}`,
        presentation: "comp. x 30",
        priceMinor: "123456",
        inStock: true,
        ofertas: [],
        hasImage: false,
        imageVersion: null,
      } satisfies ProductoDelPedido,
      cantidad: 2,
    }));
    const texto = textoDelPedido(
      {
        listos,
        sinStock: [],
        dudas: [],
        noEncontrados: Array.from({ length: 9 }, (_, i) => `cosa ${i}`),
      },
      "Leí 49 productos de «lista.xlsx».",
    );
    expect(texto.length).toBeLessThanOrEqual(950);
    expect(texto).toMatch(/^Leí 49 productos de «lista\.xlsx»\./);
    expect(texto).toContain("Listos para sumar al carrito (40):");
    expect(texto).toMatch(/• …y \d+ más \(van todos en el botón\)/);
    expect(texto).toContain("y 3 más.");
    expect(texto).toMatch(/Tocá «Agregar los 40 al carrito»/);
  });
});

describe("está escribiendo (DRO-40)", () => {
  const ahora = new Date("2026-12-07T12:00:10Z");
  it("se ve unos segundos después de teclear y se va al mandar", () => {
    const tecleo = new Date("2026-12-07T12:00:05Z");
    expect(estaEscribiendo(tecleo, null, ahora)).toBe(true);
    expect(
      estaEscribiendo(tecleo, new Date("2026-12-07T12:00:06Z"), ahora),
    ).toBe(false);
    expect(estaEscribiendo(new Date("2026-12-07T11:59:59Z"), null, ahora)).toBe(
      false,
    );
    expect(estaEscribiendo(null, null, ahora)).toBe(false);
  });
});
