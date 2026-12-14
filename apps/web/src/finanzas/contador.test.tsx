import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { canOpenView, soloFinanzas } from "../lib/workspace-permissions";
import { BotonContador, DialogoContador } from "./contador";
import { codigoDeLaDireccion, linkDeInvitacion } from "./contador-api";
import { InvitacionContador } from "./invitacion-contador";

const CODIGO = "a".repeat(40) + "-_Z";
const alcance = { token: "t", organizationId: "org" };

describe("link del contador", () => {
  it("arma el link con el origen de la gestión", () => {
    expect(linkDeInvitacion(CODIGO, "https://gestion.farmatec.ar")).toBe(
      `https://gestion.farmatec.ar/contador/${CODIGO}`,
    );
  });

  it("reconoce sólo direcciones /contador/<código de 43 caracteres>", () => {
    expect(codigoDeLaDireccion(`/contador/${CODIGO}`)).toBe(CODIGO);
    expect(codigoDeLaDireccion(`/contador/${CODIGO}/`)).toBe(CODIGO);
    expect(codigoDeLaDireccion("/contador/corto")).toBeNull();
    expect(codigoDeLaDireccion(`/contador/${CODIGO}x`)).toBeNull();
    expect(codigoDeLaDireccion(`/otra/${CODIGO}`)).toBeNull();
    expect(codigoDeLaDireccion("/")).toBeNull();
  });
});

describe("usuario sólo de Finanzas", () => {
  it("detecta al contador por sus permisos", () => {
    expect(soloFinanzas(["TREASURY_READ", "ACCOUNTING_READ"])).toBe(true);
    expect(
      soloFinanzas([
        "TREASURY_READ",
        "TREASURY_MANAGE",
        "ACCOUNTING_READ",
        "ACCOUNTING_MANAGE",
      ]),
    ).toBe(true);
    expect(soloFinanzas(["TREASURY_READ", "SALES_READ"])).toBe(false);
    expect(soloFinanzas([])).toBe(false);
  });

  it("no le abre Inicio ni otros módulos, sí Finanzas", () => {
    const contador = ["TREASURY_READ", "ACCOUNTING_READ"];
    expect(canOpenView("Inicio", contador)).toBe(false);
    expect(canOpenView("Ventas", contador)).toBe(false);
    expect(canOpenView("Contabilidad", contador)).toBe(true);
    expect(canOpenView("Tesorería", contador)).toBe(true);
    expect(canOpenView("Inicio", ["SALES_READ"])).toBe(true);
  });
});

describe("pantallas del contador", () => {
  it("el botón sólo aparece a quien administra usuarios", () => {
    expect(
      renderToStaticMarkup(
        <BotonContador
          alcance={alcance}
          permissionCodes={["ACCOUNTING_MANAGE"]}
        />,
      ),
    ).toBe("");
    const html = renderToStaticMarkup(
      <BotonContador alcance={alcance} permissionCodes={["USER_MANAGE"]} />,
    );
    expect(html).toContain("Contador");
    expect(html).toContain("ve sólo Finanzas");
  });

  it("el diálogo ofrece elegir entre sólo ver y modificar", () => {
    const html = renderToStaticMarkup(
      <DialogoContador alcance={alcance} onClose={() => undefined} />,
    );
    expect(html).toContain("Sólo ver");
    expect(html).toContain("Puede modificar");
    expect(html).toContain("Generar link");
  });

  it("la página del link arranca cargando la invitación", () => {
    expect(
      renderToStaticMarkup(<InvitacionContador codigo={CODIGO} />),
    ).toContain("Abriendo el link");
  });
});
