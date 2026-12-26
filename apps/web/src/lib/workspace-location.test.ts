import { describe, expect, it } from "vitest";
import {
  comoSeDejo,
  readWorkspaceLocation,
  workspaceLocation,
  type WorkspaceView,
} from "./workspace-location";

describe("workspace navigation", () => {
  it.each<WorkspaceView>([
    "Inicio",
    "Ventas",
    "Productos",
    "Categorías y laboratorios",
    "Listas de precios",
    "Inventario",
    "Caja",
    "Compras",
    "Transferencias",
    "Reportes",
    "Clientes",
    "Mascotas",
    "Trabajos",
    "Cuentas corrientes",
    "Cuentas por pagar",
    "Proveedores",
    "Administración",
    "Organización",
  ])("restores %s from the URL after reload", (view) => {
    const url = workspaceLocation(new URLSearchParams(), view);
    expect(
      readWorkspaceLocation(new URLSearchParams(url.toString())).view,
    ).toBe(view);
  });
  it("restores sales history and administration subsections", () => {
    expect(
      readWorkspaceLocation(
        workspaceLocation(new URLSearchParams(), "Ventas", "history"),
      ).salesScreen,
    ).toBe("history");
    for (const tab of ["users", "roles"] as const)
      expect(
        readWorkspaceLocation(
          workspaceLocation(new URLSearchParams(), "Administración", tab),
        ).administrationTab,
      ).toBe(tab);
  });
  it("handles unknown locations safely", () => {
    expect(
      readWorkspaceLocation(
        new URLSearchParams("pagina=unknown&seccion=history"),
      ),
    ).toEqual({
      view: "Inicio",
      salesScreen: "pos",
      administrationTab: "users",
      organizationTab: "general",
    });
  });
  it("clears the previous subsection without changing unrelated parameters", () => {
    const current = new URLSearchParams(
      "pagina=ventas&seccion=history&other=1",
    );
    const next = workspaceLocation(current, "Productos");
    expect(next.get("seccion")).toBeNull();
    expect(next.get("other")).toBe("1");
    expect(current.get("seccion")).toBe("history");
  });
  it("does not carry report filters to other pages", () => {
    const next = workspaceLocation(
      new URLSearchParams(
        "pagina=reportes&seccion=ventas&periodo=custom&desde=2026-10-01&hasta=2026-10-05&sucursal=b1&comparar=none&other=1",
      ),
      "Caja",
    );
    expect(Object.fromEntries(next)).toEqual({ pagina: "caja", other: "1" });
  });
  it.each([
    "general",
    "fiscal",
    "mercadopago",
    "branches",
    "tickets",
    "stock",
  ] as const)("restores the independent organization section %s", (tab) => {
    const location = readWorkspaceLocation(
      workspaceLocation(new URLSearchParams(), "Organización", tab),
    );
    expect(location.view).toBe("Organización");
    expect(location.organizationTab).toBe(tab);
    expect(location.administrationTab).toBe("users");
  });
  it("keeps old organization bookmarks working outside user administration", () => {
    const location = readWorkspaceLocation(
      new URLSearchParams("pagina=administracion&seccion=branches"),
    );
    expect(location.view).toBe("Organización");
    expect(location.organizationTab).toBe("branches");
  });
  it("Reportes vuelve con su pestaña y sus filtros; otra pantalla no los arrastra", () => {
    const reportes = new URLSearchParams(
      "pagina=reportes&seccion=productos&periodo=last7",
    );
    const enInventario = workspaceLocation(reportes, "Inventario");
    expect(enInventario.toString()).toBe("pagina=inventario");
    const ir = () => workspaceLocation(enInventario, "Reportes");
    expect(comoSeDejo(ir(), reportes).toString()).toBe(reportes.toString());
    expect(comoSeDejo(ir(), undefined).toString()).toBe("pagina=reportes");
    // Lo que se dejó en otra pantalla no sirve.
    expect(comoSeDejo(ir(), enInventario).toString()).toBe("pagina=reportes");
  });
});
