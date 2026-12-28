import readXlsxFile from "read-excel-file/node";
import { letraDeColumna, nombresDeHojas, planillaXlsx } from "./planilla-xlsx";

const leer = async (archivo: Buffer) => await readXlsxFile(archivo);

describe("planilla de Excel de los reportes (SISTEMA-217)", () => {
  it("se abre y trae cada tipo de dato como es", async () => {
    const [ventas, otra] = await leer(
      planillaXlsx([
        {
          nombre: "Ventas",
          titulos: ["Producto", "Importe", "Unidades", "Fecha", "Parte"],
          filas: [
            [
              { tipo: "texto", valor: 'Ñandú & "Cía" <1>' },
              { tipo: "importe", valor: "123456789" },
              { tipo: "entero", valor: 7 },
              { tipo: "fecha", valor: "2026-12-28" },
              { tipo: "porcentaje", valor: 31.9 },
            ],
            [
              { tipo: "texto", valor: "Devolución" },
              { tipo: "importe", valor: "-5" },
              { tipo: "entero", valor: null },
              { tipo: "fecha", valor: null },
              { tipo: "porcentaje", valor: null },
            ],
          ],
        },
        { nombre: "Otra", titulos: ["Dato"], filas: [] },
      ]),
    );
    expect(ventas!.sheet).toBe("Ventas");
    expect(ventas!.data).toEqual([
      ["Producto", "Importe", "Unidades", "Fecha", "Parte"],
      [
        'Ñandú & "Cía" <1>',
        1234567.89,
        7,
        new Date("2026-12-28T00:00:00.000Z"),
        31.9,
      ],
      ["Devolución", -0.05, null, null, null],
    ]);
    expect(otra!.data).toEqual([["Dato"]]);
  });

  it("un texto que parece una fórmula queda como texto", async () => {
    const formula = '=HYPERLINK("http://x","ver")';
    const [hoja] = await leer(
      planillaXlsx([
        {
          nombre: "A",
          titulos: ["Cliente"],
          filas: [[{ tipo: "texto", valor: formula }]],
        },
      ]),
    );
    expect(hoja!.data[1]).toEqual([formula]);
  });

  it("los nombres de las hojas entran en Excel y no se repiten", () => {
    expect(
      nombresDeHojas(["Ventas/día", "a".repeat(40), "a".repeat(40), ""]),
    ).toEqual(["Ventas día", "a".repeat(31), `${"a".repeat(28)} 2`, "Hoja"]);
    expect([0, 25, 26, 701, 702].map(letraDeColumna)).toEqual([
      "A",
      "Z",
      "AA",
      "ZZ",
      "AAA",
    ]);
  });
});
