import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { OrganizationPrintFormat } from "./organization-print-format";

it("offers ticket or A4 as the organization's default print format", () => {
  const html = renderToStaticMarkup(
    <OrganizationPrintFormat token="t" organizationId="o" />,
  );
  expect(html).toContain("Formato de impresión predeterminado");
  expect(html).toContain('role="radiogroup"');
  expect(html).toContain("Ticket térmico");
  expect(html).toContain("Hoja A4");
  // Mientras carga la preferencia no se puede elegir.
  expect(html.match(/disabled=""/g)).toHaveLength(2);
  expect(html).not.toContain("<select");
});

it("la primera vez guarda el lugar de cada sucursal conocida (SISTEMA-194)", () => {
  const lugares = (sucursales?: number) =>
    renderToStaticMarkup(
      <OrganizationPrintFormat
        token="t"
        organizationId="nueva"
        sucursales={sucursales}
      />,
    ).match(/<li aria-hidden/g)?.length;
  expect(lugares(3)).toBe(3);
  expect(lugares()).toBe(1);
});
