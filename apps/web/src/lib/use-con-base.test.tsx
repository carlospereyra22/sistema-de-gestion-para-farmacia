import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmpresasContext, useConBase } from "./empresas";

const Sonda = () => <>{useConBase() ? "con base" : "sin base"}</>;
const con = (modulosApagados: string[]) =>
  renderToStaticMarkup(
    <EmpresasContext.Provider
      value={{ empresas: [], modulosApagados, cambiar: () => {} }}
    >
      <Sonda />
    </EmpresasContext.Provider>,
  );

// SISTEMA-193: la pañalera no tiene Medicamentos y usa la base en Compras.
describe("useConBase", () => {
  it("la tienen la farmacia y la pañalera, no un comercio sin la base", () => {
    expect(con([])).toBe("con base");
    expect(con(["MEDICAMENTOS"])).toBe("con base");
    expect(con(["MEDICAMENTOS", "BASE_PVP"])).toBe("sin base");
  });
});
