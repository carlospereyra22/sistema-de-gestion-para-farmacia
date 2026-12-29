import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type ComponentType,
} from "react";
import { useRecordado } from "./lib/recordado";
import {
  Ban,
  Boxes,
  Calculator,
  Coins,
  Loader2,
  Pencil,
  Plus,
  Save,
  Store,
  Tags,
  Trash2,
  X,
  type LucideProps,
} from "lucide-react";
import { IconoLaboratorio } from "./icono-laboratorio";

import { Boton } from "./boton";
import { ConAyuda } from "./finanzas/piezas";
import { OperationConfirmDialog } from "./operation-confirm-dialog";
import { ProductFilterSelect } from "./product-filter-select";
import { SearchableSaleSelect } from "./searchable-sale-select";
import { StatusToast } from "./status-toast";
import { BuscarProducto } from "./stock-minimos-config";
import { PayableDialog, field } from "./supplier-payables/dialog";
import { getCatalogOptions, type CatalogOptions } from "./lib/api";
import { useTextosDelRubro } from "./lib/empresas";
import { aCentavos } from "./lib/finanzas";
import {
  describirTramo,
  enOrden,
  importeEscrito,
  leerRegla,
  leerTramos,
  MODOS,
  OTRO_PASO,
  pasoDe,
  PASOS,
  pesosCortos,
  redondear,
  reglaEditable,
  terminaciones,
  tramoNuevo,
  TRAMOS_MAXIMOS,
  type ReglaEditable,
  type TramoEditable,
} from "./lib/redondeo";
import {
  borrarReglaRedondeo,
  getReglasRedondeo,
  guardarReglaRedondeo,
  type AlcanceRedondeo,
  type ModoRedondeo,
  type RedondeoConPvp,
  type ReglaRedondeo,
} from "./lib/reglas-redondeo-api";

const ALCANCES: {
  alcance: AlcanceRedondeo;
  nombre: string;
  icono: ComponentType<LucideProps>;
  ayuda: string;
}[] = [
  {
    alcance: "CATEGORIAS",
    nombre: "Categorías",
    icono: Tags,
    ayuda: "Todos los productos de la categoría y de sus subcategorías.",
  },
  {
    alcance: "LABORATORIOS",
    nombre: "Laboratorios",
    icono: IconoLaboratorio,
    ayuda: "Todos los productos del laboratorio. Le gana a la categoría.",
  },
  {
    alcance: "PRODUCTOS",
    nombre: "Productos",
    icono: Boxes,
    ayuda: "Sólo los que elijas. Le gana al laboratorio y a la categoría.",
  },
  {
    alcance: "TODO",
    nombre: "Todo el catálogo",
    icono: Store,
    ayuda: "Todo lo que no tenga otra regla.",
  },
];
const CON_PVP: { value: RedondeoConPvp; label: string }[] = [
  { value: "NO", label: "No se redondean" },
  { value: "FRACCIONADOS", label: "Sólo los fraccionados (blíster, unidad)" },
  { value: "TODOS", label: "Se redondean todos" },
];

/** Los «?» de la pantalla, cada uno con su ejemplo, como en Finanzas. */
const AYUDA = {
  redondeo:
    "Acomoda el precio al vender. Por ejemplo, un producto de $ 7.560 se cobra $ 7.600 en Ventas. El precio del producto sigue siendo $ 7.560.",
  nombre: "Un nombre para reconocer la regla. Por ejemplo, «Perfumería».",
  hace: "«Redondear» acomoda el precio. «Excepción» lo deja como está. Por ejemplo, redondeás toda Perfumería menos un perfume.",
  aplica:
    "Los productos que se redondean. Si un producto tiene su propia regla, se usa esa y no la de su categoría.",
  como: "Con un solo renglón alcanza. Agregá otro si querés redondear distinto los productos baratos y los caros.",
  hasta:
    "Dejalo en blanco para redondear todos los precios. Si ponés $ 1.000, este renglón redondea sólo los productos de hasta $ 1.000.",
  paso: "Con $ 100, los precios quedan en $ 7.500, $ 7.600 o $ 7.700. Con $ 50, también pueden quedar en $ 7.550.",
  modo: "Por ejemplo, $ 7.530 de a $ 100. Al más cercano: $ 7.500. Siempre para arriba: $ 7.600. Siempre para abajo: $ 7.500.",
  terminacion:
    "En qué número termina el precio. Por ejemplo, en vez de $ 7.600 puede quedar $ 7.590 o $ 7.599.",
  prueba:
    "Escribí un precio y mirá cómo queda. Es sólo una prueba: no cambia nada.",
  pvp: "Son los que toman el precio de venta al público. Lo habitual es no redondearlos.",
  listas:
    "Prendido: redondea todas tus listas, por ejemplo también Mayorista. Apagado: sólo el Precio general.",
};

const errorDe = (causa: unknown) =>
  causa instanceof Error ? causa.message : "No se pudo completar la operación.";
const cantidad = (n: number) => n.toLocaleString("es-AR");

/** Interruptor con su texto, como los de la ficha del producto. */
function Interruptor({
  checked,
  disabled,
  onChange,
  etiqueta,
  children,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  etiqueta: string;
  children?: ReactNode;
}) {
  return (
    <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm text-slate-700 has-[:disabled]:cursor-default has-[:disabled]:opacity-60">
      <input
        type="checkbox"
        role="switch"
        aria-label={etiqueta}
        checked={checked}
        disabled={disabled}
        className="peer sr-only"
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden
        className="relative h-5 w-9 shrink-0 rounded-full bg-slate-300 transition before:absolute before:left-0.5 before:top-0.5 before:size-4 before:rounded-full before:bg-blanco before:shadow-sm before:transition-transform peer-checked:bg-marca-535 peer-checked:before:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-500 peer-focus-visible:ring-offset-2"
      />
      {children}
    </label>
  );
}

/**
 * Organización › Redondeo (SISTEMA-184): cómo se redondean los precios al
 * vender, por categoría, laboratorio, producto o en todo el catálogo.
 */
export function RedondeoConfig({
  token,
  organizationId,
  branchId,
  puedeEditar,
}: {
  token: string;
  organizationId: string;
  branchId?: string;
  puedeEditar: boolean;
}) {
  const t = useTextosDelRubro();
  const [reglas, setReglas] = useRecordado<ReglaRedondeo[]>("redondeo");
  const [error, setError] = useState("");
  const [editando, setEditando] = useState<ReglaEditable>();
  const [borrando, setBorrando] = useState<ReglaRedondeo>();
  const [cambiando, setCambiando] = useState("");
  const [aviso, setAviso] = useState<{ texto: string }>();

  const cargar = useCallback(
    (signal?: AbortSignal) =>
      getReglasRedondeo(token, organizationId, signal).then((leidas) => {
        setReglas(leidas);
        setError("");
      }),
    [token, organizationId, setReglas],
  );
  useEffect(() => {
    const control = new AbortController();
    cargar(control.signal).catch((causa: unknown) => {
      if (!control.signal.aborted) setError(errorDe(causa));
    });
    return () => control.abort();
  }, [cargar]);

  const prender = async (regla: ReglaRedondeo, activa: boolean) => {
    setCambiando(regla.id);
    setError("");
    try {
      await guardarReglaRedondeo(token, organizationId, { ...regla, activa });
      await cargar();
    } catch (causa) {
      setError(errorDe(causa));
    } finally {
      setCambiando("");
    }
  };

  return (
    <section className="@container rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <header className="flex flex-wrap items-start gap-3">
        <Coins className="size-10 shrink-0 rounded-xl bg-marca-970 p-2.5 text-marca-535" />
        <div className="min-w-0 flex-1 basis-80">
          <h2 className="font-semibold text-slate-900">
            <ConAyuda titulo="Redondeo de precios" ayuda={AYUDA.redondeo}>
              Redondeo de precios
            </ConAyuda>
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {t(
              "Se redondea sólo en Ventas: el precio del producto no cambia y, si apagás la regla, vuelve a venderse a su precio exacto. Si un producto entra en varias reglas manda la más puntual: producto, laboratorio, categoría y por último todo el catálogo.",
            )}
          </p>
        </div>
        {puedeEditar && (
          <div className="flex flex-wrap gap-2">
            <Boton
              variante="primario"
              icono={<Plus size={15} />}
              disabled={!reglas}
              onClick={() => setEditando(reglaEditable())}
            >
              Nueva regla
            </Boton>
          </div>
        )}
      </header>

      {error && (
        <p role="alert" className="mt-4 text-sm text-rose-700">
          {error}
        </p>
      )}
      {!reglas && !error && (
        <p className="aparece-si-tarda mt-5 flex items-center gap-2 text-sm text-slate-500">
          <Loader2 size={15} className="animate-spin" /> Cargando reglas…
        </p>
      )}
      {reglas?.length === 0 && (
        <div className="mt-5 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
          <p className="font-medium text-slate-700">
            Todavía no hay reglas: se vende al precio exacto.
          </p>
          <p className="mt-1">
            Por ejemplo, Perfumería de $ 100 en $ 100: $ 7.560 queda en $ 7.600.
          </p>
        </div>
      )}
      {!!reglas?.length && (
        <ul
          aria-label="Reglas de redondeo"
          className="mt-5 grid gap-3 @5xl:grid-cols-2"
        >
          {enOrden(reglas).map((regla) => {
            const alcance = ALCANCES.find((a) => a.alcance === regla.alcance)!;
            const Icono = regla.redondea ? alcance.icono : Ban;
            return (
              <li
                key={regla.id}
                className={`flex flex-wrap items-start gap-x-4 gap-y-3 rounded-xl border border-slate-200 p-4 ${regla.activa ? "" : "bg-slate-50"}`}
              >
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-lg ${regla.activa ? "bg-marca-970 text-marca-535" : "bg-slate-200/60 text-slate-500"}`}
                >
                  <Icono size={18} />
                </span>
                <div className="min-w-0 flex-1 basis-64">
                  <h3 className="font-semibold text-slate-800">
                    {regla.nombre}
                  </h3>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {t(alcance.nombre)}
                    {regla.destinos.length > 0 && (
                      <>
                        :{" "}
                        <span className="text-slate-700">
                          {regla.destinos
                            .slice(0, 4)
                            .map((d) => d.nombre)
                            .join(", ")}
                          {regla.destinos.length > 4 &&
                            ` y ${cantidad(regla.destinos.length - 4)} más`}
                        </span>
                      </>
                    )}
                  </p>
                  <ul className="mt-2 space-y-0.5 text-sm text-slate-700">
                    {regla.redondea ? (
                      regla.tramos.map((tramo, i) => (
                        <li key={i}>
                          {describirTramo(tramo, regla.tramos.length === 1)}
                        </li>
                      ))
                    ) : (
                      <li>Precio exacto, sin redondear</li>
                    )}
                  </ul>
                  {regla.redondea && (
                    <p className="mt-1.5 text-xs text-slate-500">
                      {[
                        regla.conPvp === "TODOS"
                          ? "Incluye los que tienen PVP"
                          : regla.conPvp === "FRACCIONADOS"
                            ? "Con PVP, sólo los fraccionados"
                            : "Los que tienen PVP quedan exactos",
                        ...(regla.todasLasListas
                          ? []
                          : ["Sólo el Precio general"]),
                      ].join(" · ")}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <Interruptor
                    etiqueta={`Regla ${regla.nombre} activa`}
                    checked={regla.activa}
                    disabled={!puedeEditar || cambiando !== ""}
                    onChange={(activa) => void prender(regla, activa)}
                  >
                    <span className="w-16">
                      {regla.activa ? "Activa" : "Apagada"}
                    </span>
                  </Interruptor>
                  {puedeEditar && (
                    <>
                      <button
                        type="button"
                        aria-label={`Editar ${regla.nombre}`}
                        onClick={() => setEditando(reglaEditable(regla))}
                        className="rounded-lg p-2 text-slate-500 hover:bg-marca-970 hover:text-marca-535"
                      >
                        <Pencil size={17} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Borrar ${regla.nombre}`}
                        onClick={() => setBorrando(regla)}
                        className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 size={17} />
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!puedeEditar && (
        <p className="mt-5 text-sm text-slate-500">
          Sólo las cambia quien puede cambiar precios.
        </p>
      )}

      {editando && (
        <ReglaRedondeoDialog
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          inicial={editando}
          onClose={() => setEditando(undefined)}
          onGuardada={() => {
            setEditando(undefined);
            setAviso({ texto: "Regla guardada." });
            cargar().catch((causa: unknown) => setError(errorDe(causa)));
          }}
        />
      )}
      {borrando && (
        <OperationConfirmDialog
          title="Borrar regla"
          description={`Se borra la regla «${borrando.nombre}». En Ventas esos productos vuelven a su precio exacto.`}
          onClose={() => setBorrando(undefined)}
          onConfirm={async () => {
            await borrarReglaRedondeo(token, organizationId, borrando.id);
            await cargar();
            setAviso({ texto: "Regla borrada." });
          }}
        />
      )}
      {aviso && (
        <StatusToast
          message={aviso.texto}
          onClose={() => setAviso(undefined)}
        />
      )}
    </section>
  );
}

const etiqueta = "text-sm font-medium text-slate-700";

/** Alta y edición de una regla, con un ejemplo que se calcula al momento. */
export function ReglaRedondeoDialog({
  token,
  organizationId,
  branchId,
  inicial,
  onClose,
  onGuardada,
}: {
  token: string;
  organizationId: string;
  branchId?: string;
  inicial: ReglaEditable;
  onClose: () => void;
  onGuardada: (regla: ReglaRedondeo) => void;
}) {
  const t = useTextosDelRubro();
  const [regla, setRegla] = useState(inicial);
  const [opciones, setOpciones] = useState<CatalogOptions>();
  const [prueba, setPrueba] = useState("7.560");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const enCurso = useRef(false);
  const cambiar = (cambios: Partial<ReglaEditable>) => {
    setError("");
    setRegla((actual) => ({ ...actual, ...cambios }));
  };

  useEffect(() => {
    let vigente = true;
    getCatalogOptions(token, organizationId)
      .then((leidas) => vigente && setOpciones(leidas))
      .catch((causa: unknown) => vigente && setError(errorDe(causa)));
    return () => {
      vigente = false;
    };
  }, [token, organizationId]);

  const { alcance } = regla;
  const elegidos = alcance === "TODO" ? [] : regla.destinos[alcance];
  const ponerDestinos = (destinos: typeof elegidos) =>
    alcance !== "TODO" &&
    cambiar({ destinos: { ...regla.destinos, [alcance]: destinos } });
  const sumar = (id: string, nombre: string, detalle?: string | null) => {
    if (!elegidos.some((d) => d.id === id))
      ponerDestinos([...elegidos, { id, nombre, detalle }]);
  };
  const opcionesDelAlcance = (
    alcance === "LABORATORIOS"
      ? (opciones?.laboratories ?? []).map((l) => ({
          value: l.id,
          label: l.name,
        }))
      : (opciones?.categories ?? []).map((c) => ({
          value: c.id,
          label: c.path || c.name,
        }))
  ).filter((o) => !elegidos.some((d) => d.id === o.value));

  const ponerTramo = (clave: string, cambios: Partial<TramoEditable>) =>
    cambiar({
      tramos: regla.tramos.map((x) =>
        x.clave === clave ? { ...x, ...cambios } : x,
      ),
    });
  const tramos = leerTramos(regla.tramos);
  const pruebaMinor = Number(aCentavos(prueba));

  const guardar = async () => {
    if (enCurso.current) return;
    const leida = leerRegla(regla);
    if ("problema" in leida) {
      setError(t(leida.problema));
      return;
    }
    enCurso.current = true;
    setGuardando(true);
    setError("");
    try {
      onGuardada(
        await guardarReglaRedondeo(token, organizationId, leida.regla),
      );
    } catch (causa) {
      setError(errorDe(causa));
    } finally {
      enCurso.current = false;
      setGuardando(false);
    }
  };

  return (
    <PayableDialog
      amplio
      icono={<Coins size={20} />}
      title={regla.id ? "Editar regla de redondeo" : "Nueva regla de redondeo"}
      onClose={() => {
        if (!enCurso.current) onClose();
      }}
    >
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2">
          <div className={etiqueta}>
            <p>
              <ConAyuda titulo="Nombre" ayuda={AYUDA.nombre}>
                Nombre
              </ConAyuda>
            </p>
            <input
              aria-label="Nombre"
              className={`${field} mt-1 font-normal`}
              value={regla.nombre}
              maxLength={80}
              placeholder="Ej. Perfumería"
              onChange={(e) => cambiar({ nombre: e.target.value })}
            />
          </div>
          <div className={etiqueta}>
            <p className="mb-1">
              <ConAyuda titulo="Qué hace" ayuda={AYUDA.hace}>
                Qué hace
              </ConAyuda>
            </p>
            <ProductFilterSelect
              compact
              label="Qué hace"
              icon={null}
              value={regla.redondea ? "SI" : "NO"}
              options={[
                { value: "SI", label: "Redondear el precio" },
                { value: "NO", label: "Excepción: dejar el precio exacto" },
              ]}
              onChange={(valor) => cambiar({ redondea: valor === "SI" })}
            />
          </div>
        </div>

        <div>
          <p className={etiqueta}>
            <ConAyuda titulo="Se aplica a" ayuda={AYUDA.aplica}>
              Se aplica a
            </ConAyuda>
          </p>
          <div
            role="tablist"
            aria-label="Se aplica a"
            className="mt-1.5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-slate-200/50 p-1.5"
          >
            {ALCANCES.map(({ alcance: id, nombre, icono: Icono }) => {
              const activa = alcance === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={activa}
                  onClick={() => cambiar({ alcance: id })}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 transition-colors ${activa ? "bg-white text-marca-535 shadow-sm" : "text-slate-500 hover:bg-white/60 hover:text-marca-535"}`}
                >
                  <Icono size={16} />
                  <span className={`text-sm ${activa ? "font-semibold" : ""}`}>
                    {t(nombre)}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-sm text-slate-500">
            {t(ALCANCES.find((a) => a.alcance === alcance)!.ayuda)}
          </p>
          {alcance !== "TODO" && (
            <div className="mt-3 max-w-xl">
              {alcance === "PRODUCTOS" ? (
                <BuscarProducto
                  token={token}
                  organizationId={organizationId}
                  branchId={branchId}
                  onElegir={sumar}
                />
              ) : (
                <SearchableSaleSelect
                  key={alcance}
                  compact
                  floatingOptions
                  label={t(
                    alcance === "CATEGORIAS"
                      ? "Agregar categoría"
                      : "Agregar laboratorio",
                  )}
                  placeholder={t(
                    alcance === "CATEGORIAS"
                      ? "Buscar una categoría"
                      : "Buscar un laboratorio",
                  )}
                  value=""
                  options={opcionesDelAlcance}
                  onChange={(id) => {
                    const opcion = opcionesDelAlcance.find(
                      (o) => o.value === id,
                    );
                    if (opcion) sumar(id, opcion.label);
                  }}
                />
              )}
            </div>
          )}
          {elegidos.length > 0 && (
            <ul
              aria-label="Elegidos"
              className="mt-3 flex max-h-40 flex-wrap gap-2 overflow-y-auto"
            >
              {elegidos.map((d) => (
                <li
                  key={d.id}
                  className="inline-flex max-w-full items-center gap-1 rounded-lg border border-marca-908 bg-marca-970 py-1 pl-3 pr-1 text-sm text-marca-535"
                >
                  <span className="truncate">{d.nombre}</span>
                  <button
                    type="button"
                    aria-label={`Quitar ${d.nombre}`}
                    onClick={() =>
                      ponerDestinos(elegidos.filter((x) => x.id !== d.id))
                    }
                    className="rounded-md p-1 hover:bg-white"
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {regla.redondea && (
          <>
            <div>
              <p className={etiqueta}>
                <ConAyuda titulo="Cómo se redondea" ayuda={AYUDA.como}>
                  Cómo se redondea
                </ConAyuda>
              </p>
              <ul className="mt-2 space-y-3">
                {regla.tramos.map((tramo, i) => {
                  const paso = pasoDe(tramo);
                  const varios = regla.tramos.length > 1;
                  return (
                    <li
                      key={tramo.clave}
                      className="grid items-end gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.2fr_1.3fr_auto]"
                    >
                      <Importe
                        etiqueta="Precios hasta"
                        ayuda={i === 0 ? AYUDA.hasta : undefined}
                        value={tramo.hasta}
                        placeholder={
                          i === regla.tramos.length - 1 ? "Sin tope" : "1.000"
                        }
                        onChange={(hasta) => ponerTramo(tramo.clave, { hasta })}
                      />
                      <div className="min-w-0 text-sm text-slate-600">
                        <p className="mb-1">
                          {i === 0 ? (
                            <ConAyuda
                              titulo="Redondear de a"
                              ayuda={AYUDA.paso}
                            >
                              Redondear de a
                            </ConAyuda>
                          ) : (
                            "Redondear de a"
                          )}
                        </p>
                        <ProductFilterSelect
                          compact
                          flotante
                          label="Redondear de a"
                          icon={null}
                          value={tramo.paso}
                          options={[
                            ...PASOS.map((p) => ({
                              value: String(p),
                              label: pesosCortos(p),
                            })),
                            { value: OTRO_PASO, label: "Otro importe" },
                          ]}
                          onChange={(valor) =>
                            ponerTramo(tramo.clave, {
                              paso: valor,
                              terminacion: 0,
                            })
                          }
                        />
                        {tramo.paso === OTRO_PASO && (
                          <div className="mt-2">
                            <Importe
                              etiqueta="Importe"
                              value={tramo.otroPaso}
                              placeholder="250"
                              onChange={(otroPaso) =>
                                ponerTramo(tramo.clave, {
                                  otroPaso,
                                  terminacion: 0,
                                })
                              }
                            />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 text-sm text-slate-600">
                        <p className="mb-1">
                          {i === 0 ? (
                            <ConAyuda titulo="Hacia" ayuda={AYUDA.modo}>
                              Hacia
                            </ConAyuda>
                          ) : (
                            "Hacia"
                          )}
                        </p>
                        <ProductFilterSelect
                          compact
                          flotante
                          label="Hacia"
                          icon={null}
                          value={tramo.modo}
                          options={MODOS}
                          onChange={(modo) =>
                            ponerTramo(tramo.clave, {
                              modo: modo as ModoRedondeo,
                            })
                          }
                        />
                      </div>
                      <div className="min-w-0 text-sm text-slate-600">
                        <p className="mb-1">
                          {i === 0 ? (
                            <ConAyuda
                              titulo="Terminación"
                              ayuda={AYUDA.terminacion}
                            >
                              Terminación
                            </ConAyuda>
                          ) : (
                            "Terminación"
                          )}
                        </p>
                        <ProductFilterSelect
                          compact
                          flotante
                          label="Terminación"
                          icon={null}
                          disabled={paso === null}
                          value={String(tramo.terminacion)}
                          options={terminaciones(
                            paso ?? 10000,
                            tramo.terminacion,
                          )}
                          onChange={(valor) =>
                            ponerTramo(tramo.clave, {
                              terminacion: Number(valor),
                            })
                          }
                        />
                      </div>
                      {varios && (
                        <button
                          type="button"
                          aria-label={`Quitar tramo ${i + 1}`}
                          onClick={() =>
                            cambiar({
                              tramos: regla.tramos.filter((x) => x !== tramo),
                            })
                          }
                          className="grid h-10 w-10 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 size={17} />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {regla.tramos.length < TRAMOS_MAXIMOS && (
                  <Boton
                    icono={<Plus size={15} />}
                    onClick={() =>
                      cambiar({ tramos: [...regla.tramos, tramoNuevo()] })
                    }
                  >
                    Otro redondeo para precios más altos
                  </Boton>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-marca-970 px-4 py-3">
              <span className="inline-flex items-center gap-2 text-sm font-medium text-marca-535">
                <Calculator size={17} />{" "}
                <ConAyuda titulo="Probá con un precio" ayuda={AYUDA.prueba}>
                  Probá con un precio
                </ConAyuda>
              </span>
              <div className="w-40">
                <Importe
                  etiqueta="Precio de prueba"
                  oculta
                  value={prueba}
                  placeholder="7.560"
                  onChange={setPrueba}
                />
              </div>
              <p
                aria-live="polite"
                className="text-sm text-slate-700 tabular-nums"
              >
                {"problema" in tramos ? (
                  tramos.problema
                ) : pruebaMinor ? (
                  <>
                    queda en{" "}
                    <strong className="text-lg font-semibold text-marca-535">
                      {pesosCortos(redondear(pruebaMinor, tramos.tramos))}
                    </strong>
                  </>
                ) : (
                  "Escribí un precio."
                )}
              </p>
            </div>

            <div className="grid items-start gap-x-6 gap-y-4 md:grid-cols-2">
              <div className={etiqueta}>
                <p className="mb-1">
                  <ConAyuda
                    titulo={t("Medicamentos con PVP")}
                    ayuda={AYUDA.pvp}
                  >
                    {t("Medicamentos con PVP")}
                  </ConAyuda>
                </p>
                <ProductFilterSelect
                  compact
                  flotante
                  label={t("Medicamentos con PVP")}
                  icon={null}
                  value={regla.conPvp}
                  options={CON_PVP}
                  onChange={(valor) =>
                    cambiar({ conPvp: valor as RedondeoConPvp })
                  }
                />
              </div>
              <div className="flex flex-col items-start gap-3 md:pt-7">
                <ConAyuda titulo="Listas de precios" ayuda={AYUDA.listas}>
                  <Interruptor
                    etiqueta="En todas las listas de precios"
                    checked={regla.todasLasListas}
                    onChange={(todasLasListas) => cambiar({ todasLasListas })}
                  >
                    {regla.todasLasListas
                      ? "En todas las listas de precios"
                      : "Sólo en el Precio general"}
                  </Interruptor>
                </ConAyuda>
              </div>
            </div>
          </>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-5 text-sm text-rose-700">
          {error}
        </p>
      )}
      <footer className="mt-6 flex flex-wrap justify-end gap-2">
        <Boton
          icono={<X size={15} />}
          tecla="Esc"
          disabled={guardando}
          onClick={onClose}
        >
          Cancelar
        </Boton>
        <Boton
          variante="primario"
          icono={
            guardando ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Save size={15} />
            )
          }
          disabled={guardando}
          onClick={() => void guardar()}
        >
          Guardar regla
        </Boton>
      </footer>
    </PayableDialog>
  );
}

function Importe({
  etiqueta: texto,
  ayuda,
  oculta = false,
  value,
  placeholder,
  onChange,
}: {
  etiqueta: string;
  ayuda?: string;
  /** La etiqueta ya está escrita al lado: sólo para el lector de pantalla. */
  oculta?: boolean;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  // El «?» va fuera del label: adentro, tocar la etiqueta abriría la ayuda.
  const rotulo = <label htmlFor={id}>{texto}</label>;
  return (
    <div className="min-w-0 text-sm text-slate-600">
      <div className={oculta ? "sr-only" : "mb-1"}>
        {ayuda ? (
          <ConAyuda titulo={texto} ayuda={ayuda}>
            {rotulo}
          </ConAyuda>
        ) : (
          rotulo
        )}
      </div>
      <span className="money-input-field grid h-10 grid-cols-[36px_minmax(0,1fr)] overflow-hidden rounded-lg border bg-white">
        <span
          aria-hidden
          className="grid place-items-center border-r border-slate-200 bg-slate-50 font-semibold text-slate-500"
        >
          $
        </span>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(importeEscrito(e.target.value))}
          className="min-w-0 bg-transparent px-3 text-sm tabular-nums outline-none"
        />
      </span>
    </div>
  );
}
