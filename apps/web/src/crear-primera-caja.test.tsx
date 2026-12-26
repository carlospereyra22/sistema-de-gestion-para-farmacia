import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { CrearPrimeraCaja } from "./crear-primera-caja";

const ventana = (puedeCrear: boolean) =>
  renderToStaticMarkup(
    <CrearPrimeraCaja
      token="t"
      organizationId="o"
      branchId="b"
      sucursal="Centro"
      puedeCrear={puedeCrear}
      onCreada={() => undefined}
      onCerrar={() => undefined}
    />,
  );

it("sin cajas ofrece crear una, con el fondo difuminado (SISTEMA-204)", () => {
  const html = ventana(true);
  expect(html).toContain("Crear nueva caja");
  expect(html).toContain("backdrop:backdrop-blur-sm");
  expect(html).toContain('value="Caja 1"');
  expect(html).toContain("Centro");
});

it("quien no puede crearla lee a quién pedírsela", () => {
  const html = ventana(false);
  expect(html).not.toContain("Crear nueva caja");
  expect(html).toContain("Pedile a quien administra");
});
