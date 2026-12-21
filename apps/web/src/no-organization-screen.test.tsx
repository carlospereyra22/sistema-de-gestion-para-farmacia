import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { NoOrganizationScreen } from "./no-organization-screen";

it("avisa que el usuario no tiene empresa y deja salir", () => {
  const html = renderToStaticMarkup(
    <NoOrganizationScreen email="sin@example.com" onLogout={() => {}} />,
  );

  expect(html).toContain("Tu usuario no tiene empresa");
  expect(html).toContain("sin@example.com");
  expect(html).toContain("Cerrar sesión");
});
