import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { AvisoPadronAtrasado } from "./aviso-padron-atrasado";

it("dice desde cuándo no se actualizan los precios, en hora de Argentina", () => {
  const html = renderToStaticMarkup(
    <AvisoPadronAtrasado desde="2026-12-16T12:00:00.000Z" />,
  );
  expect(html).toContain("Precios de medicamentos sin actualizar");
  expect(html).toMatch(/16\/12.*09:00/);
});
