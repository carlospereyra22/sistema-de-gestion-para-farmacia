import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { EtiquetaDelProducto } from "./etiqueta-del-producto";
import {
  aplicarDiseno,
  DISENOS_CON_LOGO,
  OFERTA_INICIAL,
  PLANTILLA_INICIAL,
} from "./lib/plantilla-etiqueta";

const insignia = aplicarDiseno(
  PLANTILLA_INICIAL,
  DISENOS_CON_LOGO.find((d) => d.nombre === "Insignia")!,
);
const etiqueta = (cambio: {
  plantilla?: typeof PLANTILLA_INICIAL;
  precioMinor?: string | null;
}) =>
  renderToStaticMarkup(
    <EtiquetaDelProducto
      producto={{
        nombre: "Alcohol en gel",
        codigo: "SG123456789012",
        presentacion: "Unidad",
        precioMinor:
          cambio.precioMinor === undefined ? "198000" : cambio.precioMinor,
      }}
      plantilla={cambio.plantilla ?? insignia}
      negocio={{ nombre: "Farmacia Sol", logo: null }}
      onError={() => {}}
    />,
  ).replaceAll("\u00a0", " ");

it("sale con el diseño de la empresa y arranca con una hoja completa", () => {
  const html = etiqueta({});
  expect(html).toContain("63 × 63 mm · 12 por hoja · 1 hoja A4");
  expect(html).toContain('value="12"');
  expect(html).toContain("$ 1.980");
  expect(html).toContain("Etiqueta de Alcohol en gel, código SG123456789012");
  expect(etiqueta({ plantilla: PLANTILLA_INICIAL })).toContain("80 por hoja");
});
it("la franja de oferta no sale sola", () => {
  expect(etiqueta({})).toMatch(
    /aria-checked="false" aria-label="Franja de oferta"/,
  );
  expect(etiqueta({})).not.toContain("OFERTA");
  const puesta = {
    ...insignia,
    oferta: { ...OFERTA_INICIAL, visible: true },
  };
  expect(etiqueta({ plantilla: puesta })).toContain("OFERTA");
});
it("avisa si un código largo queda con las barras muy finas", () => {
  const con = (codigo: string) =>
    renderToStaticMarkup(
      <EtiquetaDelProducto
        producto={{ nombre: "Alcohol en gel", codigo }}
        plantilla={PLANTILLA_INICIAL}
        negocio={{}}
        onError={() => {}}
      />,
    );
  expect(con("7790040872202")).not.toContain("muy finas");
  expect(con("LOTE-ABCDEFGHIJ-0123456789")).toContain("muy finas");
});
it("avisa si el diseño lleva precio y el producto no tiene", () => {
  expect(etiqueta({})).not.toContain("no tiene precio");
  expect(etiqueta({ precioMinor: null })).toContain("no tiene precio");
  expect(
    etiqueta({ precioMinor: null, plantilla: PLANTILLA_INICIAL }),
  ).not.toContain("no tiene precio");
});
