import { expect, it } from "vitest";
import {
  conEtiquetasQueEntran,
  etiquetasQueEntran,
} from "./etiquetas-de-grafico";
import { agingOption, frequencyOption } from "./report-charts-tabs";

const nombres = [
  "Sin vencer",
  "1 a 30 días",
  "31 a 60 días",
  "61 a 90 días",
  "91 a 120 días",
  "Más de 120 días",
  "Sin vencimiento",
];
const opcion = (data: string[], interval: number | undefined = 0) => ({
  grid: { left: 8, right: 8 },
  xAxis: { type: "category", data, axisLabel: { interval, fontSize: 10 } },
});

it("cada nombre se parte dentro de su columna", () => {
  const ancha = etiquetasQueEntran(opcion(nombres), 700)!;
  expect(ancha).toMatchObject({ overflow: "break", rotate: 0, fontSize: 10 });
  // Siete columnas en lo que queda libre: ninguna pisa a la de al lado.
  expect(Number(ancha.width) * 7).toBeLessThan(700 - 16 - 48);
});

it("si una palabra no entra en su columna, los nombres van inclinados", () => {
  expect(etiquetasQueEntran(opcion(nombres), 330)).toMatchObject({
    overflow: "truncate",
    rotate: 40,
  });
  expect(
    etiquetasQueEntran(opcion(["Dermocosmética", "Higiene"]), 330),
  ).toMatchObject({ overflow: "break", rotate: 0 });
});

it("los ejes que ya saltean nombres quedan como estaban", () => {
  const fechas = {
    xAxis: { type: "category", data: ["1/12", "2/12"] },
  };
  expect(conEtiquetasQueEntran(fechas, 300)).toBe(fechas);
  expect(conEtiquetasQueEntran({ xAxis: { type: "value" } }, 300)).toEqual({
    xAxis: { type: "value" },
  });
  // Escondido (ancho 0) no se puede medir: se acomoda al mostrarse.
  expect(etiquetasQueEntran(opcion(nombres), 0)).toBeNull();
});

it("alcanza a los gráficos de Reportes", () => {
  const deuda = conEtiquetasQueEntran(
    agingOption(
      nombres.map((name, i) => ({ id: `${i}`, name, value: "100" })),
    ) as never,
    480,
  );
  expect(deuda.xAxis).toMatchObject({ data: nombres });
  expect(
    etiquetasQueEntran(
      frequencyOption([
        { id: "7", name: "Cada semana", customers: 1 },
        { id: "once", name: "Una sola vez", customers: 2 },
      ]) as never,
      480,
    ),
  ).toMatchObject({ overflow: "break" });
});
