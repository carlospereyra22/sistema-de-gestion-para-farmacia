import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { PlantillaDeEtiqueta } from "@gestion/contracts";
import { ConfigurarEtiquetaDialog } from "./configurar-etiqueta-dialog";
import {
  aplicarDiseno,
  DISENOS_LISTOS,
  OFERTA_INICIAL,
  PLANTILLA_INICIAL,
} from "./lib/plantilla-etiqueta";

const ventana = (cambio: Partial<PlantillaDeEtiqueta> = {}) =>
  renderToStaticMarkup(
    <ConfigurarEtiquetaDialog
      inicial={{ ...PLANTILLA_INICIAL, ...cambio }}
      negocio={{ nombre: "Farmacia Sol", logo: null }}
      guardar={() => Promise.resolve()}
      onClose={() => {}}
    />,
  );
const prender = (...tipos: string[]) => ({
  bloques: PLANTILLA_INICIAL.bloques.map((b) => ({
    ...b,
    visible: tipos.includes(b.tipo),
  })),
});

it("muestra cada dato con su interruptor y el precio arranca apagado", () => {
  const html = ventana();
  expect(html).toMatch(/aria-checked="true" aria-label="Nombre"/);
  expect(html).toMatch(/aria-checked="false" aria-label="Precio"/);
  expect(html).toContain("80 por hoja");
  expect(html).not.toContain("bg-amber-50");
});
it("los ajustes aparecen con el dato prendido", () => {
  expect(ventana()).not.toContain("Precios redondos");
  const html = ventana(prender("precio", "texto"));
  expect(html).toContain("Precios redondos");
  expect(html).toContain("Negrita: Precio");
  // Sin nombre ni número a la vista, no se ofrece ponerlo al lado.
  expect(html).toContain("Dónde va");
  expect(html).not.toContain("Con el número");
  expect(html).toContain("Qué dice");
  expect(html).toContain("Falta escribir el texto propio.");
  expect(html).toContain("Sin el código de barras no se puede escanear.");
});
it("avisa lo que no se puede leer o imprimir", () => {
  expect(ventana(prender("logo", "barras"))).toContain("no tiene logo cargado");
  const medida = { ancho: 25, alto: 30, margen: 8, separacion: 0 };
  expect(ventana({ tamano: "medida", medida })).toContain("muy finas");
  const vacia = ventana(prender());
  expect(vacia).toContain("Prendé al menos un dato");
  expect(vacia).toMatch(/disabled=""[^>]*>(?:(?!<button).)*Guardar/);
});
it("muestra tres diseños de cada grupo, siempre el puesto, y el resto con «Ver más»", () => {
  const disenos = (html: string) =>
    [...html.matchAll(/aria-label="Diseño ([^"]*)"/g)].map((m) => m[1]);
  expect(disenos(ventana())).toEqual([
    "Clásica",
    "Con precio",
    "Encabezado",
    "Marca",
    "Vidriera",
    "Vale",
  ]);
  expect(ventana()).toContain("Ver más (9)");
  expect(ventana()).toContain("Ver más (3)");
  const sello = DISENOS_LISTOS.find((d) => d.nombre === "Sello")!;
  expect(disenos(ventana(aplicarDiseno(PLANTILLA_INICIAL, sello)))[2]).toBe(
    "Sello",
  );
});
it("deja elegir la forma suelta y el color", () => {
  const html = ventana();
  expect(html).toMatch(/aria-pressed="true" aria-label="Forma Recta"/);
  expect(html).toContain('aria-label="Color de lo destacado: Negro"');
});
it("ofrece llevar el logo junto al nombre de la empresa", () => {
  const html = ventana({
    ...prender("logo", "empresa", "barras"),
    logoConNombre: "lado",
  });
  expect(html).toContain("Logo y nombre de tu empresa");
  // Juntos se mueven con el nombre: el logo no tiene flechas propias.
  expect(html).toContain('aria-label="Bajar Tu empresa"');
  expect(html).not.toContain('aria-label="Bajar Logo"');
});
it("la franja de oferta arranca sacada y, puesta, se configura", () => {
  expect(ventana()).toMatch(
    /aria-checked="false" aria-label="Que ya venga puesta"/,
  );
  expect(ventana()).not.toContain("Dónde va la franja");
  const html = ventana({ oferta: { ...OFERTA_INICIAL, visible: true } });
  expect(html).toContain("Qué dice la franja");
  expect(html).toContain("Cruzada der.");
  expect(html).toContain('aria-label="Color de la franja: Rojo"');
  // Correr los datos sólo tiene sentido con la franja cruzada.
  expect(html).not.toContain("Correr los datos");
  expect(
    ventana({
      oferta: { ...OFERTA_INICIAL, visible: true, lugar: "derecha" },
    }),
  ).toMatch(/aria-checked="false" aria-label="Correr los datos/);
});
