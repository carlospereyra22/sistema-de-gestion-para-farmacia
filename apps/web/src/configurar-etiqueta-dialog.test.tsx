import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { PlantillaDeEtiqueta } from "@gestion/contracts";
import { ConfigurarEtiquetaDialog } from "./configurar-etiqueta-dialog";
import { PLANTILLA_INICIAL } from "./lib/plantilla-etiqueta";

const ventana = (cambio: Partial<PlantillaDeEtiqueta> = {}) =>
  renderToStaticMarkup(
    <ConfigurarEtiquetaDialog
      inicial={{ ...PLANTILLA_INICIAL, ...cambio }}
      negocio={{ nombre: "Farmacia Sol" }}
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
  expect(html).toMatch(/aria-checked="true" aria-label="Nombre del producto"/);
  expect(html).toMatch(/aria-checked="false" aria-label="Precio"/);
  expect(html).toContain("80 por hoja");
  expect(html).not.toContain("bg-amber-50");
});
it("los ajustes aparecen con el dato prendido", () => {
  expect(ventana()).not.toContain("Precios redondos");
  const html = ventana(prender("precio", "texto"));
  expect(html).toContain("Precios redondos");
  expect(html).toContain("Negrita: Precio");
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
