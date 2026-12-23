import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { OrganizationWorkspace } from "./organization-workspace";
import { RedondeoConfig, ReglaRedondeoDialog } from "./redondeo-config";
import { reglaEditable } from "./lib/redondeo";
import {
  readWorkspaceLocation,
  workspaceLocation,
} from "./lib/workspace-location";

const base = { token: "t", organizationId: "org" };

describe("Organización › Redondeo (SISTEMA-184)", () => {
  it("tiene su pestaña y su dirección propia", () => {
    const html = renderToStaticMarkup(
      <OrganizationWorkspace
        {...base}
        tab="redondeo"
        onTabChange={vi.fn()}
        onBranchesChange={vi.fn()}
        onNameChange={vi.fn()}
        onUsers={vi.fn()}
        redondeo={{ puedeEditar: true }}
      />,
    );
    const nav = html.match(/<nav[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(nav).toContain("Redondeo");
    expect(html).toContain("Redondeo de precios");
    expect(html).toContain("Nueva regla");
    const direccion = workspaceLocation(
      new URLSearchParams(),
      "Organización",
      "redondeo",
    );
    expect(readWorkspaceLocation(direccion).organizationTab).toBe("redondeo");
  });
  it("sin permiso de precios sólo se mira", () => {
    const html = renderToStaticMarkup(
      <RedondeoConfig {...base} puedeEditar={false} />,
    );
    expect(html).not.toContain("Nueva regla");
    expect(html).toContain("quien puede cambiar precios");
  });
  it("la regla nueva arranca de $ 100 en $ 100 con el ejemplo y el PVP exacto", () => {
    const html = renderToStaticMarkup(
      <ReglaRedondeoDialog
        {...base}
        inicial={reglaEditable()}
        onClose={vi.fn()}
        onGuardada={vi.fn()}
      />,
    );
    expect(html).toContain("Agregar categoría");
    expect(html).toContain("$ 7.600");
    expect(html).toContain("No se redondean");
    // Cada campo tiene su «?» que explica cómo usarlo.
    for (const campo of ["Nombre", "Precios hasta", "Hacia", "Terminación"])
      expect(html).toContain(`Qué es ${campo}`);
    expect(html).not.toContain("<select");
  });
  it("una excepción no pide cómo redondear", () => {
    const html = renderToStaticMarkup(
      <ReglaRedondeoDialog
        {...base}
        inicial={{ ...reglaEditable(), redondea: false }}
        onClose={vi.fn()}
        onGuardada={vi.fn()}
      />,
    );
    expect(html).not.toContain("Cómo se redondea");
    expect(html).toContain("dejar el precio exacto");
  });
  it("explica que el precio del producto no cambia", () => {
    const html = renderToStaticMarkup(<RedondeoConfig {...base} puedeEditar />);
    expect(html).toContain("sólo en Ventas");
    expect(html).toContain("el precio del producto no cambia");
    expect(html).not.toContain("Aplicar a los precios actuales");
  });
});
