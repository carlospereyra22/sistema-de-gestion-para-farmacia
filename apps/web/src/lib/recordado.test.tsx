import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { Contexto, type MemoriaDePantallas } from "./memoria-de-pantallas";
import { useRecordado } from "./recordado";

const memoria = (vistas?: Map<string, unknown>): MemoriaDePantallas => ({
  inventario: {},
  compras: {},
  ofertas: {},
  productos: { pagina: {}, metricas: {} },
  pagar: { pagina: {}, opciones: {} },
  ...(vistas ? { vistas } : {}),
});

function Lista({ filtro }: { filtro: string }) {
  const [filas] = useRecordado<string[]>("filas", filtro);
  return <p>{filas ? filas.join(", ") || "No hay filas" : "esperando"}</p>;
}

const ver = (filtro: string, vistas?: Map<string, unknown>) =>
  renderToStaticMarkup(
    <Contexto.Provider value={memoria(vistas)}>
      <Lista filtro={filtro} />
    </Contexto.Provider>,
  );

it("al volver a una pestaña los datos ya están en el primer dibujo", () => {
  const vistas = new Map<string, unknown>([
    [JSON.stringify(["filas", "todas"]), ["a", "b"]],
  ]);
  expect(ver("todas", vistas)).toContain("a, b");
  // Con otros filtros no se muestran los de antes como si fueran éstos.
  expect(ver("vencidas", vistas)).toContain("esperando");
});

it("sin nada recordado espera: vacío es una respuesta del servidor", () => {
  expect(ver("todas")).toContain("esperando");
  expect(
    ver("todas", new Map([[JSON.stringify(["filas", "todas"]), []]])),
  ).toContain("No hay filas");
  expect(renderToStaticMarkup(<Lista filtro="todas" />)).toContain("esperando");
});
