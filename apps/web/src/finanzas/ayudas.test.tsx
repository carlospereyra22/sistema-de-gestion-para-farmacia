import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Boton } from "../boton";
import { MenuAcciones, Pestanas, TarjetaDato } from "./piezas";

describe("ayudas de Finanzas", () => {
  it("la pestaña activa muestra su «?» y todas explican la sección", () => {
    const html = renderToStaticMarkup(
      <Pestanas
        etiqueta="Secciones"
        valor="a"
        onChange={() => undefined}
        opciones={[
          {
            id: "a",
            label: "Libro diario",
            icono: null,
            ayuda: "Todos los asientos.",
          },
          { id: "b", label: "Plan", icono: null, ayuda: "Las cuentas." },
        ]}
      />,
    );
    expect(html).toContain('aria-label="Qué es Libro diario"');
    expect(html).toContain('aria-description="Las cuentas."');
  });

  it("la tarjeta con ayuda lleva su «?»", () => {
    const html = renderToStaticMarkup(
      <TarjetaDato
        etiqueta="Saldo total"
        valor="$ 1,00"
        icono={null}
        ayuda="La suma."
      />,
    );
    expect(html).toContain('aria-label="Qué es Saldo total"');
  });

  it("el botón con ayuda la describe y sin ayuda queda igual", () => {
    expect(
      renderToStaticMarkup(
        <Boton icono={null} ayuda="Arma los asientos.">
          Generar
        </Boton>,
      ),
    ).toContain('aria-description="Arma los asientos."');
    expect(
      renderToStaticMarkup(<Boton icono={null}>Generar</Boton>),
    ).not.toContain("aria-description");
  });

  it("el menú de acciones se dibuja cerrado aunque tenga detalles", () => {
    const html = renderToStaticMarkup(
      <MenuAcciones
        etiqueta="Más acciones"
        acciones={[
          {
            label: "Ver mayor",
            icono: null,
            onClick: () => undefined,
            detalle: "Todo.",
          },
        ]}
      />,
    );
    expect(html).toContain('aria-label="Más acciones"');
  });
});
