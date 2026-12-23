import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { Contexto, type MemoriaDePantallas } from "./memoria-de-pantallas";
import { useReportResult } from "./use-report-result";

type Datos = { total: number };

function Pestana({
  organizationId = "o1",
  filtros,
}: {
  organizationId?: string;
  filtros: readonly unknown[];
}) {
  const { data, actualizando } = useReportResult<Datos>({
    nombre: "ventas",
    active: true,
    organizationId,
    filtros,
    cargar: () => Promise.reject(new Error("no se usa al dibujar")),
    errorPorDefecto: "No se pudo cargar.",
  });
  return (
    <p>
      {data ? `total ${data.total}` : "bloques grises"}
      {actualizando ? " · Actualizando…" : ""}
    </p>
  );
}

const memoria: MemoriaDePantallas = {
  inventario: {},
  compras: {},
  ofertas: {},
  productos: { pagina: {}, metricas: {} },
  pagar: { pagina: {}, opciones: {} },
  pestanasDeReporte: new Map([
    [`ventas:${JSON.stringify(["o1", "mes"])}`, { total: 7 }],
  ]),
};
const ver = (props: Parameters<typeof Pestana>[0]) =>
  renderToStaticMarkup(
    <Contexto.Provider value={memoria}>
      <Pestana {...props} />
    </Contexto.Provider>,
  );

it("una pestaña ya vista se dibuja enseguida, sin «Actualizando…»", () => {
  expect(ver({ filtros: ["mes"] })).toBe("<p>total 7</p>");
});

it("lo recordado es de esos filtros y de esa empresa", () => {
  expect(ver({ filtros: ["semana"] })).toContain("bloques grises");
  expect(ver({ organizationId: "o2", filtros: ["mes"] })).toContain(
    "bloques grises",
  );
});
