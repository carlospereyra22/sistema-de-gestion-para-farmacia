import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { PrecioConPvp } from "./producto-precio-pvp";

const ver = (cambios: Partial<Parameters<typeof PrecioConPvp>[0]> = {}) =>
  renderToStaticMarkup(
    <PrecioConPvp
      pvpMinor={235_200n}
      precio="2500"
      onPrecio={() => undefined}
      fijo={false}
      onFijo={() => undefined}
      sinActualizacion={false}
      {...cambios}
    />,
  );

it("muestra el PVP, el % que se le aumentó y el precio", () => {
  const html = ver();
  expect(html).toContain("2.352,00");
  expect(html).toContain('value="6.29"');
  expect(html).toContain('value="2500"');
  expect(html).toContain("Dejar el precio fijo");
});

it("al mismo precio que el PVP muestra sólo el precio de venta", () => {
  const html = ver({ precio: "2352" });
  expect(html).toContain("Precio de venta");
  expect(html).not.toContain("PVP");
});

it("fijo se ve con el candado; sin actualización no se ofrece", () => {
  expect(ver({ fijo: true })).toContain('aria-pressed="true"');
  const congelado = ver({ sinActualizacion: true });
  expect(congelado).toContain("no cambia solo");
  expect(congelado).not.toContain("aria-pressed");
});
