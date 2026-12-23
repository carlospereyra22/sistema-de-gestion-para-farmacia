import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { cambiarGuardado, crearMarca, useEnPantalla } from "./en-pantalla";
import { Contexto, type MemoriaDePantallas } from "./memoria-de-pantallas";

function Pantalla() {
  const [pagina] = useEnPantalla("clientes.pagina", 1);
  const [buscar] = useEnPantalla("clientes.buscar", () => "nada");
  return (
    <p>
      página {pagina}, buscó {buscar}
    </p>
  );
}
const memoria = (vistas?: Map<string, unknown>): MemoriaDePantallas => ({
  inventario: {},
  compras: {},
  ofertas: {},
  productos: { pagina: {}, metricas: {} },
  pagar: { pagina: {}, opciones: {} },
  vistas,
});
const ver = (valor: MemoriaDePantallas | null) =>
  renderToStaticMarkup(
    <Contexto.Provider value={valor}>
      <Pantalla />
    </Contexto.Provider>,
  );

it("la primera vez usa lo inicial, con o sin memoria", () => {
  expect(ver(null)).toContain("página 1, buscó nada");
  expect(ver(memoria())).toContain("página 1, buscó nada");
});

it("al volver arranca con lo que se dejó puesto, también si quedó vacío", () => {
  const vistas = new Map<string, unknown>([
    ["puesto:clientes.pagina", 3],
    ["puesto:clientes.buscar", ""],
  ]);
  const html = ver(memoria(vistas));
  expect(html).toContain("página 3, buscó ");
  expect(html).not.toContain("nada");
});

it("otra empresa o sucursal tiene otra memoria: arranca de cero", () => {
  expect(ver(memoria(new Map()))).toContain("página 1, buscó nada");
});

it("lo que se registró después de irse a otra pantalla no vuelve cargado", () => {
  const vistas = new Map<string, unknown>([
    ["puesto:inventario.recibir.producto", "ibuprofeno"],
    ["puesto:clientes.pagina", 3],
  ]);
  cambiarGuardado(vistas, "inventario.recibir.producto", "");
  cambiarGuardado(vistas, "clientes.pagina", (antes: number) => antes + 1);
  // Sin clave, o si nunca se guardó, no hace nada.
  cambiarGuardado(vistas, undefined, "x");
  cambiarGuardado(vistas, "otra", "x");
  expect([...vistas]).toEqual([
    ["puesto:inventario.recibir.producto", ""],
    ["puesto:clientes.pagina", 4],
  ]);
});

it("la marca de «sin guardar» sigue al volver y se borra al guardar", () => {
  const recordada = memoria();
  const marca = crearMarca(recordada, "organizacion.tocada");
  expect(marca.current).toBe(false);
  marca.current = true;
  expect(crearMarca(recordada, "organizacion.tocada").current).toBe(true);
  marca.current = false;
  expect(crearMarca(recordada, "organizacion.tocada").current).toBe(false);
  // Sin memoria (sin sesión) es una marca común.
  const suelta = crearMarca(null, "organizacion.tocada");
  suelta.current = true;
  expect(suelta.current).toBe(true);
});
