import { Wallet, ShieldCheck, Users } from "lucide-react";

export function AccountSummary({
  pendiente = false,
  debtMinor,
  enabled,
  owing,
}: {
  pendiente?: boolean;
  debtMinor: number;
  enabled: number;
  owing: number;
}) {
  const metrics = [
    {
      label: "Total por cobrar",
      value: (debtMinor / 100).toLocaleString("es-AR", {
        style: "currency",
        currency: "ARS",
      }),
      icon: Wallet,
      color: "var(--color-azul-487)",
      matiz: "azul",
    },
    {
      label: "Cuentas habilitadas",
      value: String(enabled),
      icon: ShieldCheck,
      color: "var(--color-verde-561)",
      matiz: "esmeralda",
    },
    {
      label: "Clientes con deuda",
      value: String(owing),
      icon: Users,
      color: "var(--color-violeta-541)",
      matiz: "violeta",
    },
  ];
  return (
    <dl
      aria-busy={pendiente}
      aria-label="Resumen de cuentas corrientes"
      className="grid h-full min-w-0 grid-cols-2 gap-2 md:grid-cols-3"
    >
      {metrics.map(({ label, value, icon: Icon, color, matiz }, index) => (
        <div
          key={label}
          data-matiz={matiz}
          className={`tarjeta-matiz relative min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm ${index === 0 ? "col-span-2 md:col-span-1" : ""}`}
          style={{ borderTopWidth: 4, borderTopColor: color }}
        >
          <span
            className="absolute right-3 top-2 hidden h-6 w-6 items-center justify-center rounded-lg bg-slate-50 sm:flex"
            style={{ color }}
          >
            <Icon size={13} aria-hidden="true" />
          </span>
          <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500 sm:pr-8">
            {label}
          </dt>
          <dd
            className="mt-0.5 break-words text-lg font-semibold tracking-tight tabular-nums sm:pr-8"
            style={{ color }}
          >
            {pendiente ? "—" : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
