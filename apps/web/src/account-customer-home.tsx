import { useMemo } from "react";

import { AccountCustomerList } from "./account-customer-panels";
import { AccountSummary } from "./account-summary";
import { cuentasALaVista } from "./lib/account-customer-selection";
import type { CustomerAccount } from "./lib/api";
import { useEnPantalla } from "./lib/en-pantalla";

export function AccountCustomerHome({
  accounts: todas,
  disabled,
  loading,
  sinDatos,
  onReintentar,
  onSelect,
  onCreate,
}: {
  accounts: CustomerAccount[];
  disabled: boolean;
  loading: boolean;
  sinDatos?: boolean;
  onReintentar?: () => void;
  onSelect: (id: string) => void;
  onCreate: (name?: string) => void;
}) {
  const accounts = useMemo(() => cuentasALaVista(todas), [todas]);
  const [query, setQuery] = useEnPantalla("cuentas.buscar", "");
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <AccountCustomerList
        accounts={accounts}
        disabled={disabled}
        loading={loading}
        sinDatos={sinDatos}
        onReintentar={onReintentar}
        query={query}
        onQuery={setQuery}
        onSelect={onSelect}
        onCreate={onCreate}
        summary={
          <AccountSummary
            // Sin clientes ya se sabe que es $ 0,00: no desaparece al actualizar.
            pendiente={(sinDatos ?? loading) && !accounts.length}
            debtMinor={accounts.reduce(
              (sum, account) => sum + Math.max(Number(account.balanceMinor), 0),
              0,
            )}
            enabled={accounts.filter((account) => account.creditEnabled).length}
            owing={
              accounts.filter((account) => Number(account.balanceMinor) > 0)
                .length
            }
          />
        }
      />
    </div>
  );
}
