import { useRef, useState } from "react";
import type { PlazoDeProveedor } from "@gestion/contracts";
import { CalendarClock, Check, Minus, Pencil } from "lucide-react";

import { Boton } from "./boton";
import { CompraMinimaCampos } from "./compra-minima";
import {
  createParty,
  getParties,
  guardarPlazosDeProveedor,
  updateSupplierTerms,
  type DondeQuedo,
  type Party,
  type SupplierProfileInput,
} from "./lib/api";
import { useConectividad } from "./lib/conectividad";
import { compraMinimaTexto } from "./lib/ficha-proveedor";
import { aCentavos, aTextoDeImporte } from "./lib/finanzas";
import { normalizePhone } from "./lib/phone-number";
import { PhoneInput } from "./phone-input";
import { PlazosDeProveedor } from "./plazos-de-proveedor";
import {
  PayableDialog,
  field,
  primary,
  secondary,
} from "./supplier-payables/dialog";
import { SupplierTermsFields } from "./supplier-terms";

export function AccountBadge({ enabled }: { enabled?: boolean }) {
  const Icon = enabled ? Check : Minus;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-sm font-medium ${enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
    >
      <Icon size={15} />
      {enabled ? "Con cuenta corriente" : "Sin cuenta corriente"}
    </span>
  );
}

/**
 * Alta y edición de un proveedor. La usan Proveedores y «Crear proveedor» en un
 * producto nuevo (SISTEMA-211).
 */
export function SupplierEditor({
  supplier,
  inicial,
  readOnly,
  token,
  organizationId,
  branchId,
  onClose,
  onSaved,
}: {
  supplier?: Party;
  /** Datos que dio en el asistente (DRO-46): el alta abre con ellos. */
  inicial?: { perfil: Partial<SupplierProfileInput>; documento?: string };
  readOnly: boolean;
  token: string;
  organizationId: string;
  branchId?: string;
  onClose: () => void;
  /** `aviso`: lo que no se pudo guardar, si pasó. */
  onSaved: (
    donde: DondeQuedo,
    aviso: string | undefined,
    guardado: { id: string; name: string },
  ) => void;
}) {
  const [viewing, setViewing] = useState(readOnly),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const gate = useRef(false);
  const [value, setValue] = useState<SupplierProfileInput>({
    // Lo que trae el asistente (DRO-46) pisa lo actual: alta o cambio.
    name: inicial?.perfil.name ?? supplier?.name ?? "",
    phone: inicial?.perfil.phone ?? supplier?.phone ?? "",
    email: inicial?.perfil.email ?? supplier?.email ?? "",
    contactName: inicial?.perfil.contactName ?? supplier?.contactName ?? "",
    address: inicial?.perfil.address ?? supplier?.address ?? "",
    notes: supplier?.notes ?? "",
    accountEnabled: supplier?.accountEnabled ?? false,
    accountTermDays: supplier?.accountTermDays ?? null,
  });
  // Lo escrito en el campo; null si no tiene compra mínima (SISTEMA-164).
  const [minimo, setMinimo] = useState<string | null>(
    supplier?.minimumPurchaseMinor
      ? aTextoDeImporte(supplier.minimumPurchaseMinor)
      : null,
  );
  // Plazos por producto (SISTEMA-211): se eligen acá y se guardan con la ficha.
  const [plazos, setPlazos] = useState<PlazoDeProveedor[]>();
  const [plazosAbiertos, setPlazosAbiertos] = useState(false);
  const { enLinea } = useConectividad();
  const conPlazo = value.accountEnabled && value.accountTermDays != null;
  const cuantosPlazos = (plazos ?? supplier?.plazos)?.length ?? 0;
  const guardarPlazos = async (id: string) => {
    // Con la versión que quedó recién guardada, no la que se abrió.
    const guardado = (
      await getParties(token, organizationId, "suppliers")
    ).find((p) => p.id === id);
    if (!guardado) throw new Error("No se encontró el proveedor.");
    await guardarPlazosDeProveedor(token, organizationId, guardado, plazos!);
  };
  const save = async () => {
    if (gate.current) return;
    const minimumPurchaseMinor = minimo === null ? null : aCentavos(minimo);
    if (minimumPurchaseMinor !== null && !Number(minimumPurchaseMinor)) {
      setError("Ingresá el importe de la compra mínima, mayor a cero.");
      return;
    }
    gate.current = true;
    setBusy(true);
    setError("");
    const profile = {
      ...value,
      phone: normalizePhone(value.phone),
      minimumPurchaseMinor,
    };
    try {
      let donde: DondeQuedo = "SERVIDOR";
      let id = supplier?.id ?? "";
      if (supplier)
        donde = await updateSupplierTerms(
          token,
          organizationId,
          supplier,
          profile,
          branchId,
        );
      else {
        const alta = await createParty(
          token,
          organizationId,
          "suppliers",
          value.name!,
          // El CUIT que dio en el asistente (este formulario no lo pide).
          inicial?.documento ?? "",
          undefined,
          undefined,
          profile,
          branchId,
        );
        donde = alta.donde ?? "SERVIDOR";
        id = alta.id;
      }
      let aviso: string | undefined;
      if (plazos && conPlazo && id)
        try {
          if (donde === "PC") throw new Error("Hace falta conexión.");
          await guardarPlazos(id);
        } catch (causa) {
          // El proveedor ya quedó: no se vuelve a guardar por esto.
          aviso = `Proveedor guardado, pero no los plazos por producto. ${causa instanceof Error ? causa.message : ""} Cargalos desde la ficha.`;
        }
      onSaved(donde, aviso, { id, name: value.name ?? "" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      gate.current = false;
      setBusy(false);
    }
  };
  const fields = [
    ["name", "Nombre / razón social", 160],
    ["contactName", "Persona de contacto", 160],
    ["phone", "Teléfono", 60],
    ["email", "Correo electrónico", 160],
    ["address", "Dirección", 250],
  ] as const;
  return (
    <PayableDialog
      title={
        viewing
          ? "Ficha del proveedor"
          : supplier
            ? "Editar proveedor"
            : "Nuevo proveedor"
      }
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      {viewing ? (
        <>
          <h3 className="mb-4 text-xl font-semibold text-slate-800">
            {supplier?.name}
          </h3>
          <dl className="grid gap-4 sm:grid-cols-2">
            {fields
              .filter(([key]) => key !== "name")
              .map(([key, label]) => (
                <div key={key}>
                  <dt className="text-sm text-slate-400">{label}</dt>
                  <dd className="mt-0.5 break-words text-base">
                    {value[key] || "Sin informar"}
                  </dd>
                </div>
              ))}
            <div>
              <dt className="text-sm text-slate-400">Compra mínima</dt>
              <dd className="mt-0.5 text-base">
                {compraMinimaTexto(supplier ?? {})}
              </dd>
            </div>
          </dl>
          <div className="my-5 flex items-center gap-3">
            <AccountBadge enabled={value.accountEnabled} />
            <span className="text-sm text-slate-500">
              {value.accountEnabled &&
                (value.accountTermDays == null
                  ? "Sin plazo definido"
                  : `${value.accountTermDays} días`)}
            </span>
          </div>
          <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
            {value.notes || "Sin observaciones"}
          </p>
          <footer className="mt-5 flex justify-end gap-2">
            <button className={secondary} onClick={onClose}>
              Cerrar
            </button>
            <button className={primary} onClick={() => setViewing(false)}>
              <Pencil size={16} />
              Editar proveedor
            </button>
          </footer>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            // Abierta desde otro formulario (un producto), no guarda el otro.
            e.stopPropagation();
            void save();
          }}
        >
          <fieldset disabled={busy}>
            {!supplier && inicial?.documento ? (
              <p className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
                CUIT: <strong>{inicial.documento}</strong> (lo diste en el
                asistente; se guarda con el proveedor).
              </p>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map(([key, label, max]) =>
                key === "phone" ? (
                  <PhoneInput
                    key={key}
                    label={label}
                    maxLength={max}
                    value={value.phone}
                    onChange={(phone) => setValue({ ...value, phone })}
                  />
                ) : (
                  <label
                    key={key}
                    className={`text-sm text-slate-500 ${key === "address" ? "sm:col-span-2" : ""}`}
                  >
                    {label}
                    <input
                      className={`${field} mt-1`}
                      type={key === "email" ? "email" : "text"}
                      required={key === "name"}
                      minLength={key === "name" ? 2 : undefined}
                      maxLength={max}
                      placeholder={
                        key === "email" ? "nombre@ejemplo.com" : undefined
                      }
                      value={value[key] ?? ""}
                      onChange={(e) =>
                        setValue({ ...value, [key]: e.target.value })
                      }
                    />
                  </label>
                ),
              )}
            </div>
            <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <SupplierTermsFields
                enColumna
                value={value}
                onChange={(terms) => setValue({ ...value, ...terms })}
                alLadoDelPlazo={
                  enLinea && !supplier?.porEnviar ? (
                    <Boton
                      type="button"
                      icono={<CalendarClock size={15} />}
                      disabled={!conPlazo}
                      ayuda={
                        conPlazo
                          ? undefined
                          : "Primero escribí los días del plazo general."
                      }
                      onClick={() => setPlazosAbiertos(true)}
                    >
                      {cuantosPlazos
                        ? `Por producto (${cuantosPlazos})`
                        : "Plazos por producto"}
                    </Boton>
                  ) : null
                }
              />
              <CompraMinimaCampos importe={minimo} onChange={setMinimo} />
            </div>
            <label className="mt-4 block text-sm text-slate-500">
              Observaciones
              <textarea
                className="mt-1 min-h-20 w-full resize-y rounded-lg border border-slate-200 p-3 text-sm outline-none focus:border-teal-500"
                maxLength={1000}
                placeholder="Días de entrega, condiciones o indicaciones…"
                value={value.notes}
                onChange={(e) => setValue({ ...value, notes: e.target.value })}
              />
            </label>
          </fieldset>
          {error && (
            <p role="alert" className="mt-3 text-sm text-rose-700">
              {error}
            </p>
          )}
          <footer className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={busy}
              className={secondary}
              onClick={onClose}
            >
              Cancelar
            </button>
            <button disabled={busy} className={primary}>
              {busy ? "Guardando…" : "Guardar proveedor"}
            </button>
          </footer>
        </form>
      )}
      {plazosAbiertos ? (
        <PlazosDeProveedor
          token={token}
          organizationId={organizationId}
          proveedor={{
            name: value.name ?? "",
            accountTermDays: value.accountTermDays,
            plazos: plazos ?? supplier?.plazos ?? [],
          }}
          onCerrar={() => setPlazosAbiertos(false)}
          onListo={(elegidos) => {
            setPlazos(elegidos);
            setPlazosAbiertos(false);
          }}
        />
      ) : null}
    </PayableDialog>
  );
}
