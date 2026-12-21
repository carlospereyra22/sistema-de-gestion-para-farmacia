import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmpresasDelDueno } from "./platform-empresas-del-dueno";

describe("empresas de un dueño (SISTEMA-178)", () => {
  it("muestra la empresa actual y el atajo para sumar otra", () => {
    const html = renderToStaticMarkup(
      <EmpresasDelDueno
        token="t"
        correo="owner@demo.local"
        titulo="Empresas de este dueño"
        actual={{ id: "o1", name: "Demo Organization", rubro: "FARMACIA" }}
        onSumar={() => {}}
      />,
    );
    expect(html).toContain("Empresas de este dueño");
    expect(html).toContain("Demo Organization");
    expect(html).toContain("Farmacia · Esta empresa");
    expect(html).toContain("Sumar otra empresa");
  });
});
