import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CatalogoSemaforoStock } from "./catalogo-semaforo-stock";

const tarjeta = (bajoHasta = 10, medioHasta = 50) =>
  renderToStaticMarkup(
    <CatalogoSemaforoStock
      bajoHasta={bajoHasta}
      medioHasta={medioHasta}
      onBajoHasta={() => undefined}
      onMedioHasta={() => undefined}
    />,
  );

describe("semáforo de stock del catálogo (SISTEMA-133)", () => {
  it("arma la escala con los cortes adentro de su nivel, sin PVP", () => {
    const html = tarjeta();
    expect(html).toContain("Cortes del semáforo de stock");
    for (const nivel of ["Sin stock", "Bajo", "Medio", "Alto"])
      expect(html).toContain(nivel);
    expect(html).toContain('aria-label="Stock bajo hasta (unidades)"');
    expect(html).toContain("de 11 hasta");
    expect(html).toContain("más de");
    // Los miles con punto, también adentro de los campos.
    expect(tarjeta(1000, 1000000)).toContain("1.000.000");
    expect(tarjeta(1000, 1000000)).toContain('value="1.000"');
    expect(html).not.toContain("El stock bajo va desde 1 unidad");
    expect(html).not.toContain("PVP");
  });

  it("avisa si el medio no es mayor que el bajo", () => {
    expect(tarjeta(10, 10)).toContain(
      "El stock bajo va desde 1 unidad y el medio tiene que ser mayor",
    );
  });
});
