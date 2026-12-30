import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { OrganizationWorkspace } from "./organization-workspace";
import type { OrganizationTab } from "./lib/workspace-location";

function render(tab: OrganizationTab) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <OrganizationWorkspace
        token="test"
        organizationId="org"
        tab={tab}
        onTabChange={vi.fn()}
        onBranchesChange={vi.fn()}
        onNameChange={vi.fn()}
        onUsers={vi.fn()}
      />
    </MemoryRouter>,
  );
}
describe("organization workspace", () => {
  it.each(["general", "fiscal", "mercadopago", "branches", "tickets"] as const)(
    "has the five organization sections on %s",
    (tab) => {
      const html = render(tab);
      const nav = html.match(/<nav[\s\S]*?<\/nav>/)?.[0] ?? "";
      expect(nav.match(/<button/g)).toHaveLength(5);
      expect(nav).toContain("Facturación");
      expect(nav).toContain("Medios de cobro");
      expect(nav).toContain("Datos generales");
      expect(nav).toContain("Sucursales");
      expect(nav).toContain("Tickets y comprobantes");
      expect(nav).not.toContain("Usuarios");
      expect(nav).not.toContain("Roles");
      expect(html).not.toContain("Configuración general");
      expect(nav.match(/aria-current="page"/g)).toHaveLength(1);
    },
  );
  it("las cuentas van juntas en «Medios de cobro», sólo las habilitadas (SISTEMA-225)", () => {
    const con = (
      puedeMercadoPago: boolean,
      cobrosHabilitados: ("MODO" | "PAYWAY")[] = ["MODO"],
      tab: OrganizationTab = "modo",
    ) =>
      renderToStaticMarkup(
        <MemoryRouter>
          <OrganizationWorkspace
            token="test"
            organizationId="org"
            tab={tab}
            onTabChange={vi.fn()}
            onBranchesChange={vi.fn()}
            onNameChange={vi.fn()}
            onUsers={vi.fn()}
            puedeMercadoPago={puedeMercadoPago}
            cobrosHabilitados={cobrosHabilitados}
          />
        </MemoryRouter>,
      );
    const pestanasDe = (html: string) =>
      html.match(/<nav[\s\S]*?<\/nav>/)?.[0] ?? "";
    const cuentasDe = (html: string) =>
      html.match(/aria-label="Medios de cobro"[\s\S]*?<\/div>/)?.[0] ?? "";
    const elegidas = (texto: string) =>
      texto.match(
        /<button[^>]*(aria-current|aria-selected="true")[\s\S]*?<\/button>/g,
      ) ?? [];
    const pestanas = pestanasDe(con(true));
    const cuentas = cuentasDe(con(true));
    // Una sola pestaña, marcada también cuando se mira MODO.
    expect(pestanas).not.toContain("MODO");
    expect(elegidas(pestanas)).toHaveLength(1);
    expect(elegidas(pestanas)[0]).toContain("Medios de cobro");
    expect(cuentas).toContain("Mercado Pago");
    expect(cuentas).not.toContain("Payway");
    expect(elegidas(cuentas)).toHaveLength(1);
    expect(elegidas(cuentas)[0]).toContain("MODO");
    expect(con(true)).toContain("Revisando la conexión con MODO");
    expect(cuentasDe(con(true, ["MODO", "PAYWAY"]))).toContain("Payway");
    // Con Mercado Pago solo no hay qué elegir: va directo.
    const solo = con(true, [], "mercadopago");
    expect(cuentasDe(solo)).toBe("");
    expect(solo).toContain("Revisando la conexión con Mercado Pago");
    // Es el mismo permiso que Mercado Pago: sin él no se ve ninguno.
    expect(con(false)).not.toContain("MODO");
    expect(pestanasDe(con(false))).not.toContain("Medios de cobro");
  });
  it("Stock mínimo aparece con permiso de inventario y abre su panel (SISTEMA-178)", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <OrganizationWorkspace
          token="test"
          organizationId="org"
          tab="stock"
          onTabChange={vi.fn()}
          onBranchesChange={vi.fn()}
          onNameChange={vi.fn()}
          onUsers={vi.fn()}
          stockMinimo={{
            sucursales: [
              { id: "b1", name: "Centro" },
              { id: "b2", name: "Norte" },
            ],
            sucursalActual: "b2",
            puedeEditar: true,
          }}
        />
      </MemoryRouter>,
    );
    const nav = html.match(/<nav[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(nav).toContain("Stock mínimo");
    expect(html).toContain("Mínimo para volver a pedir");
    expect(html).toContain("Norte");
    expect(html).toContain("Mínimo general");
    expect(html).toContain('role="tablist"');
    expect(html).toContain("Guardar mínimos");
  });
  it("no pide el código de la sucursal: se genera solo", () => {
    const html = render("branches");

    expect(html).toContain("Nueva sucursal");
    expect(html).not.toContain("Código");
  });
  it("provides shortcuts from the summary without an active-branch KPI", () => {
    const html = render("general");
    expect(html).toContain("Datos de la organización");
    expect(html).toContain("Ir a sucursales");
    expect(html).toContain("Configurar tickets");
    expect(html).not.toContain("sucursales activas");
  });
  it("keeps ticket configuration limited to existing identity and attendant data", () => {
    const html = render("tickets");
    expect(html).toContain("Encabezado de los tickets");
    expect(html).toContain("Nombre de quien atiende");
    expect(html).not.toContain("58 mm");
    expect(html).not.toContain("Alineación");
    expect(html).not.toContain("Negrita");
    expect(html).not.toContain("Centenario");
  });
});
