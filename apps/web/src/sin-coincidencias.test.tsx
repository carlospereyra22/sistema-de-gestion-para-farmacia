import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SinCoincidencias } from "./sin-coincidencias";

it("sólo dice que no hay cuando el servidor contestó (SISTEMA-194)", () => {
  expect(renderToStaticMarkup(<SinCoincidencias estado="lista" />)).toBe(
    "Sin coincidencias.",
  );
  const buscando = renderToStaticMarkup(<SinCoincidencias estado="buscando" />);
  expect(buscando).toContain("aparece-si-tarda");
  expect(buscando).not.toContain("Sin coincidencias");
  const fallo = renderToStaticMarkup(<SinCoincidencias estado="fallo" />);
  expect(fallo).toContain("No se pudo buscar");
  expect(fallo).not.toContain("Sin coincidencias");
});
