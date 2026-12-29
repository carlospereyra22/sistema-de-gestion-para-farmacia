import { useEffect, useId, useRef, useState } from "react";
import { Building2, Upload, Eye, Save, MapPin, BadgeCheck } from "lucide-react";
import {
  logoPreview,
  prepararLogoImagen,
  prepareTicketLogo,
} from "./lib/ticket-logo";
import {
  getTicketHeader,
  saveTicketHeader,
  type TicketHeaderSettings,
} from "./lib/api";
import {
  comercioDelEncabezado,
  comprobanteDeEjemplo,
} from "./lib/comprobante-de-ejemplo";
import { thermalTicketHtml } from "./lib/thermal-ticket";
import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { ProductFilterSelect } from "./product-filter-select";
import { StatusToast } from "./status-toast";
import { TicketDeMuestra } from "./vista-previa-comprobante";
import { SinRespuesta } from "./sin-respuesta";
import { useEnPantalla, useMarcaEnPantalla } from "./lib/en-pantalla";

// Lo que acepta la Xprinter XP-80; 4 es la de fábrica.
const DENSIDADES = [1, 2, 3, 4, 5, 6, 7, 8].map((nivel) => ({
  value: String(nivel),
  label:
    nivel === 1
      ? "1 · Menor intensidad"
      : nivel === 4
        ? "4 · Predeterminada"
        : nivel === 8
          ? "8 · Mayor intensidad"
          : String(nivel),
}));

const fields: {
  key: Exclude<
    keyof TicketHeaderSettings,
    "logoRaster" | "logoImage" | "printDensity"
  >;
  label: string;
  max: number;
}[] = [
  {
    key: "name",
    label: "Nombre del comercio",
    max: 120,
  },
  {
    key: "address",
    label: "Dirección",
    max: 160,
  },
  { key: "city", label: "Ciudad", max: 100 },
  { key: "province", label: "Provincia", max: 100 },
  { key: "taxId", label: "CUIT", max: 32 },
  { key: "phone", label: "Teléfono", max: 40 },
];

export function OrganizationTicketSettings({
  token,
  organizationId,
  variant = "tickets",
  onSaved,
}: {
  token: string;
  organizationId: string;
  variant?: "general" | "tickets";
  onSaved?: (data: TicketHeaderSettings) => void;
}) {
  const memoria = useMemoriaDePantallas();
  // Lo escrito sin guardar sigue al ir a otra pantalla y volver (SISTEMA-194).
  const dirty = useMarcaEnPantalla("organizacion.encabezado-tocado");
  const [data, setData] = useEnPantalla<TicketHeaderSettings | undefined>(
    "organizacion.encabezado",
    memoria?.encabezado,
  );
  // Al volver ya se puede escribir: lo que llega después no pisa lo tocado, y
  // los campos apagados un instante titilaban.
  const [confirmado, setConfirmado] = useState(Boolean(memoria?.encabezado));
  const formId = useId();
  const [message, setMessage] = useState("");
  const [intento, setIntento] = useState(0);
  const [guardado, setGuardado] = useState("");
  const [busy, setBusy] = useState(false);
  const [fecha] = useState(() => new Date().toISOString());
  const pending = useRef(false);
  useEffect(() => {
    let active = true;
    void getTicketHeader(token, organizationId)
      .then((value) => {
        if (!active) return;
        if (memoria) memoria.encabezado = value;
        if (!dirty.current) setData(value);
        setConfirmado(true);
      })
      .catch((cause) => {
        if (active)
          setMessage(
            cause instanceof Error ? cause.message : "No se pudo cargar.",
          );
      });
    return () => {
      active = false;
    };
  }, [token, organizationId, memoria, intento, dirty, setData]);
  const save = async () => {
    if (!data || !confirmado || pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const saved = await saveTicketHeader(token, organizationId, data);
      if (memoria) memoria.encabezado = saved;
      setData(saved);
      onSaved?.(saved);
      dirty.current = false;
      setGuardado(
        "Datos guardados. El logo se actualizó en la cabecera y la pestaña; también se usará en los próximos tickets.",
      );
    } catch (cause) {
      setMessage(
        cause instanceof Error ? cause.message : "No se pudo guardar.",
      );
    } finally {
      setBusy(false);
      pending.current = false;
    }
  };
  const comercio = data && comercioDelEncabezado(data);
  return (
    // Mientras llega se guarda su lugar: lo de abajo no baja de golpe (SISTEMA-194).
    <section
      className={`rounded-xl border border-slate-200 bg-white p-5 sm:p-6 xl:col-span-2 ${
        data || message
          ? ""
          : variant === "general"
            ? "min-h-[84rem] sm:min-h-[62rem] lg:min-h-[37rem]"
            : "min-h-[127rem] sm:min-h-[107rem] lg:min-h-[67.5rem]"
      }`}
    >
      <header className="flex items-start gap-3 border-b border-slate-100 pb-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700">
          <Building2 size={21} />
        </span>
        <div>
          <h2 className="font-semibold text-slate-800">
            {variant === "general"
              ? "Datos de la organización"
              : "Encabezado de los tickets"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {variant === "general"
              ? "Identidad y datos de contacto. También se utilizan en los tickets de todas las sucursales."
              : "Logo y datos del encabezado de ventas y cobros. El formato de impresión se conserva."}
          </p>
        </div>
      </header>
      {data && comercio ? (
        <div
          className={`mt-5 grid items-start gap-6 ${variant === "tickets" ? "lg:grid-cols-[minmax(0,1fr)_380px]" : "lg:grid-cols-[minmax(0,1fr)_290px] 2xl:grid-cols-[minmax(0,1fr)_340px]"}`}
        >
          <form
            id={formId}
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <label className="group relative mb-6 flex cursor-pointer flex-wrap items-center gap-4 rounded-xl border border-dashed border-teal-200 bg-teal-50/30 p-4 text-sm transition-colors hover:bg-teal-50 focus-within:ring-2 focus-within:ring-teal-600">
              <span className="grid size-16 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white p-2">
                {/* El logo con sus colores; el del ticket se ve en la
                    vista previa de al lado. */}
                <img
                  src={data.logoImage ?? logoPreview(data.logoRaster)}
                  alt="Logo actual"
                  className="size-full object-contain"
                />
              </span>
              {/* Con ancho propio: en el celular el botón baja en vez de
                  aplastar el texto. */}
              <span className="min-w-0 flex-1 basis-36">
                <span className="font-semibold text-slate-700">
                  {variant === "general"
                    ? "Logo de la organización"
                    : "Logo del ticket"}
                </span>
                <span className="mt-1 block text-xs leading-5 text-slate-500">
                  PNG, JPG o WebP · Hasta 5 MB.
                  <br />
                  En la cabecera se ve con sus colores; en el ticket, en blanco
                  y negro.
                  <br />
                  Al guardar, también aparece en la cabecera y la pestaña.
                </span>
              </span>
              <span className="inline-flex items-center gap-2 rounded-lg border border-teal-200 bg-white px-3 py-2 text-sm font-medium text-teal-700">
                <Upload size={15} />
                Cambiar logo
              </span>
              <input
                aria-label={
                  variant === "general"
                    ? "Logo de la organización"
                    : "Logo del ticket"
                }
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={busy || !confirmado}
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file || pending.current) return;
                  pending.current = true;
                  setBusy(true);
                  setMessage("");
                  // Dos versiones: la original para la cabecera y la de
                  // blanco y negro para la impresora.
                  void Promise.all([
                    prepareTicketLogo(file),
                    prepararLogoImagen(file),
                  ])
                    .then(([logoRaster, logoImage]) => {
                      dirty.current = true;
                      setData((current) =>
                        current
                          ? { ...current, logoRaster, logoImage }
                          : current,
                      );
                    })
                    .catch((cause: unknown) =>
                      setMessage(
                        cause instanceof Error
                          ? cause.message
                          : "No se pudo leer la imagen.",
                      ),
                    )
                    .finally(() => {
                      pending.current = false;
                      setBusy(false);
                    });
                }}
              />
            </label>
            {[
              {
                title: "Identidad del comercio",
                keys: ["name", "taxId"],
                icon: BadgeCheck,
              },
              {
                title: "Ubicación y contacto",
                keys: ["address", "city", "province", "phone"],
                icon: MapPin,
              },
            ].map((group) => (
              <fieldset key={group.title} className="mb-5 min-w-0">
                <legend className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide text-teal-800">
                  <group.icon size={15} />
                  {group.title}
                </legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  {fields
                    .filter((field) => group.keys.includes(field.key))
                    .map((field) => (
                      <label
                        key={field.key}
                        className="text-xs font-medium text-slate-600"
                      >
                        {field.label}
                        <input
                          required={field.key === "name"}
                          minLength={field.key === "name" ? 2 : undefined}
                          maxLength={field.max}
                          disabled={busy || !confirmado}
                          value={data[field.key]}
                          onChange={(event) => {
                            dirty.current = true;
                            setData({
                              ...data,
                              [field.key]: event.target.value,
                            });
                            setMessage("");
                          }}
                          className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                        />
                      </label>
                    ))}
                </div>
              </fieldset>
            ))}
            <p className="mt-3 text-xs text-slate-500">
              Dirección, ciudad, provincia, CUIT y teléfono son opcionales. Los
              campos vacíos no se imprimen.
            </p>
            {variant === "tickets" && (
              <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                <p className="mb-1.5 font-medium text-slate-700">
                  Densidad de impresión
                </p>
                <div className="sm:max-w-xs">
                  <ProductFilterSelect
                    compact
                    icon={null}
                    label="Densidad de impresión"
                    value={String(data.printDensity ?? 4)}
                    disabled={busy || !confirmado}
                    onChange={(value) => {
                      dirty.current = true;
                      setData({ ...data, printDensity: Number(value) });
                      setMessage("");
                    }}
                    options={DENSIDADES}
                  />
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Perfil Xprinter XP-80. Se aplica a los tickets de esta
                  organización; no cambia la vista previa. Otros modelos
                  requieren verificar compatibilidad.
                </p>
              </div>
            )}
          </form>
          <div className="space-y-4">
            <aside className="rounded-xl border border-slate-200 bg-slate-50 p-5">
              <p className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-700">
                <Eye size={17} className="text-teal-700" />
                {variant === "general"
                  ? "Vista previa"
                  : "Vista previa del ticket"}
              </p>
              <p className="mb-5 text-xs leading-5 text-slate-500">
                {variant === "general"
                  ? "Así se verán los datos de tu comercio en el encabezado."
                  : "Una venta de ejemplo con tus datos. Los cambios se ven antes de guardar."}
              </p>
              {variant === "general" ? (
                <div className="tema-claro rounded-lg border border-slate-200 bg-white px-5 py-7 text-center text-black shadow-sm">
                  <img
                    src={logoPreview(data.logoRaster)}
                    alt="Logo"
                    className="mx-auto mb-3 size-12 object-contain"
                  />
                  <h3 className="break-words text-xl font-extrabold uppercase">
                    {comercio.name}
                  </h3>
                  <p className="mt-1 break-words text-sm">{comercio.address}</p>
                  <p className="break-words text-sm">{comercio.contact}</p>
                </div>
              ) : (
                // Papel: blanco también en modo oscuro.
                <div
                  style={{ backgroundColor: "white" }}
                  className="overflow-hidden rounded-lg border border-slate-200 py-3 shadow-sm"
                >
                  <TicketDeMuestra
                    titulo="Vista previa del ticket de 80 mm"
                    html={thermalTicketHtml(
                      comprobanteDeEjemplo(comercio, fecha),
                      "",
                    )}
                  />
                </div>
              )}
              <p className="mt-4 text-center text-xs leading-5 text-slate-400">
                Vista orientativa · Los campos vacíos no se imprimen.
              </p>
            </aside>
            <button
              type="submit"
              form={formId}
              disabled={busy || !confirmado}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Save size={16} />
              {busy
                ? "Guardando…"
                : variant === "general"
                  ? "Guardar cambios"
                  : "Guardar configuración"}
            </button>
          </div>
        </div>
      ) : message ? (
        <p className="mt-6 text-center">
          <SinRespuesta
            onReintentar={() => {
              setMessage("");
              setIntento((n) => n + 1);
            }}
          />
        </p>
      ) : (
        <p className="aparece-si-tarda mt-4 text-sm">Cargando configuración…</p>
      )}
      {message && (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {message}
        </p>
      )}
      {/* Lo guardado se avisa como en el resto del sistema (SISTEMA-125). */}
      {guardado && (
        <StatusToast
          key={guardado}
          message={guardado}
          onClose={() => setGuardado("")}
        />
      )}
    </section>
  );
}
