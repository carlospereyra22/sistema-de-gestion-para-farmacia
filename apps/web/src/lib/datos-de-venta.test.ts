import { expect, it } from "vitest";

import type { StockLot } from "./api";
import {
  datosDeVentaVacios,
  empezarVuelta,
  estaAlDia,
  sumarRespuesta,
} from "./datos-de-venta";

const lote = (productId: string, id: string) => ({ id, productId }) as StockLot;
const precio = (productId: string, amountMinor: string) => ({
  productId,
  amountMinor,
  source: "LIST",
});
const LISTA = "cliente:lista";
const primera = {};
const conUno = sumarRespuesta(
  empezarVuelta(datosDeVentaVacios(), primera, "org:suc", LISTA),
  primera,
  ["p1"],
  [lote("p1", "l1")],
  { listName: "General", prices: [precio("p1", "100")] },
);

it("al actualizar queda lo anterior a la vista, sin darlo por válido", () => {
  expect(estaAlDia(conUno, primera, LISTA, "p1")).toBe(true);
  const segunda = {};
  const actualizando = empezarVuelta(conUno, segunda, "org:suc", LISTA);
  expect(actualizando.lotes.get("p1")).toHaveLength(1);
  expect(actualizando.precios.porProducto.get("p1")?.amountMinor).toBe("100");
  // Ni para agregar ni para cobrar: falta que el servidor lo confirme.
  expect(estaAlDia(actualizando, segunda, LISTA, "p1")).toBe(false);
  expect(estaAlDia(actualizando, primera, LISTA, "p1")).toBe(false);
});

it("lo nuevo reemplaza a lo anterior, también si se quedó sin stock", () => {
  const segunda = {};
  const datos = sumarRespuesta(
    empezarVuelta(conUno, segunda, "org:suc", LISTA),
    segunda,
    ["p1"],
    [],
    { listName: "General", prices: [precio("p1", "120")] },
  );
  expect(datos.lotes.get("p1")).toEqual([]);
  expect(datos.precios.porProducto.get("p1")?.amountMinor).toBe("120");
  expect(estaAlDia(datos, segunda, LISTA, "p1")).toBe(true);
  // Un producto que el servidor ya no cotiza no conserva el precio viejo.
  const tercera = {};
  const sinPrecio = sumarRespuesta(
    empezarVuelta(datos, tercera, "org:suc", LISTA),
    tercera,
    ["p1"],
    [],
    { listName: "General", prices: [] },
  );
  expect(sinPrecio.precios.porProducto.has("p1")).toBe(false);
  expect(estaAlDia(sinPrecio, tercera, LISTA, "p1")).toBe(false);
});

it("con otro cliente o lista los precios anteriores no se muestran", () => {
  const otra = empezarVuelta(conUno, {}, "org:suc", "otro:lista");
  expect(otra.precios.porProducto.size).toBe(0);
  expect(otra.lotes.get("p1")).toHaveLength(1);
});

it("con otra sucursal no queda nada de la anterior", () => {
  const otra = empezarVuelta(conUno, {}, "org:otra", LISTA);
  expect(otra.lotes.size).toBe(0);
  expect(otra.precios.porProducto.size).toBe(0);
});

it("una respuesta de la vuelta anterior no cambia nada", () => {
  const actualizando = empezarVuelta(conUno, {}, "org:suc", LISTA);
  expect(
    sumarRespuesta(actualizando, primera, ["p1"], [], {
      listName: "",
      prices: [],
    }),
  ).toBe(actualizando);
});
