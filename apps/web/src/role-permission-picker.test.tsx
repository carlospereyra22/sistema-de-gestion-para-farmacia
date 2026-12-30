import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  rolePermissionLabel,
  rolePermissionModules,
  toggleRolePermission,
} from "./lib/role-permissions";
import { RolePermissionPicker } from "./role-permission-picker";

describe("permisos por módulo", () => {
  it("conserva todas las capacidades que ya ofrecía el editor", () => {
    const codes = new Set(
      rolePermissionModules.flatMap((module) =>
        module.permissions.map(({ code }) => code),
      ),
    );
    expect(codes).toEqual(
      new Set([
        "USER_READ",
        "USER_MANAGE",
        "ROLE_READ",
        "ROLE_MANAGE",
        "ORGANIZATION_READ",
        "ORGANIZATION_MANAGE",
        "CATALOG_READ",
        "CATALOG_MANAGE",
        "PARTY_READ",
        "PARTY_MANAGE",
        "INVENTORY_READ",
        "INVENTORY_MANAGE",
        "COST_READ",
        "OFFER_READ",
        "OFFER_MANAGE",
        "SALE_READ",
        "SALE_MANAGE",
        "CASH_READ",
        "CASH_MANAGE",
        "ACCOUNT_READ",
        "ACCOUNT_MANAGE",
        "REPORT_READ",
        "REPORT_PROFIT_READ",
        "REPORT_EXPORT",
        "PURCHASE_READ",
        "PURCHASE_MANAGE",
        "PURCHASE_RECEIVE",
        "PAYABLE_READ",
        "PAYABLE_MANAGE",
        "PAYABLE_PAY",
        "TREASURY_READ",
        "TREASURY_MANAGE",
        "ACCOUNTING_READ",
        "ACCOUNTING_MANAGE",
        "PREVENTA_SELL",
        "PREVENTA_DELIVER",
        "PREVENTA_MANAGE",
        // Permisos detallados (SISTEMA-152).
        "SALE_DISCOUNT",
        "SALE_PRICE_OVERRIDE",
        "SALE_MANUAL_ITEM",
        "SALE_ACCOUNT",
        "SALE_CANCEL",
        "SALE_RETURN",
        "CASH_MOVEMENT",
        "CASH_CONFIGURE",
        "ACCOUNT_COLLECT",
        "INVENTORY_ADJUST",
        "CATALOG_PRICE",
        "SUPPLIER_MANAGE",
        "CATALOGO_ONLINE_MANAGE",
        // Varias sucursales del catálogo (SISTEMA-173).
        "CATALOGO_TODAS_SUCURSALES",
        "POINTS_MANAGE",
        "MERCADO_PAGO_MANAGE",
        "FISCAL_MANAGE",
      ]),
    );
  });

  it("muestra sólo los módulos que tiene la farmacia (SISTEMA-152)", () => {
    const html = renderToStaticMarkup(
      <RolePermissionPicker
        value={[]}
        onChange={() => undefined}
        modulos={{ catalog: true }}
      />,
    );
    expect(html).toContain("Tienda online");
    expect(html).not.toContain("Preventa");
    expect(html).not.toContain("Medios de cobro");
    expect(html).toContain("Hacer descuentos");
  });

  it("los medios de cobro aparecen con cualquiera de sus módulos (SISTEMA-225)", () => {
    for (const modulo of ["mercadoPago", "modo", "payway"])
      expect(
        renderToStaticMarkup(
          <RolePermissionPicker
            value={[]}
            onChange={() => undefined}
            modulos={{ [modulo]: true }}
          />,
        ),
      ).toContain("Medios de cobro");
  });

  it("sincroniza los controles que representan un mismo permiso", () => {
    const categories = rolePermissionModules.find(
      ({ title }) => title === "Categorías y laboratorios",
    );
    const products = rolePermissionModules.find(
      ({ title }) => title === "Productos",
    );
    expect(categories?.permissions[0].code).toBe("CATALOG_MANAGE");
    expect(products?.permissions[1].code).toBe("CATALOG_MANAGE");
    expect(
      toggleRolePermission(["CATALOG_MANAGE"], "CATALOG_MANAGE", true),
    ).toEqual(["CATALOG_MANAGE", "CATALOG_READ"]);
    expect(
      toggleRolePermission(["CATALOG_MANAGE"], "CATALOG_MANAGE", false),
    ).toEqual([]);
    expect(rolePermissionLabel("CATALOG_MANAGE")).toContain("categorías");
  });
});
