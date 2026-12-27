import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import type { CatalogProduct } from "./lib/api";
import {
  alternarFuera,
  borradorDeModelo,
  conCelda,
  conColor,
  conPropuestas,
  conTalle,
  MODELO_VACIO,
} from "./lib/modelos";
import { ElegirCombinacionDialog, SaleModeloDetail } from "./sale-modelo";
import { TallesYColores } from "./talles-y-colores";

const nada = () => {};

it("la grilla crea sólo las que tienen stock (SISTEMA-209)", () => {
  let b = conColor(conColor(conTalle(MODELO_VACIO, "1"), "Rosa"), "Blanco");
  b = { ...b, soloConStock: true };
  const dibujar = (valor: typeof b) =>
    renderToStaticMarkup(
      <TallesYColores valor={valor} onChange={nada} sucursal="Centro" />,
    );
  const vacia = dibujar(b);
  expect(vacia).toContain("0 combinaciones");
  expect(vacia).toContain("Escribí cuántas tenés de cada una");
  expect(vacia).not.toContain("Código de barras de");
  const html = dibujar(
    conCelda(b, { talle: "1", color: "Rosa" }, { cantidad: "5" }),
  );
  expect(html).toContain("1 combinación · 5 unidades");
  expect(html).toContain("Código de barras de Talle 1 · Rosa");
  expect(html).not.toContain("Código de barras de Talle 1 · Blanco");
  // La vacía sigue a mano para escribir; la cruz se ve sólo donde hay algo.
  expect(html).toContain('aria-label="Unidades de Talle 1 · Blanco"');
  const cruz = (cual: string) =>
    html.split(`aria-label="Quitar ${cual}"`)[1]!.split(">")[0];
  expect(cruz("Talle 1 · Rosa")).not.toContain("invisible");
  expect(cruz("Talle 1 · Blanco")).toContain("invisible");
});

it("la grilla pide unidades de cada combinación y cuenta lo que se crea", () => {
  let b = conColor(conColor(conTalle(MODELO_VACIO, "1"), "Rosa"), "Blanco");
  b = conCelda(b, { talle: "1", color: "Rosa" }, { cantidad: "5" });
  b = conCelda(b, { talle: "1", color: "Blanco" }, { cantidad: "1" });
  const dibujar = (valor: typeof b, soloConStock = true) =>
    renderToStaticMarkup(
      <TallesYColores
        valor={{ ...valor, soloConStock }}
        onChange={nada}
        iva="IVA_21"
        onIva={nada}
        conCosto
        sucursal="Centro"
        costo="Cargá el costo"
      />,
    );
  const html = dibujar(b);
  expect(html).toContain("Stock inicial en Centro");
  expect(html).toContain('aria-label="Unidades de Talle 1 · Rosa"');
  expect(html).toContain("2 combinaciones · 6 unidades");
  expect(html).toContain("Cargá el costo");
  expect(html).toContain('aria-label="Código de barras de Talle 1 · Blanco"');
  // Sin permiso de Inventario no hay unidades: se crean las marcadas.
  const sinBlanco = dibujar(
    alternarFuera(b, { talle: "1", color: "Blanco" }),
    false,
  );
  expect(sinBlanco).toContain("1 combinación ·");
  expect(sinBlanco).toContain('aria-label="Agregar Talle 1 · Blanco"');
  expect(dibujar(b, false)).not.toContain("Unidades de Talle");
  // «Todas» completa a las demás; una puede tener su precio y su costo.
  expect(html).toContain('aria-label="Precio de todas"');
  expect(html).toContain('aria-label="Margen de todas"');
  const otros = dibujar(
    conCelda(
      { ...b, comun: { precio: "9.500", costo: "4.000" } },
      { talle: "1", color: "Rosa" },
      { precio: "12.000", costo: "5.000" },
    ),
  );
  expect(otros).toContain('aria-label="Precio de Talle 1 · Rosa"');
  expect(otros).toContain('aria-label="Costo de Talle 1 · Blanco"');
  expect(otros).toContain('value="140"');
  expect(otros).toContain('value="137,5"');
  expect(otros).toContain("21 %");
  // Sin elegir nada no hay grilla, pero se ve dónde van el stock y los códigos.
  const vacio = dibujar(MODELO_VACIO);
  expect(vacio).not.toContain("<table");
  expect(vacio).toContain("el stock y los códigos");
  // El código interno se ve antes de guardar; con uno de barras no hace falta.
  const codigos = dibujar(
    conCelda(
      conPropuestas(b, {
        "1|rosa": { productId: "p", code: "SG000000000012" },
      }),
      { talle: "1", color: "Blanco" },
      { codigo: "779" },
    ),
  );
  expect(codigos).toContain("SG000000000012");
  expect(codigos).toContain("Usa el de barras");
});

it("lo ya cargado se ve con su stock y no se vuelve a pedir", () => {
  const guardadas = [
    {
      productId: "a",
      talle: "1",
      color: "Rosa",
      activo: true,
      priceMinor: "1",
      barcode: null,
      disponible: 4,
    },
  ];
  const modelo = {
    id: "m",
    nombre: "Body",
    categoryId: null,
    laboratoryId: null,
    combinaciones: guardadas,
  };
  const html = renderToStaticMarkup(
    <TallesYColores
      valor={{
        ...conCelda(
          conTalle(borradorDeModelo(modelo), "2"),
          { talle: "2", color: "Rosa" },
          { cantidad: "3" },
        ),
        soloConStock: true,
      }}
      onChange={nada}
      guardadas={guardadas}
      precioMinor={950000n}
      sucursal="Centro"
    />,
  );
  expect(html).toContain("Hay 4");
  expect(html).not.toContain('aria-label="Unidades de Talle 1 · Rosa"');
  expect(html).toContain('aria-label="Unidades de Talle 2 · Rosa"');
  expect(html).toContain("1 combinación para agregar");
});

it("en Ventas cada casillero dice cuántas quedan, contando la venta", () => {
  const producto = (id: string, talle: string, precio: string) =>
    ({
      id,
      name: `Body · Talle ${talle} · Rosa`,
      talle,
      color: "Rosa",
      prices: [{ amountMinor: precio }],
    }) as CatalogProduct;
  const dibujar = (otroPrecio: string) =>
    renderToStaticMarkup(
      <ElegirCombinacionDialog
        nombre="Body"
        productos={[
          producto("b", "2", otroPrecio),
          producto("a", "1", "950000"),
        ]}
        cargando={false}
        disponible={(id) => (id === "a" ? 3 : 1)}
        enVenta={(id) => (id === "b" ? 1 : 0)}
        onElegir={nada}
        onClose={nada}
      />,
    );
  const html = dibujar("950000");
  expect(html).toContain("Talle 1 · Rosa, quedan 3");
  expect(html).toMatch(/disabled=""[^>]*Talle 2 · Rosa, sin stock/);
  expect(html.indexOf(">1</th>")).toBeLessThan(html.indexOf(">2</th>"));
  expect(html.match(/9\.500,00/g)).toHaveLength(1);
  expect(dibujar("990000")).toContain("9.900,00");
});

it("el cuadro del modelo dice el total y ofrece elegir el talle", () => {
  const html = renderToStaticMarkup(
    <SaleModeloDetail
      grupo={{
        productId: "a",
        modeloId: "m",
        nombre: "Body manga larga",
        combinaciones: 12,
        disponible: 30,
        variosPrecios: true,
      }}
      precio="950000"
      foto={null}
      onElegir={nada}
      onLimpiar={nada}
    />,
  );
  expect(html).toContain("12 talles y colores");
  expect(html).toContain("30 disponibles");
  expect(html).toContain("Precio según talle");
  expect(html).toContain("Elegir talle");
});
