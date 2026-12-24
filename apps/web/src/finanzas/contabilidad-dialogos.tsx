import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  CalendarCheck,
  CalendarDays,
  FilePlus2,
  Lock,
  LockOpen,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { Boton } from "../boton";
import {
  DataTable,
  DataTableCell,
  DataTableEmpty,
  DataTableEsperando,
  DataTableRow,
  StatusLabel,
} from "../data-table";
import { MoneyInput } from "../money-input";
import { ProductFilterSelect } from "../product-filter-select";
import { SearchableSaleSelect } from "../searchable-sale-select";
import { SelectorFecha } from "../selector-fecha";
import {
  aCentavos,
  codigoPadre,
  fechaCorta,
  fechaYHora,
  hoyArgentina,
  mesDe,
  NOMBRE_TIPO_CONTABLE,
  periodoLargo,
  pesos,
  siguienteCodigo,
  totalesDeLineas,
  ultimosPeriodos,
} from "../lib/finanzas";
import {
  anularAsiento,
  cerrarEjercicio,
  cerrarPeriodo,
  configurarContabilidad,
  crearAsiento,
  crearCuentaContable,
  editarCuentaContable,
  FinanzasError,
  generarAsientos,
  obtenerEjercicios,
  obtenerMayor,
  obtenerPendientes,
  obtenerPeriodos,
  reabrirEjercicio,
  reabrirPeriodo,
  type AlcanceFinanzas,
  type Ejercicio,
  type Asiento,
  type CuentaContable,
  type Mayor,
  type PeriodoCerrado,
  type PeriodoPendiente,
  type TipoCuentaContable,
} from "./api";
import { Ayuda } from "../ayuda";
import { Aviso, campo, ConAyuda, Dialogo } from "./piezas";

/** Diálogos de Contabilidad (SISTEMA-151). */

const mensaje = (error: unknown) =>
  error instanceof Error ? error.message : "No se pudo completar la operación.";

function Pie({
  ocupado,
  texto,
  textoOcupado,
  icono = <Save size={15} />,
  peligro = false,
  onClose,
  onConfirmar,
}: {
  ocupado: boolean;
  texto: string;
  textoOcupado: string;
  icono?: React.ReactNode;
  peligro?: boolean;
  onClose: () => void;
  onConfirmar: () => void;
}) {
  return (
    <>
      <Boton
        icono={<X size={15} />}
        tecla="Esc"
        disabled={ocupado}
        onClick={onClose}
      >
        Cancelar
      </Boton>
      <Boton
        variante={peligro ? "peligro" : "primario"}
        icono={icono}
        disabled={ocupado}
        onClick={onConfirmar}
      >
        {ocupado ? textoOcupado : texto}
      </Boton>
    </>
  );
}

// --- Asiento manual ---

type LineaEnCarga = {
  clave: number;
  cuentaId: string;
  debe: string;
  haber: string;
  detalle: string;
};

const lineaVacia = (clave: number): LineaEnCarga => ({
  clave,
  cuentaId: "",
  debe: "",
  haber: "",
  detalle: "",
});

export function DialogoAsiento({
  alcance,
  plan,
  onClose,
  onListo,
}: {
  alcance: AlcanceFinanzas;
  plan: CuentaContable[];
  onClose: () => void;
  onListo: (texto: string) => Promise<void> | void;
}) {
  const [fecha, setFecha] = useState(hoyArgentina());
  const [descripcion, setDescripcion] = useState("");
  const [lineas, setLineas] = useState<LineaEnCarga[]>([
    lineaVacia(1),
    lineaVacia(2),
  ]);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const solicitud = useRef(crypto.randomUUID());
  const proxima = useRef(3);
  const opciones = useMemo(
    () =>
      plan
        .filter((cuenta) => cuenta.imputable && cuenta.activa)
        .map((cuenta) => ({
          value: cuenta.id,
          label: `${cuenta.codigo} · ${cuenta.nombre}`,
        })),
    [plan],
  );
  const totales = totalesDeLineas(lineas);
  const cambiar = (clave: number, cambio: Partial<LineaEnCarga>) =>
    setLineas((actuales) =>
      actuales.map((linea) =>
        linea.clave === clave ? { ...linea, ...cambio } : linea,
      ),
    );

  const guardar = async () => {
    const cargadas = lineas.filter(
      (linea) =>
        linea.cuentaId || aCentavos(linea.debe) || aCentavos(linea.haber),
    );
    const problema =
      descripcion.trim().length < 3
        ? "Escribí la descripción del asiento."
        : cargadas.length < 2
          ? "Un asiento lleva al menos dos líneas."
          : cargadas.some((linea) => !linea.cuentaId)
            ? "Elegí la cuenta de cada línea."
            : cargadas.some((linea) => {
                  const debe = BigInt(aCentavos(linea.debe) || "0");
                  const haber = BigInt(aCentavos(linea.haber) || "0");
                  return debe > 0n === haber > 0n;
                })
              ? "Cada línea va al debe o al haber, no a los dos ni vacía."
              : totales.diferencia !== 0n
                ? `El asiento no balancea: la diferencia es ${pesos(totales.diferencia)}.`
                : "";
    setError(problema);
    if (problema) return;
    setOcupado(true);
    try {
      const resultado = await crearAsiento(alcance, {
        requestId: solicitud.current,
        fecha,
        descripcion: descripcion.trim(),
        lineas: cargadas.map((linea) => ({
          cuentaId: linea.cuentaId,
          debeMinor: aCentavos(linea.debe) || "0",
          haberMinor: aCentavos(linea.haber) || "0",
          ...(linea.detalle.trim() ? { detalle: linea.detalle.trim() } : {}),
        })),
      });
      await onListo(`Asiento N.º ${resultado.numero} registrado.`);
    } catch (causa) {
      if (causa instanceof FinanzasError && causa.status < 500)
        solicitud.current = crypto.randomUUID();
      setError(mensaje(causa));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Dialogo
      titulo="Nuevo asiento"
      icono={<FilePlus2 size={18} />}
      ancho="lg"
      onClose={() => !ocupado && onClose()}
      pie={
        <Pie
          ocupado={ocupado}
          texto="Registrar asiento"
          textoOcupado="Registrando…"
          onClose={onClose}
          onConfirmar={() => void guardar()}
        />
      }
    >
      <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
        <div className="text-sm text-slate-500">
          <p className="mb-1">Fecha</p>
          <SelectorFecha
            compact
            label="Fecha del asiento"
            value={fecha}
            max={hoyArgentina()}
            permitirVacio={false}
            onChange={setFecha}
          />
        </div>
        <label className="text-sm text-slate-500">
          Descripción
          <input
            className={`${campo} mt-1`}
            maxLength={300}
            value={descripcion}
            placeholder="Ej. Pago de sueldos de noviembre"
            onChange={(evento) => setDescripcion(evento.target.value)}
          />
        </label>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table
          className="w-full min-w-[720px] text-sm"
          aria-label="Líneas del asiento"
        >
          <thead className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-1 pb-2 text-left">
                <ConAyuda
                  titulo="Cuenta"
                  ayuda="La cuenta del plan que se mueve: por ejemplo Caja, Sueldos o Proveedores."
                >
                  Cuenta
                </ConAyuda>
              </th>
              <th className="w-36 px-1 pb-2 text-right">
                <ConAyuda
                  titulo="Debe"
                  ayuda="Lo que entra o aumenta en cuentas de lo que tenés y en gastos. El total del debe tiene que ser igual al del haber."
                >
                  Debe
                </ConAyuda>
              </th>
              <th className="w-36 px-1 pb-2 text-right">
                <ConAyuda
                  titulo="Haber"
                  ayuda="Lo que sale o aumenta en deudas, capital e ingresos. El total del haber tiene que ser igual al del debe."
                >
                  Haber
                </ConAyuda>
              </th>
              <th className="w-44 px-1 pb-2 text-left">
                <ConAyuda
                  titulo="Detalle"
                  ayuda="Una aclaración de esa línea, opcional."
                >
                  Detalle
                </ConAyuda>
              </th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {lineas.map((linea, indice) => (
              <tr key={linea.clave} className="align-top">
                <td className="px-1 py-1">
                  <SearchableSaleSelect
                    compact
                    floatingOptions
                    label={`Cuenta de la línea ${indice + 1}`}
                    placeholder="Buscá por código o nombre"
                    value={linea.cuentaId}
                    options={opciones}
                    onChange={(cuentaId) => cambiar(linea.clave, { cuentaId })}
                  />
                </td>
                <td className="px-1 py-1">
                  <MoneyInput
                    label=""
                    labelClassName="block [&>span]:mt-0"
                    ariaLabel={`Debe de la línea ${indice + 1}`}
                    required={false}
                    value={linea.debe}
                    onChange={(debe) =>
                      cambiar(linea.clave, {
                        debe,
                        ...(debe ? { haber: "" } : {}),
                      })
                    }
                  />
                </td>
                <td className="px-1 py-1">
                  <MoneyInput
                    label=""
                    labelClassName="block [&>span]:mt-0"
                    ariaLabel={`Haber de la línea ${indice + 1}`}
                    required={false}
                    value={linea.haber}
                    onChange={(haber) =>
                      cambiar(linea.clave, {
                        haber,
                        ...(haber ? { debe: "" } : {}),
                      })
                    }
                  />
                </td>
                <td className="px-1 py-1">
                  <input
                    aria-label={`Detalle de la línea ${indice + 1}`}
                    className={campo}
                    maxLength={160}
                    value={linea.detalle}
                    onChange={(evento) =>
                      cambiar(linea.clave, { detalle: evento.target.value })
                    }
                  />
                </td>
                <td className="px-1 py-1">
                  <button
                    type="button"
                    aria-label={`Quitar la línea ${indice + 1}`}
                    disabled={lineas.length <= 2}
                    onClick={() =>
                      setLineas((actuales) =>
                        actuales.filter((item) => item.clave !== linea.clave),
                      )
                    }
                    className="grid size-10 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                  >
                    <Trash2 size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-200 font-semibold tabular-nums">
              <td className="px-1 pt-2">
                <Boton
                  icono={<Plus size={14} />}
                  disabled={lineas.length >= 60}
                  onClick={() =>
                    setLineas((actuales) => [
                      ...actuales,
                      lineaVacia(proxima.current++),
                    ])
                  }
                >
                  Agregar línea
                </Boton>
              </td>
              <td className="px-3 pt-2 text-right">{pesos(totales.debe)}</td>
              <td className="px-3 pt-2 text-right">{pesos(totales.haber)}</td>
              <td colSpan={2} className="px-1 pt-2">
                {totales.diferencia === 0n ? (
                  totales.debe > 0n && (
                    <StatusLabel tone="ok">Balancea</StatusLabel>
                  )
                ) : (
                  <span className="text-rose-700">
                    Diferencia {pesos(totales.diferencia)}
                  </span>
                )}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {error && (
        <div className="mt-3">
          <Aviso>{error}</Aviso>
        </div>
      )}
    </Dialogo>
  );
}

// --- Anular un asiento manual ---

export function DialogoAnular({
  alcance,
  asiento,
  onClose,
  onListo,
}: {
  alcance: AlcanceFinanzas;
  asiento: Asiento;
  onClose: () => void;
  onListo: (texto: string) => Promise<void> | void;
}) {
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const anular = async () => {
    if (motivo.trim().length < 3) {
      setError("Escribí el motivo.");
      return;
    }
    setOcupado(true);
    try {
      const resultado = await anularAsiento(alcance, asiento.id, motivo.trim());
      await onListo(
        `Asiento N.º ${asiento.numero} anulado con el N.º ${resultado.numero}.`,
      );
    } catch (causa) {
      setError(mensaje(causa));
      setOcupado(false);
    }
  };
  return (
    <Dialogo
      titulo={`Anular asiento N.º ${asiento.numero}`}
      icono={<Undo2 size={18} />}
      ancho="sm"
      onClose={() => !ocupado && onClose()}
      pie={
        <Pie
          ocupado={ocupado}
          peligro
          icono={<Undo2 size={15} />}
          texto="Anular asiento"
          textoOcupado="Anulando…"
          onClose={onClose}
          onConfirmar={() => void anular()}
        />
      }
    >
      <p className="text-sm text-slate-600">
        No se borra: se registra hoy un asiento inverso que lo deja sin efecto.
      </p>
      <label className="mt-3 block text-sm text-slate-500">
        Motivo
        <input
          className={`${campo} mt-1`}
          maxLength={300}
          value={motivo}
          onChange={(evento) => setMotivo(evento.target.value)}
        />
      </label>
      {error && (
        <div className="mt-3">
          <Aviso>{error}</Aviso>
        </div>
      )}
    </Dialogo>
  );
}

// --- Generar asientos de un período ---

export function DialogoGenerar({
  alcance,
  periodoInicial,
  onClose,
  onListo,
}: {
  alcance: AlcanceFinanzas;
  periodoInicial?: string;
  onClose: () => void;
  onListo: (texto: string) => Promise<void> | void;
}) {
  const [periodo, setPeriodo] = useState(
    periodoInicial ?? hoyArgentina().slice(0, 7),
  );
  const [pendientes, setPendientes] = useState<PeriodoPendiente[]>();
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const { token, organizationId } = alcance;
  useEffect(() => {
    obtenerPendientes({ token, organizationId })
      .then((datos) => setPendientes(datos.periodos))
      .catch(() => setPendientes([]));
  }, [token, organizationId]);
  const pendiente = pendientes?.find((item) => item.periodo === periodo);
  const generar = async () => {
    setOcupado(true);
    setError("");
    try {
      const resultado = await generarAsientos(alcance, periodo);
      const partes = [
        resultado.generados
          ? `${resultado.generados} asientos generados en ${periodoLargo(periodo)}.`
          : `No había documentos sin asiento en ${periodoLargo(periodo)}.`,
      ];
      if (resultado.ventasSinCosto)
        partes.push(
          `${resultado.ventasSinCosto} ventas sin costo de lote: su costo de mercadería no se registró.`,
        );
      if (resultado.desbalanceados)
        partes.push(
          `${resultado.desbalanceados} documentos no balanceaban y quedaron afuera.`,
        );
      await onListo(partes.join(" "));
    } catch (causa) {
      setError(mensaje(causa));
      setOcupado(false);
    }
  };
  return (
    <Dialogo
      titulo="Generar asientos del período"
      icono={<Sparkles size={18} />}
      ancho="sm"
      onClose={() => !ocupado && onClose()}
      pie={
        <Pie
          ocupado={ocupado}
          icono={<Sparkles size={15} />}
          texto="Generar"
          textoOcupado="Generando…"
          onClose={onClose}
          onConfirmar={() => void generar()}
        />
      }
    >
      <div className="text-sm text-slate-500">
        <p className="mb-1 flex items-center gap-1">
          Período
          <Ayuda titulo="Período">
            El mes del que se arman los asientos. Los impuestos del mes se
            agregan cuando el mes ya terminó.
          </Ayuda>
        </p>
        <ProductFilterSelect
          compact
          label="Período"
          icon={null}
          value={periodo}
          options={ultimosPeriodos(hoyArgentina(), 24).map((valor) => ({
            value: valor,
            label: periodoLargo(valor),
          }))}
          onChange={setPeriodo}
        />
      </div>
      <div className="mt-3 space-y-2">
        <Aviso tono="info">
          Arma un asiento por cada venta, cobro, nota de crédito, factura y pago
          a proveedor, transferencia entre empresas, movimiento de caja y de
          tesorería del mes que todavía no lo tenga. Lo ya registrado no se
          duplica.
        </Aviso>
        {pendiente &&
          (pendiente.cerrado ? (
            <Aviso tono="atencion">{periodoLargo(periodo)} está cerrado.</Aviso>
          ) : (
            <Aviso tono={pendiente.cantidad ? "atencion" : "ok"}>
              {pendiente.cantidad
                ? `Hay ${pendiente.cantidad} documentos sin asiento.`
                : "Todos los documentos ya tienen asiento."}
            </Aviso>
          ))}
        {error && <Aviso>{error}</Aviso>}
      </div>
    </Dialogo>
  );
}

// --- Cerrar y reabrir períodos ---

export function DialogoPeriodos({
  alcance,
  puedeOperar,
  onClose,
  onCambio,
}: {
  alcance: AlcanceFinanzas;
  puedeOperar: boolean;
  onClose: () => void;
  onCambio: (texto: string) => void;
}) {
  const [cerrados, setCerrados] = useState<PeriodoCerrado[]>();
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [revision, setRevision] = useState(0);
  const { token, organizationId } = alcance;
  useEffect(() => {
    obtenerPeriodos({ token, organizationId })
      .then(setCerrados)
      .catch((causa: unknown) => setError(mensaje(causa)));
  }, [token, organizationId, revision]);
  const hoy = hoyArgentina();
  const actual = hoy.slice(0, 7);
  const cambiar = async (periodo: string, cerrar: boolean) => {
    setOcupado(periodo);
    setError("");
    try {
      await (cerrar ? cerrarPeriodo : reabrirPeriodo)(alcance, periodo);
      onCambio(`${periodoLargo(periodo)} ${cerrar ? "cerrado" : "reabierto"}.`);
      setRevision((valor) => valor + 1);
    } catch (causa) {
      setError(mensaje(causa));
    } finally {
      setOcupado("");
    }
  };
  return (
    <Dialogo
      titulo="Períodos y ejercicios"
      icono={<CalendarCheck size={18} />}
      ancho="lg"
      onClose={onClose}
    >
      <p className="mb-3 text-sm text-slate-600">
        Un mes cerrado no admite asientos nuevos ni anulaciones. Sólo se cierra
        un mes terminado y sin documentos pendientes de asiento.
      </p>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {ultimosPeriodos(hoy, 12).map((periodo) => {
          const cerrado = cerrados?.find((item) => item.periodo === periodo);
          return (
            <li
              key={periodo}
              // El alto con su botón, que llega un instante después.
              className={`flex items-center gap-3 px-4 py-2.5 ${puedeOperar ? "min-h-[3.8125rem]" : ""}`}
            >
              <span className="flex-1">
                <span className="block text-sm font-medium text-slate-800">
                  {periodoLargo(periodo)}
                </span>
                {cerrado && (
                  <span className="text-xs text-slate-500">
                    Cerrado el {fechaYHora(cerrado.cerradoAt)} por{" "}
                    {cerrado.cerradoPor}
                  </span>
                )}
              </span>
              {cerrado ? (
                <StatusLabel tone="muted">Cerrado</StatusLabel>
              ) : (
                <StatusLabel tone={periodo === actual ? "info" : "ok"}>
                  {periodo === actual ? "En curso" : "Abierto"}
                </StatusLabel>
              )}
              {puedeOperar && cerrados && (
                <Boton
                  icono={cerrado ? <LockOpen size={14} /> : <Lock size={14} />}
                  disabled={
                    Boolean(ocupado) || (!cerrado && periodo === actual)
                  }
                  ayuda={
                    cerrado
                      ? "Permite volver a cargar o anular asientos en este mes."
                      : "Bloquea el mes: nadie puede cargar ni anular asientos en él."
                  }
                  onClick={() => void cambiar(periodo, !cerrado)}
                >
                  {ocupado === periodo ? "…" : cerrado ? "Reabrir" : "Cerrar"}
                </Boton>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <div className="mt-3">
          <Aviso>{error}</Aviso>
        </div>
      )}
      <SeccionEjercicios
        alcance={alcance}
        puedeOperar={puedeOperar}
        revision={revision}
        onCambio={(texto) => {
          onCambio(texto);
          setRevision((valor) => valor + 1);
        }}
      />
    </Dialogo>
  );
}

const MESES_DE_CIERRE = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

/** Ejercicios contables: mes de cierre, cierre con refundición y reapertura. */
function SeccionEjercicios({
  alcance,
  puedeOperar,
  revision,
  onCambio,
}: {
  alcance: AlcanceFinanzas;
  puedeOperar: boolean;
  revision: number;
  onCambio: (texto: string) => void;
}) {
  const [datos, setDatos] = useState<{
    mesCierreEjercicio: number;
    puedeCambiarMes: boolean;
    ejercicios: Ejercicio[];
  }>();
  const [confirmar, setConfirmar] = useState<{
    anio: number;
    cerrar: boolean;
  }>();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const { token, organizationId } = alcance;
  useEffect(() => {
    obtenerEjercicios({ token, organizationId })
      .then(setDatos)
      .catch((causa: unknown) => setError(mensaje(causa)));
  }, [token, organizationId, revision]);
  const ejecutar = async () => {
    if (!confirmar) return;
    setOcupado(true);
    setError("");
    try {
      await (confirmar.cerrar ? cerrarEjercicio : reabrirEjercicio)(
        alcance,
        confirmar.anio,
      );
      onCambio(
        confirmar.cerrar
          ? `Ejercicio ${confirmar.anio} cerrado con su asiento de refundición.`
          : `Ejercicio ${confirmar.anio} reabierto.`,
      );
      setConfirmar(undefined);
    } catch (causa) {
      setError(mensaje(causa));
    } finally {
      setOcupado(false);
    }
  };
  if (!datos)
    return error ? (
      <div className="mt-3">
        <Aviso>{error}</Aviso>
      </div>
    ) : null;
  return (
    <section className="mt-6">
      <h3 className="mb-1 flex items-center gap-1 text-sm font-semibold text-slate-800">
        Ejercicios
        <Ayuda titulo="Ejercicio">
          El año contable: doce meses que terminan en el mes de cierre. Al
          cerrarlo se calcula si hubo ganancia o pérdida y se empieza de cero
          con ingresos y gastos.
        </Ayuda>
      </h3>
      <p className="mb-3 text-sm text-slate-600">
        Cerrar un ejercicio cierra sus meses y registra el último día la
        refundición: ingresos y gastos quedan en cero y la ganancia o pérdida
        pasa a Resultado del ejercicio. Se cierran en orden.
      </p>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
        <span className="flex items-center gap-1">
          Cierra en
          <Ayuda titulo="Mes de cierre">
            El último mes del ejercicio. Suele ser diciembre; tu contador te
            dice cuál. Se puede cambiar hasta cerrar el primer ejercicio.
          </Ayuda>
        </span>
        <div className="w-44">
          <ProductFilterSelect
            compact
            label="Mes de cierre del ejercicio"
            icon={null}
            value={String(datos.mesCierreEjercicio)}
            disabled={!puedeOperar || !datos.puedeCambiarMes || ocupado}
            options={MESES_DE_CIERRE.map((mes, indice) => ({
              value: String(indice + 1),
              label: mes,
            }))}
            onChange={(valor) => {
              setError("");
              void configurarContabilidad(alcance, Number(valor))
                .then(() =>
                  onCambio(
                    `El ejercicio cierra en ${MESES_DE_CIERRE[Number(valor) - 1]?.toLowerCase()}.`,
                  ),
                )
                .catch((causa: unknown) => setError(mensaje(causa)));
            }}
          />
        </div>
        {!datos.puedeCambiarMes && (
          <span className="text-xs text-slate-500">
            Fijo: ya hay un ejercicio cerrado.
          </span>
        )}
      </div>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {datos.ejercicios.map((ejercicio) => (
          <li
            key={ejercicio.anio}
            className="flex items-center gap-3 px-4 py-2.5"
          >
            <span className="flex-1">
              <span className="block text-sm font-medium text-slate-800">
                Ejercicio {ejercicio.anio}
              </span>
              <span className="text-xs text-slate-500">
                {fechaCorta(ejercicio.desde)} al {fechaCorta(ejercicio.hasta)} ·{" "}
                {ejercicio.asientos} asientos
                {ejercicio.cerradoAt &&
                  ` · cerrado el ${fechaYHora(ejercicio.cerradoAt)} por ${ejercicio.cerradoPor}`}
              </span>
            </span>
            {ejercicio.cerradoAt ? (
              <StatusLabel tone="muted">Cerrado</StatusLabel>
            ) : ejercicio.terminado ? (
              <StatusLabel tone="warning">Para cerrar</StatusLabel>
            ) : (
              <StatusLabel tone="info">En curso</StatusLabel>
            )}
            {puedeOperar && (ejercicio.cerradoAt || ejercicio.terminado) && (
              <Boton
                icono={
                  ejercicio.cerradoAt ? (
                    <LockOpen size={14} />
                  ) : (
                    <Lock size={14} />
                  )
                }
                disabled={ocupado}
                onClick={() =>
                  setConfirmar({
                    anio: ejercicio.anio,
                    cerrar: !ejercicio.cerradoAt,
                  })
                }
              >
                {ejercicio.cerradoAt ? "Reabrir" : "Cerrar ejercicio"}
              </Boton>
            )}
          </li>
        ))}
      </ul>
      {confirmar && (
        <div className="mt-3 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p>
            {confirmar.cerrar
              ? `¿Cerrar el ejercicio ${confirmar.anio}? Se cierran sus doce meses y se registra el asiento de refundición. Antes tienen que estar generados todos sus asientos.`
              : `¿Reabrir el ejercicio ${confirmar.anio}? Se registra un asiento que anula la refundición y se reabre su último mes; los demás meses siguen cerrados.`}
          </p>
          <div className="flex justify-end gap-2">
            <Boton
              icono={<X size={14} />}
              disabled={ocupado}
              onClick={() => setConfirmar(undefined)}
            >
              Cancelar
            </Boton>
            <Boton
              variante={confirmar.cerrar ? "primario" : "peligro"}
              icono={
                confirmar.cerrar ? <Lock size={14} /> : <LockOpen size={14} />
              }
              disabled={ocupado}
              onClick={() => void ejecutar()}
            >
              {ocupado
                ? "Procesando…"
                : confirmar.cerrar
                  ? "Cerrar ejercicio"
                  : "Reabrir ejercicio"}
            </Boton>
          </div>
        </div>
      )}
      {error && (
        <div className="mt-3">
          <Aviso>{error}</Aviso>
        </div>
      )}
    </section>
  );
}

// --- Cuenta contable nueva o renombrada ---

export function DialogoCuentaContable({
  alcance,
  plan,
  cuenta,
  padreInicial,
  onClose,
  onListo,
}: {
  alcance: AlcanceFinanzas;
  plan: CuentaContable[];
  /** Con cuenta: renombrar. */
  cuenta?: CuentaContable;
  padreInicial?: string;
  onClose: () => void;
  onListo: (texto: string) => Promise<void> | void;
}) {
  // Puede tener hijas una cuenta propia (no del sistema), activa y sin asientos.
  const padres = plan.filter(
    (item) => item.activa && !item.sistema && (!item.imputable || !item.usada),
  );
  const [padre, setPadre] = useState(padreInicial ?? "");
  const codigoDelPadre = plan.find((item) => item.id === padre)?.codigo ?? null;
  const [codigo, setCodigo] = useState(
    cuenta?.codigo ?? siguienteCodigo(codigoDelPadre, plan),
  );
  const [nombre, setNombre] = useState(cuenta?.nombre ?? "");
  const [tipo, setTipo] = useState<TipoCuentaContable>("GASTO");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const guardar = async () => {
    if (nombre.trim().length < 2) {
      setError("Escribí el nombre de la cuenta.");
      return;
    }
    if (!cuenta && codigoPadre(codigo.trim()) !== codigoDelPadre) {
      setError(
        codigoDelPadre
          ? `El código tiene que empezar con ${codigoDelPadre}. y sumar un nivel.`
          : "Una cuenta de primer nivel lleva un solo número.",
      );
      return;
    }
    setOcupado(true);
    setError("");
    try {
      if (cuenta) {
        await editarCuentaContable(alcance, cuenta.id, {
          nombre: nombre.trim(),
        });
        await onListo(`Cuenta ${cuenta.codigo} renombrada.`);
      } else {
        await crearCuentaContable(alcance, {
          codigo: codigo.trim(),
          nombre: nombre.trim(),
          ...(codigoDelPadre ? {} : { tipo }),
        });
        await onListo(`Cuenta ${codigo.trim()} ${nombre.trim()} creada.`);
      }
    } catch (causa) {
      setError(mensaje(causa));
      setOcupado(false);
    }
  };
  const padreElegido = plan.find((item) => item.id === padre);
  return (
    <Dialogo
      titulo={cuenta ? "Renombrar cuenta" : "Nueva cuenta contable"}
      icono={<BookOpen size={18} />}
      onClose={() => !ocupado && onClose()}
      pie={
        <Pie
          ocupado={ocupado}
          texto="Guardar cuenta"
          textoOcupado="Guardando…"
          onClose={onClose}
          onConfirmar={() => void guardar()}
        />
      }
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
        {!cuenta && (
          <div className="text-sm text-slate-500 sm:col-span-2">
            <p className="mb-1 flex items-center gap-1">
              Dentro de
              <Ayuda titulo="Cuenta madre">
                La cuenta que la agrupa. Por ejemplo, «Luz» va dentro de
                «Servicios».
              </Ayuda>
            </p>
            <SearchableSaleSelect
              compact
              floatingOptions
              label="Cuenta madre"
              placeholder="Primer nivel"
              value={padre}
              options={[
                { value: "", label: "Ninguna (cuenta de primer nivel)" },
                ...padres.map((item) => ({
                  value: item.id,
                  label: `${item.codigo} · ${item.nombre}`,
                })),
              ]}
              onChange={(valor) => {
                setPadre(valor);
                const codigoMadre =
                  plan.find((item) => item.id === valor)?.codigo ?? null;
                setCodigo(siguienteCodigo(codigoMadre, plan));
              }}
            />
          </div>
        )}
        <label className="text-sm text-slate-500">
          Nombre
          <input
            className={`${campo} mt-1`}
            maxLength={120}
            value={nombre}
            placeholder="Ej. Alquiler del local"
            onChange={(evento) => setNombre(evento.target.value)}
          />
        </label>
        <label className="text-sm text-slate-500">
          <ConAyuda
            titulo="Código"
            ayuda="Ordena la cuenta en el plan: 1 activo, 2 pasivo, 3 patrimonio, 4 ingresos, 5 gastos. Cada punto es un nivel más adentro."
          >
            Código
          </ConAyuda>
          <input
            className={`${campo} mt-1 tabular-nums`}
            maxLength={20}
            value={codigo}
            disabled={Boolean(cuenta)}
            onChange={(evento) => setCodigo(evento.target.value)}
          />
        </label>
        {!cuenta && !codigoDelPadre && (
          <div className="text-sm text-slate-500">
            <p className="mb-1 flex items-center gap-1">
              Tipo
              <Ayuda titulo="Tipo de cuenta">
                Activo: lo que tenés. Pasivo: lo que debés. Patrimonio neto: lo
                de los dueños. Ingresos y gastos: lo que da ganancia o pérdida.
              </Ayuda>
            </p>
            <ProductFilterSelect
              compact
              label="Tipo de cuenta contable"
              icon={null}
              value={tipo}
              options={Object.entries(NOMBRE_TIPO_CONTABLE).map(
                ([value, label]) => ({
                  value,
                  label,
                }),
              )}
              onChange={(valor) => setTipo(valor as TipoCuentaContable)}
            />
          </div>
        )}
      </div>
      <div className="mt-3 space-y-2">
        {padreElegido?.imputable && (
          <Aviso tono="atencion">
            {padreElegido.nombre} pasa a agrupar cuentas: desde ahora los
            asientos van a sus subcuentas.
          </Aviso>
        )}
        {cuenta?.sistema && (
          <Aviso tono="info">
            La usan los asientos automáticos: se puede renombrar, no cambiar de
            código.
          </Aviso>
        )}
        {error && <Aviso>{error}</Aviso>}
      </div>
    </Dialogo>
  );
}

// --- Mayor de una cuenta ---

export function DialogoMayor({
  alcance,
  cuenta,
  onClose,
}: {
  alcance: AlcanceFinanzas;
  cuenta: CuentaContable;
  onClose: () => void;
}) {
  const inicial = mesDe(hoyArgentina());
  const [desde, setDesde] = useState(inicial.desde);
  const [hasta, setHasta] = useState(hoyArgentina());
  const [mayor, setMayor] = useState<Mayor>();
  const [al, setAl] = useState(hasta);
  const [error, setError] = useState("");
  const { token, organizationId } = alcance;
  useEffect(() => {
    let vigente = true;
    // Al cambiar las fechas queda lo anterior hasta que llega lo nuevo.
    obtenerMayor({ token, organizationId }, cuenta.id, { desde, hasta })
      .then((datos) => {
        if (!vigente) return;
        setMayor(datos);
        setAl(hasta);
        setError("");
      })
      .catch((causa: unknown) => vigente && setError(mensaje(causa)));
    return () => {
      vigente = false;
    };
  }, [token, organizationId, cuenta.id, desde, hasta]);
  const saldoFinal =
    mayor?.lineas.at(-1)?.saldoMinor ?? mayor?.saldoAnteriorMinor;
  return (
    <Dialogo
      titulo={`Mayor · ${cuenta.codigo} ${cuenta.nombre}`}
      icono={<BookOpen size={18} />}
      ancho="lg"
      onClose={onClose}
    >
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <div className="w-44">
          <SelectorFecha
            compact
            label="Desde"
            icon={<CalendarDays size={16} />}
            value={desde}
            max={hasta}
            permitirVacio={false}
            onChange={setDesde}
          />
        </div>
        <div className="w-44">
          <SelectorFecha
            compact
            label="Hasta"
            icon={<CalendarDays size={16} />}
            value={hasta}
            min={desde}
            permitirVacio={false}
            onChange={setHasta}
          />
        </div>
        <p className="ml-auto text-sm text-slate-500">
          Saldo al {fechaCorta(al)}{" "}
          <strong className="ml-1 text-lg tabular-nums text-teal-800">
            {pesos(saldoFinal)}
          </strong>
        </p>
      </div>
      {error && <Aviso>{error}</Aviso>}
      <DataTable
        label={`Mayor de ${cuenta.nombre}`}
        maxHeightClass="max-h-[55dvh]"
        columns={[
          { label: "Fecha" },
          { label: "N.º" },
          { label: "Descripción" },
          {
            label: "Debe",
            align: "right",
            hint: {
              title: "Debe",
              text: "Lo anotado del lado izquierdo de la cuenta.",
            },
          },
          {
            label: "Haber",
            align: "right",
            hint: {
              title: "Haber",
              text: "Lo anotado del lado derecho de la cuenta.",
            },
          },
          {
            label: "Saldo",
            align: "right",
            hint: {
              title: "Saldo",
              text: "Lo que va quedando en la cuenta después de cada línea.",
            },
          },
        ]}
      >
        {mayor && (
          <DataTableRow>
            <DataTableCell className="text-slate-500">
              {fechaCorta(desde)}
            </DataTableCell>
            <DataTableCell>{""}</DataTableCell>
            <DataTableCell className="text-slate-500">
              Saldo anterior
            </DataTableCell>
            <DataTableCell>{""}</DataTableCell>
            <DataTableCell>{""}</DataTableCell>
            <DataTableCell align="right" numeric>
              {pesos(mayor.saldoAnteriorMinor)}
            </DataTableCell>
          </DataTableRow>
        )}
        {!mayor ? (
          <DataTableEsperando filas={6} columnas={6} alto="h-12" />
        ) : !mayor.lineas.length ? (
          <DataTableEmpty colSpan={6}>
            Sin movimientos en estas fechas.
          </DataTableEmpty>
        ) : (
          mayor.lineas.map((linea, indice) => (
            <DataTableRow key={`${linea.numero}-${indice}`}>
              <DataTableCell className="whitespace-nowrap">
                {fechaCorta(linea.fecha)}
              </DataTableCell>
              <DataTableCell numeric>{linea.numero}</DataTableCell>
              <DataTableCell>{linea.descripcion}</DataTableCell>
              <DataTableCell align="right" numeric>
                {linea.debeMinor !== "0" ? pesos(linea.debeMinor) : ""}
              </DataTableCell>
              <DataTableCell align="right" numeric>
                {linea.haberMinor !== "0" ? pesos(linea.haberMinor) : ""}
              </DataTableCell>
              <DataTableCell align="right" numeric className="font-semibold">
                {pesos(linea.saldoMinor)}
              </DataTableCell>
            </DataTableRow>
          ))
        )}
      </DataTable>
    </Dialogo>
  );
}
