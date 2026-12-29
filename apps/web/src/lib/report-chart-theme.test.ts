import { expect, it } from "vitest";
import {
  adaptarOpcionAlTema,
  conProfundidad,
  LETRA_DE_GRAFICOS,
  opcionConMatiz,
  reportChartTheme,
  reportChartThemeOscuro,
  reportPalette,
  seriesDeMatiz,
} from "./report-chart-theme";

it("en modo claro deja la opción del gráfico tal cual", () => {
  const opcion = { color: reportPalette[0] };
  expect(adaptarOpcionAlTema(opcion, "claro")).toBe(opcion);
});

it("en modo oscuro cambia los colores conocidos sin tocar formatters ni datos", () => {
  const formatter = () => "texto";
  const opcion = {
    series: [
      {
        name: "Ventas",
        itemStyle: { color: reportPalette[1] },
        label: { color: "#475569", formatter },
        data: [1, 2, 3],
      },
    ],
    yAxis: { axisLabel: { color: "#334155" } },
  };
  const oscura = adaptarOpcionAlTema(opcion, "oscuro");
  expect(oscura.series[0]?.itemStyle.color).not.toBe(reportPalette[1]);
  expect(oscura.series[0]?.label.color).not.toBe("#475569");
  expect(oscura.yAxis.axisLabel.color).not.toBe("#334155");
  expect(oscura.series[0]?.label.formatter).toBe(formatter);
  expect(oscura.series[0]?.name).toBe("Ventas");
  expect(oscura.series[0]?.data).toEqual([1, 2, 3]);
  // La original no se modifica.
  expect(opcion.series[0]?.itemStyle.color).toBe(reportPalette[1]);
});

it("el tema oscuro de los gráficos usa tooltip y textos oscuros/claros", () => {
  expect(reportChartTheme.tooltip.backgroundColor).toBe("#ffffff");
  expect(reportChartThemeOscuro.tooltip.backgroundColor).not.toBe("#ffffff");
  expect(reportChartThemeOscuro.color).toHaveLength(reportPalette.length);
});

it("los gráficos miden y dibujan con la misma letra: Inter escrita entera, no inherit (SISTEMA-137)", () => {
  // Con "inherit" ECharts medía con otra letra: los nombres se cortaban y las
  // leyendas se pisaban.
  expect(reportChartTheme.textStyle.fontFamily).toBe(LETRA_DE_GRAFICOS);
  expect(reportChartThemeOscuro.textStyle.fontFamily).toBe(LETRA_DE_GRAFICOS);
  expect(LETRA_DE_GRAFICOS).toContain("Inter Variable");
  expect(LETRA_DE_GRAFICOS).not.toContain("inherit");
});

it("en claro ni el matiz ni la profundidad tocan el gráfico (SISTEMA-224)", () => {
  const opcion = { series: [{ type: "bar", data: [1] }] };
  expect(opcionConMatiz(opcion, "violeta", "claro")).toBe(opcion);
  expect(conProfundidad(opcion, "claro")).toBe(opcion);
});

it("en oscuro las series toman el matiz del panel y cada dato puede tener el suyo", () => {
  const opcion = {
    series: [
      {
        type: "bar",
        itemStyle: { color: reportPalette[1] },
        data: [
          { name: "Efectivo", value: 3, matiz: "esmeralda" },
          { value: 2 },
        ],
      },
    ],
  };
  const oscura = opcionConMatiz(opcion, "azul", "oscuro");
  expect(oscura.series[0]?.itemStyle.color).toBe(seriesDeMatiz("azul")[1]);
  expect(oscura.series[0]?.data[0]).toMatchObject({
    name: "Efectivo",
    value: 3,
    itemStyle: { color: seriesDeMatiz("esmeralda")[1] },
  });
  expect(oscura.series[0]?.data[1]).toEqual({ value: 2 });
  expect(opcion.series[0]?.itemStyle.color).toBe(reportPalette[1]);
});

it("la profundidad cambia el color, no los datos ni los colores con nombre", () => {
  const oscura = conProfundidad(
    {
      yAxis: { type: "category" },
      series: [
        { type: "bar", itemStyle: { color: "#5cc09c" }, data: [4, 5] },
        { type: "line", areaStyle: { opacity: 0.12 }, data: [1, 2] },
        { type: "line", data: [1, 2] },
      ],
    },
    "oscuro",
  );
  const [barra, area, linea] = oscura.series;
  expect(barra?.itemStyle?.color).toMatchObject({ type: "linear", x2: 1 });
  expect(barra?.data).toEqual([4, 5]);
  expect(area?.areaStyle).toMatchObject({ color: { type: "linear" } });
  expect(linea).toEqual({ type: "line", data: [1, 2] });
});
