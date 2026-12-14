import { ajustesDesde, permisosEfectivos } from "./permisos-ajustados";

const cajero = ["SALE_READ", "SALE_MANAGE", "CASH_MANAGE"];

describe("permisos ajustados por persona (SISTEMA-152)", () => {
  it("un cajero de confianza suma descuentos y anular", () => {
    expect(
      permisosEfectivos(cajero, ["SALE_DISCOUNT", "SALE_CANCEL"], []),
    ).toEqual([
      "CASH_MANAGE",
      "SALE_CANCEL",
      "SALE_DISCOUNT",
      "SALE_MANAGE",
      "SALE_READ",
    ]);
  });

  it("a otro cajero se le puede sacar la caja", () => {
    expect(permisosEfectivos(cajero, [], ["CASH_MANAGE"])).toEqual([
      "SALE_MANAGE",
      "SALE_READ",
    ]);
  });

  it("si el rol base suma un permiso, le llega salvo que se lo hayan sacado", () => {
    expect(
      permisosEfectivos([...cajero, "ACCOUNT_COLLECT"], [], ["CASH_MANAGE"]),
    ).toEqual(["ACCOUNT_COLLECT", "SALE_MANAGE", "SALE_READ"]);
  });

  it("calcula lo agregado y lo quitado respecto del rol", () => {
    expect(
      ajustesDesde(cajero, ["SALE_READ", "SALE_MANAGE", "SALE_DISCOUNT"]),
    ).toEqual({ agregados: ["SALE_DISCOUNT"], quitados: ["CASH_MANAGE"] });
    expect(ajustesDesde(cajero, cajero)).toEqual({
      agregados: [],
      quitados: [],
    });
  });
});
