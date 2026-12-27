import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { PlantillaDeEtiqueta } from "@gestion/contracts";
import { ConfigurarEtiquetaDialog } from "./configurar-etiqueta-dialog";
import { PLANTILLA_INICIAL } from "./lib/plantilla-etiqueta";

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
it("ofrece diseños con distintas formas, la forma suelta y el color", () => {
  const html = ventana();
  for (const nombre of ["Hoja", "Cupón", "Colgante", "Redonda", "Sello"])
    expect(html).toContain(`aria-label="Diseño ${nombre}"`);
  expect(html).toMatch(/aria-pressed="true" aria-label="Forma Recta"/);
  expect(html).toContain('aria-label="Color Negro"');
});
