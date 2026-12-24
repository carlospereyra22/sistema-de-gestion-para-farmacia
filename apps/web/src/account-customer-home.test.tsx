import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { AccountCustomerHome } from "./account-customer-home";
import type { CustomerAccount } from "./lib/api";

const account: CustomerAccount = {
  id: "ana",
  name: "Ana Gómez",
  active: true,
  creditEnabled: true,
  creditLimitMinor: null,
  balanceMinor: "820000",
  movements: [],
};
const props = {
  disabled: false,
  loading: false,
  onSelect: () => {},
  onCreate: () => {},
};

it("muestra indicadores generales y clientes sin abrir ninguna cuenta", () => {
  const html = renderToStaticMarkup(
    <AccountCustomerHome
      {...props}
      accounts={[
        account,
        { ...account, id: "juan", name: "Juan", balanceMinor: "-500" },
      ]}
    />,
  );
  expect(html).toContain("Total por cobrar");
  expect(html).toContain("8.200,00");
  expect(html).toContain("Clientes con deuda");
  expect(html).toContain("Ana Gómez");
  expect(html).toContain("Juan");
  expect(html).toContain("Nuevo cliente");
  expect(html).not.toContain("Cuenta del cliente");
  expect(html).not.toContain("Resumen del cobro");
});
it("invita a crear el primer cliente cuando la organización no tiene ninguno", () => {
  const html = renderToStaticMarkup(
    <AccountCustomerHome {...props} accounts={[]} />,
  );
  expect(html).toContain("Todavía no hay clientes.");
  expect(html).toContain("Crear el primer cliente");
});

it("no inventa un saldo cero y conserva el saldo al revalidar", () => {
  const ver = (accounts: CustomerAccount[]) =>
    renderToStaticMarkup(
      <AccountCustomerHome {...props} loading accounts={accounts} />,
    );
  expect(ver([])).not.toContain("0,00");
  expect(ver([])).not.toContain("Todavía no hay clientes");
  // Ya se leyó y no hay ninguno: al volver no parpadea (SISTEMA-194).
  const leida = renderToStaticMarkup(
    <AccountCustomerHome {...props} loading sinDatos={false} accounts={[]} />,
  );
  expect(leida).toContain("Todavía no hay clientes.");
  expect(leida).toContain("0 clientes");
  expect(leida).toContain("0,00");
  expect(leida).not.toContain("Cargando cuentas…");
  expect(ver([account])).toContain("8.200,00");
  expect(ver([account])).toContain(account.name);
});
it("no lista ni cuenta a los clientes eliminados (SISTEMA-200)", () => {
  const html = renderToStaticMarkup(
    <AccountCustomerHome
      {...props}
      accounts={[
        { ...account, name: "Nahuel", active: false, balanceMinor: "0" },
      ]}
    />,
  );
  expect(html).not.toContain("Nahuel");
  expect(html).not.toContain("Eliminado");
});
