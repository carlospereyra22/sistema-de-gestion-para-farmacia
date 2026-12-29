import type { Matiz } from "../lib/matices";
import { useEnPantalla } from "../lib/en-pantalla";
import { useMemoriaDePantallas } from "../lib/memoria-de-pantallas";
import { useRecordado } from "../lib/recordado";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  BookOpenText,
  CalendarDays,
  Check,
  CircleDollarSign,
  CreditCard,
  Download,
  Landmark,
  List,
  Pencil,
  Plus,
  Power,
  QrCode,
  ReceiptText,
  RefreshCw,
  Scale,
  Tag,
  Wallet,
  X,
} from "lucide-react";
import { Boton } from "../boton";
import { cargaDiferida } from "../carga-diferida";
import { CashRegisterIcon } from "../cash-register-icon";
import {
  CellText,
  DataTable,
  DataTableCell,
  DataTableEmpty,
  DataTableEsperando,
  DataTableRow,
  StatusLabel,
} from "../data-table";
import { ProductFilterSelect } from "../product-filter-select";
import { SelectorFecha } from "../selector-fecha";
import { StatusToast } from "../status-toast";
import {
  aCsv,
  descargar,
  fechaCorta,
  fechaYHora,
  hoyArgentina,
  importeParaPlanilla,
  NOMBRE_ROL,
  NOMBRE_TIPO_CUENTA,
  pesos,
  TIPOS_MOVIMIENTO,
} from "../lib/finanzas";
import {
  conciliarMovimiento,
  editarCuenta,
  saldoInicialCero,
  obtenerCierres,
  obtenerContrapartidas,
  obtenerCuentas,
  obtenerMovimientos,
  type AlcanceFinanzas,
  type CierreDeCaja,
  type CuentaContable,
  type CuentaTesoreria,
  type FiltrosCierres,
  type FiltrosMovimientos,
  type MovimientoTesoreria,
  type Pagina,
  type ResumenTesoreria,
  type TipoCuenta,
  type TipoOperacion,
} from "./api";
import { BotonContador } from "./contador";
import { AbriendoGuia, GuiaNoDisponible } from "./guia-piezas";
import {
  Aviso,
  Buscador,
  Dialogo,
  MenuAcciones,
  Paginador,
  BarraDeSeccion,
  Pestanas,
  TarjetaDato,
} from "./piezas";
import {
  DialogoCuenta,
  DialogoOperacion,
  DialogoRetiro,
} from "./tesoreria-dialogos";
import { PestanaMercadoPago } from "./tesoreria-mercado-pago";
import { SinRespuesta } from "../sin-respuesta";
import {
  useCerrarConDatos,
  type AvisarConsulta,
} from "../lib/use-cerrar-con-datos";

/** Tesorería (SISTEMA-151): cuentas, movimientos y cierres de caja. */

// Con menos lugar en la barra, los secundarios quedan en ícono (SISTEMA-191).
const ICONO_SI_NO_ENTRA = {
  boton: "@min-[58rem]:@max-[69rem]:pr-1.5",
  texto: "@min-[58rem]:@max-[69rem]:sr-only",
};

type Pestana = "cuentas" | "movimientos" | "cierres" | "mercado-pago" | "guia";

// Se descarga aparte, apenas se entra; si falla (se publicó otra versión), avisa.
const GuiaTesoreria = cargaDiferida(
  () => import("./guia-tesoreria").catch(() => ({ default: GuiaNoDisponible })),
  <AbriendoGuia />,
);

type Ventana =
  | { tipo: "cuenta"; cuenta?: CuentaTesoreria }
  | { tipo: "operacion"; operacion: TipoOperacion; cuentaId?: string }
  | { tipo: "retiro"; cierre: CierreDeCaja }
  | { tipo: "desactivar"; cuenta: CuentaTesoreria };

const FILTROS_MOVIMIENTOS: FiltrosMovimientos = {
  cuentas: [],
  tipos: [],
  conciliado: "",
  desde: "",
  hasta: "",
  buscar: "",
  pagina: 1,
};

const FILTROS_CIERRES: FiltrosCierres = {
  cuentaId: "",
  desde: "",
  hasta: "",
  buscar: "",
  pagina: 1,
};

/** Cada tipo de cuenta con su color (modo oscuro). */
const MATIZ_DE_CUENTA: Partial<Record<TipoCuenta, Matiz>> = {
  CAJA: "ambar",
  BANCO: "azul",
  BILLETERA: "cielo",
  TARJETAS: "violeta",
};

export function IconoCuenta({
  tipo,
  size = 18,
}: {
  tipo: TipoCuenta;
  size?: number;
}) {
  if (tipo === "CAJA") return <CashRegisterIcon size={size} />;
  if (tipo === "BANCO") return <Landmark size={size} />;
  if (tipo === "BILLETERA") return <QrCode size={size} />;
  if (tipo === "TARJETAS") return <CreditCard size={size} />;
  return <Wallet size={size} />;
}

const mensaje = (error: unknown) =>
  error instanceof Error ? error.message : "No se pudo consultar Tesorería.";

export function TesoreriaWorkspace({
  token,
  organizationId,
  permissionCodes,
  onIrACaja,
}: {
  token: string;
  organizationId: string;
  permissionCodes: readonly string[];
  onIrACaja?: () => void;
}) {
  const alcance: AlcanceFinanzas = { token, organizationId };
  const puedeOperar = permissionCodes.includes("TREASURY_MANAGE");
  const [pestana, setPestana] = useEnPantalla<Pestana>(
    "tesoreria.pestana",
    "cuentas",
  );
  const memoria = useMemoriaDePantallas();
  const [resumen, setResumen] = useState<ResumenTesoreria | undefined>(
    () => memoria?.tesoreria,
  );
  // Ya contestó una vez en esta sesión: al volver a consultar, o a entrar, los
  // botones siguen; antes desaparecían un instante (SISTEMA-194). Lo que se
  // registra lo valida la API y las cuentas se actualizan por detrás.
  const [confirmado, setConfirmado] = useState(() =>
    Boolean(memoria?.tesoreria),
  );
  const [consultando, setConsultando] = useState(true);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [revision, setRevision] = useState(0);
  const [ventana, setVentana] = useState<Ventana>();
  const [plan, setPlan] = useState<CuentaContable[] | null>(null);
  const [filtrosMov, setFiltrosMov] = useEnPantalla(
    "tesoreria.movimientos",
    FILTROS_MOVIMIENTOS,
  );

  // La ventana se cierra con los importes nuevos ya a la vista (SISTEMA-194).
  const { consulta, alDia } = useCerrarConDatos();
  const listo = useCallback(
    async (texto: string) => {
      await alDia(() => setRevision((valor) => valor + 1));
      setVentana(undefined);
      setAviso(texto);
    },
    [alDia],
  );

  useEffect(() => GuiaTesoreria.precargar(), []);
  useEffect(() => {
    let vigente = true;
    const termina = consulta();
    setConsultando(true);
    obtenerCuentas({ token, organizationId })
      .then((datos) => {
        if (!vigente) return;
        if (memoria) memoria.tesoreria = datos;
        setResumen(datos);
        setConfirmado(true);
        setError("");
      })
      .catch((causa: unknown) => vigente && setError(mensaje(causa)))
      .finally(() => {
        if (vigente) setConsultando(false);
        termina();
      });
    return () => {
      vigente = false;
      termina();
    };
  }, [token, organizationId, revision, memoria, consulta]);

  // Las cuentas contables sólo hacen falta al registrar: se piden una vez.
  useEffect(() => {
    if (!ventana || ventana.tipo === "retiro" || plan) return;
    obtenerContrapartidas({ token, organizationId })
      .then(setPlan)
      .catch(() => setPlan([]));
  }, [ventana, plan, token, organizationId]);

  const cuentas = resumen?.cuentas ?? [];
  const abrirOperacion = (operacion: TipoOperacion, cuentaId?: string) =>
    setVentana({ tipo: "operacion", operacion, cuentaId });

  return (
    <div className="space-y-4">
      {aviso && <StatusToast message={aviso} onClose={() => setAviso("")} />}
      <BarraDeSeccion
        pestanas={
          <Pestanas
            etiqueta="Secciones de Tesorería"
            valor={pestana}
            onChange={setPestana}
            opciones={[
              {
                id: "cuentas",
                label: "Cuentas",
                icono: <Wallet size={16} />,
                ayuda:
                  "Cada lugar donde hay plata: cada caja, bancos, billeteras virtuales y tarjetas a acreditar. Muestra cuánto hay en cada uno.",
              },
              {
                id: "movimientos",
                label: "Movimientos",
                icono: <List size={16} />,
                ayuda:
                  "Todo lo que entró y salió de cada cuenta: cobros de ventas, pagos a proveedores, gastos, transferencias y ajustes.",
              },
              {
                id: "cierres",
                label: "Cierres de caja",
                icono: <CashRegisterIcon size={16} />,
                ayuda:
                  "Cada vez que se cerró una caja: cuánto tenía que haber, cuánto se contó, la diferencia y si se retiró plata.",
              },
              {
                id: "mercado-pago",
                label: "Mercado Pago",
                icono: <QrCode size={16} />,
                ayuda:
                  "Cada cobro por Mercado Pago (QR de Ventas y tienda online): la comisión, el costo de las cuotas sin interés, las retenciones, el neto y cuándo se libera la plata.",
              },
              {
                id: "guia",
                label: "Guía",
                icono: <BookOpenText size={16} />,
                ayuda:
                  "Cómo funciona Tesorería, explicado paso a paso con gráficos y ejemplos. Se puede imprimir.",
              },
            ]}
          />
        }
      >
        <BotonContador
          alcance={alcance}
          permissionCodes={permissionCodes}
          soloIcono={ICONO_SI_NO_ENTRA}
        />
        {pestana !== "guia" && (
          <Boton
            icono={
              <RefreshCw
                size={15}
                className={consultando && resumen ? "gira-si-tarda" : undefined}
              />
            }
            soloIcono={ICONO_SI_NO_ENTRA}
            ayuda={
              "Vuelve a consultar los saldos y movimientos, por si alguien cargó algo en otra computadora."
            }
            onClick={() => setRevision((valor) => valor + 1)}
          >
            Actualizar
          </Boton>
        )}
        {puedeOperar && pestana === "cuentas" && (
          <Boton
            variante="primario"
            icono={<Plus size={15} />}
            disabled={!confirmado}
            onClick={() => setVentana({ tipo: "cuenta" })}
            ayuda={
              "Agrega un banco, una billetera virtual u otro lugar donde guardás plata. Las cajas se crean solas desde Caja."
            }
          >
            Nueva cuenta
          </Boton>
        )}
        {puedeOperar && pestana === "movimientos" && (
          <Boton
            variante="primario"
            icono={<Plus size={15} />}
            disabled={!confirmado || !cuentas.length}
            onClick={() => abrirOperacion("INGRESO", filtrosMov.cuentas[0])}
            ayuda={
              "Registra plata que entra o sale sin venta ni compra: un gasto, un aporte, una comisión del banco."
            }
          >
            Nuevo movimiento
          </Boton>
        )}
      </BarraDeSeccion>
      {error && pestana !== "guia" && <Aviso>{error}</Aviso>}
      {pestana === "guia" && <GuiaTesoreria onIr={setPestana} />}
      {pestana === "cuentas" && (
        <fieldset
          disabled={!confirmado}
          aria-busy={!confirmado && !error}
          className="min-w-0"
        >
          <PestanaCuentas
            resumen={resumen}
            fallo={!!error}
            puedeOperar={puedeOperar}
            onOperacion={abrirOperacion}
            onEditar={(cuenta) => setVentana({ tipo: "cuenta", cuenta })}
            onDesactivar={(cuenta) =>
              setVentana({ tipo: "desactivar", cuenta })
            }
            onActivar={(cuenta) =>
              void editarCuenta(alcance, cuenta.id, { activa: true })
                .then(() => listo(`Cuenta ${cuenta.nombre} activada.`))
                .catch((causa: unknown) => setError(mensaje(causa)))
            }
            onMovimientos={(cuenta) => {
              setFiltrosMov({ ...FILTROS_MOVIMIENTOS, cuentas: [cuenta.id] });
              setPestana("movimientos");
            }}
            onSinPlata={(cuenta) =>
              void saldoInicialCero(alcance, cuenta.id)
                .then(() => listo(`Listo: ${cuenta.nombre} empezó sin plata.`))
                .catch((causa: unknown) => setError(mensaje(causa)))
            }
          />
        </fieldset>
      )}
      {pestana === "movimientos" && (
        <PestanaMovimientos
          alcance={alcance}
          cuentas={cuentas}
          filtros={filtrosMov}
          onFiltros={setFiltrosMov}
          puedeOperar={puedeOperar && confirmado}
          revision={revision}
          consulta={consulta}
        />
      )}
      {pestana === "cierres" && (
        <PestanaCierres
          alcance={alcance}
          cuentas={cuentas}
          puedeOperar={puedeOperar && confirmado}
          revision={revision}
          consulta={consulta}
          onIrACaja={onIrACaja}
          onRetiro={(cierre) => setVentana({ tipo: "retiro", cierre })}
        />
      )}
      {pestana === "mercado-pago" && (
        <PestanaMercadoPago
          alcance={alcance}
          revision={revision}
          onAviso={setAviso}
        />
      )}
      {ventana?.tipo === "cuenta" && (
        <DialogoCuenta
          alcance={alcance}
          cuenta={ventana.cuenta}
          plan={plan}
          onClose={() => setVentana(undefined)}
          onListo={listo}
        />
      )}
      {ventana?.tipo === "operacion" && (
        <DialogoOperacion
          alcance={alcance}
          tipo={ventana.operacion}
          cuentaId={ventana.cuentaId}
          cuentas={cuentas}
          plan={plan}
          onClose={() => setVentana(undefined)}
          onListo={listo}
        />
      )}
      {ventana?.tipo === "retiro" && (
        <DialogoRetiro
          alcance={alcance}
          cierre={ventana.cierre}
          cuentas={cuentas}
          onClose={() => setVentana(undefined)}
          onListo={listo}
        />
      )}
      {ventana?.tipo === "desactivar" && (
        <ConfirmarDesactivar
          alcance={alcance}
          cuenta={ventana.cuenta}
          onClose={() => setVentana(undefined)}
          onListo={listo}
        />
      )}
    </div>
  );
}

function ConfirmarDesactivar({
  alcance,
  cuenta,
  onClose,
  onListo,
}: {
  alcance: AlcanceFinanzas;
  cuenta: CuentaTesoreria;
  onClose: () => void;
  onListo: (texto: string) => Promise<void> | void;
}) {
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  return (
    <Dialogo
      titulo="Desactivar cuenta"
      icono={<Power size={18} />}
      ancho="sm"
      onClose={onClose}
      pie={
        <>
          <Boton icono={<X size={15} />} tecla="Esc" onClick={onClose}>
            Cancelar
          </Boton>
          <Boton
            variante="peligro"
            icono={<Power size={15} />}
            disabled={ocupado}
            onClick={() => {
              setOcupado(true);
              void editarCuenta(alcance, cuenta.id, { activa: false })
                .then(() => onListo(`Cuenta ${cuenta.nombre} desactivada.`))
                .catch((causa: unknown) => {
                  setError(mensaje(causa));
                  setOcupado(false);
                });
            }}
          >
            Desactivar
          </Boton>
        </>
      }
    >
      <p className="text-sm text-slate-600">
        <strong>{cuenta.nombre}</strong> deja de aparecer para registrar
        movimientos. Su historial se conserva. Sólo se puede desactivar con
        saldo cero y sin recibir ningún medio por defecto.
      </p>
      {error && (
        <div className="mt-3">
          <Aviso>{error}</Aviso>
        </div>
      )}
    </Dialogo>
  );
}

// --- Cuentas ---

function PestanaCuentas({
  resumen,
  fallo,
  puedeOperar,
  onOperacion,
  onEditar,
  onDesactivar,
  onActivar,
  onMovimientos,
  onSinPlata,
}: {
  resumen?: ResumenTesoreria;
  fallo: boolean;
  puedeOperar: boolean;
  onOperacion: (operacion: TipoOperacion, cuentaId?: string) => void;
  onEditar: (cuenta: CuentaTesoreria) => void;
  onDesactivar: (cuenta: CuentaTesoreria) => void;
  onActivar: (cuenta: CuentaTesoreria) => void;
  onMovimientos: (cuenta: CuentaTesoreria) => void;
  onSinPlata: (cuenta: CuentaTesoreria) => void;
}) {
  const [verInactivas, setVerInactivas] = useEnPantalla(
    "tesoreria.inactivas",
    false,
  );
  // Se reintenta con «Actualizar», arriba.
  if (!resumen && fallo)
    return (
      <p className="py-10 text-center">
        <SinRespuesta />
      </p>
    );
  if (!resumen)
    return (
      <p className="aparece-si-tarda py-10 text-center text-sm text-slate-500">
        Consultando cuentas…
      </p>
    );
  const activas = resumen.cuentas.filter((cuenta) => cuenta.activa);
  const inactivas = resumen.cuentas.filter((cuenta) => !cuenta.activa);
  const sinSaldoInicial = activas.filter(
    (cuenta) => !cuenta.tieneSaldoInicial && cuenta.tipo !== "CAJA",
  );
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <TarjetaDato
          etiqueta="Saldo total"
          valor={pesos(resumen.saldoTotalMinor)}
          ayuda="La suma de lo que hay en todas las cuentas activas: cajas, bancos, billeteras y tarjetas a acreditar."
          icono={<CircleDollarSign size={14} />}
        />
        <TarjetaDato
          etiqueta="Entró hoy"
          valor={pesos(resumen.ingresosHoyMinor)}
          ayuda="Todo lo que ingresó hoy a las cuentas (cobros, ingresos y transferencias recibidas)."
          icono={<ArrowDownLeft size={14} />}
          tono="entrada"
        />
        <TarjetaDato
          etiqueta="Salió hoy"
          valor={pesos(resumen.egresosHoyMinor)}
          ayuda="Todo lo que salió hoy de las cuentas (pagos, gastos, retiros y transferencias enviadas)."
          icono={<ArrowUpRight size={14} />}
          tono="salida"
        />
      </div>
      {puedeOperar && sinSaldoInicial.length > 0 && (
        <Aviso
          tono="atencion"
          titulo={
            sinSaldoInicial.length === 1
              ? "¿Esta cuenta ya tenía plata?"
              : "¿Estas cuentas ya tenían plata?"
          }
          acciones={
            <ul className="w-full divide-y divide-slate-100 rounded-lg border border-slate-200">
              {sinSaldoInicial.map((cuenta) => (
                <li
                  key={cuenta.id}
                  className="flex flex-wrap items-center gap-2 px-3 py-2"
                >
                  <span className="text-slate-400">
                    <IconoCuenta tipo={cuenta.tipo} />
                  </span>
                  <span className="flex-1 font-medium text-slate-700">
                    {cuenta.nombre}
                  </span>
                  <Boton
                    variante="suave"
                    icono={<Scale size={14} />}
                    ayuda="Lo que había en la cuenta el día que empezó a usarse Tesorería."
                    onClick={() => onOperacion("SALDO_INICIAL", cuenta.id)}
                  >
                    Cargar saldo
                  </Boton>
                  <Boton
                    icono={<Check size={14} />}
                    ayuda="No tenía plata ese día: no hace falta saldo inicial y deja de aparecer acá."
                    onClick={() => onSinPlata(cuenta)}
                  >
                    Empezó sin plata
                  </Boton>
                </li>
              ))}
            </ul>
          }
        >
          Tesorería registra desde el {fechaCorta(resumen.desde)}. Cargá lo que
          había ese día en cada cuenta, o marcá que empezó sin plata. El aviso
          se va cuando todas están revisadas.
        </Aviso>
      )}
      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {activas.map((cuenta) => (
          <TarjetaCuenta
            key={cuenta.id}
            cuenta={cuenta}
            puedeOperar={puedeOperar}
            onOperacion={onOperacion}
            onEditar={onEditar}
            onDesactivar={onDesactivar}
            onMovimientos={onMovimientos}
          />
        ))}
      </div>
      {inactivas.length > 0 && (
        <div>
          <button
            type="button"
            className="text-sm font-semibold text-teal-700 hover:underline"
            onClick={() => setVerInactivas(!verInactivas)}
          >
            {verInactivas ? "Ocultar" : "Ver"} cuentas desactivadas (
            {inactivas.length})
          </button>
          {verInactivas && (
            <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {inactivas.map((cuenta) => (
                <li
                  key={cuenta.id}
                  className="flex items-center gap-3 px-4 py-2.5"
                >
                  <span className="text-slate-400">
                    <IconoCuenta tipo={cuenta.tipo} />
                  </span>
                  <span className="flex-1 text-sm text-slate-600">
                    {cuenta.nombre}
                  </span>
                  {/* La de una caja eliminada vuelve al restaurar la caja:
                      activarla acá no cambiaba nada (SISTEMA-160). */}
                  {puedeOperar && cuenta.cashRegisterId ? (
                    <span className="text-xs text-slate-500">
                      Se restaura con su caja, desde Caja › Configurar cajas
                    </span>
                  ) : (
                    puedeOperar && (
                      <Boton
                        icono={<Power size={14} />}
                        onClick={() => onActivar(cuenta)}
                      >
                        Activar
                      </Boton>
                    )
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function TarjetaCuenta({
  cuenta,
  puedeOperar,
  onOperacion,
  onEditar,
  onDesactivar,
  onMovimientos,
}: {
  cuenta: CuentaTesoreria;
  puedeOperar: boolean;
  onOperacion: (operacion: TipoOperacion, cuentaId?: string) => void;
  onEditar: (cuenta: CuentaTesoreria) => void;
  onDesactivar: (cuenta: CuentaTesoreria) => void;
  onMovimientos: (cuenta: CuentaTesoreria) => void;
}) {
  const negativo = BigInt(cuenta.saldoMinor) < 0n;
  return (
    <article
      data-matiz={MATIZ_DE_CUENTA[cuenta.tipo]}
      className="tarjeta-matiz flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <header className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535">
          <IconoCuenta tipo={cuenta.tipo} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold text-slate-800">
            {cuenta.nombre}
          </h3>
          <p className="truncate text-xs text-slate-500">
            {NOMBRE_TIPO_CUENTA[cuenta.tipo]}
            {cuenta.sucursal ? ` · ${cuenta.sucursal}` : ""}
            {cuenta.detalle ? ` · ${cuenta.detalle}` : ""}
          </p>
        </div>
        {puedeOperar && (
          <MenuAcciones
            etiqueta={`Más acciones de ${cuenta.nombre}`}
            acciones={[
              {
                label: "Editar",
                icono: <Pencil size={15} />,
                onClick: () => onEditar(cuenta),
                detalle: "Nombre, datos y cuenta contable.",
              },
              {
                label: "Ingreso o egreso",
                icono: <Banknote size={15} />,
                onClick: () => onOperacion("INGRESO", cuenta.id),
                detalle: "Plata que entra o sale sin venta ni compra.",
              },
              {
                label: "Acreditar liquidación",
                icono: <CreditCard size={15} />,
                onClick: () => onOperacion("LIQUIDACION", cuenta.id),
                detalle:
                  "La tarjeta te depositó: pasa al banco el neto, descontando comisión y retenciones.",
                oculta: cuenta.tipo !== "TARJETAS",
              },
              {
                label: "Saldo inicial",
                icono: <Scale size={15} />,
                onClick: () => onOperacion("SALDO_INICIAL", cuenta.id),
                detalle:
                  "Lo que había en la cuenta antes de empezar a usar Tesorería. Una sola vez.",
                oculta: cuenta.tieneSaldoInicial || cuenta.tipo === "CAJA",
              },
              {
                label: "Desactivar",
                icono: <Power size={15} />,
                onClick: () => onDesactivar(cuenta),
                detalle: "Deja de mostrarse. Sus movimientos se conservan.",
                peligro: true,
                oculta: cuenta.tipo === "CAJA",
              },
            ]}
          />
        )}
      </header>
      <p
        className={`mt-4 text-2xl font-semibold tabular-nums ${negativo ? "text-rose-700" : "text-slate-800"}`}
      >
        {pesos(cuenta.saldoMinor)}
      </p>
      <p className="mt-1 flex flex-wrap gap-x-3 text-xs tabular-nums text-slate-500">
        <span className="text-emerald-700">
          + {pesos(cuenta.ingresosHoyMinor)} hoy
        </span>
        <span className="text-rose-700">
          − {pesos(cuenta.egresosHoyMinor)} hoy
        </span>
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {cuenta.rol && (
          <span
            data-signo="neutro"
            className="rounded-full bg-marca-970 px-2 py-0.5 text-xs font-medium text-marca-535"
          >
            Recibe {NOMBRE_ROL[cuenta.rol]?.toLowerCase()}
          </span>
        )}
        {cuenta.tipo === "CAJA" && (
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-medium ${cuenta.cajaAbierta ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
          >
            {cuenta.cajaAbierta ? "Caja abierta" : "Caja cerrada"}
          </span>
        )}
      </div>
      <footer className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        {puedeOperar && (
          <>
            <Boton
              variante="suave"
              icono={<ArrowLeftRight size={14} />}
              onClick={() => onOperacion("TRANSFERENCIA", cuenta.id)}
              ayuda={
                "Pasa plata de esta cuenta a otra, por ejemplo de la caja al banco. El total no cambia."
              }
            >
              Transferir
            </Boton>
            <Boton
              variante="suave"
              icono={<Scale size={14} />}
              disabled={cuenta.tipo === "CAJA"}
              title={
                cuenta.tipo === "CAJA"
                  ? "El efectivo de una caja se ajusta al cerrarla, en Caja."
                  : undefined
              }
              onClick={() => onOperacion("AJUSTE", cuenta.id)}
              ayuda={
                "Corrige el saldo para que coincida con el real (por ejemplo, con el resumen del banco). Queda registrado."
              }
            >
              Ajustar
            </Boton>
          </>
        )}
        <Boton
          icono={<List size={14} />}
          ayuda="Muestra todo lo que entró y salió de esta cuenta."
          onClick={() => onMovimientos(cuenta)}
        >
          Movimientos
        </Boton>
      </footer>
    </article>
  );
}

// --- Movimientos ---

function PestanaMovimientos({
  alcance,
  cuentas,
  filtros,
  onFiltros,
  puedeOperar,
  revision,
  consulta,
}: {
  alcance: AlcanceFinanzas;
  cuentas: CuentaTesoreria[];
  filtros: FiltrosMovimientos;
  onFiltros: (filtros: FiltrosMovimientos) => void;
  puedeOperar: boolean;
  revision: number;
  consulta: AvisarConsulta;
}) {
  const [datos, setDatos] = useRecordado<
    Pagina<MovimientoTesoreria, "movimientos">
  >("movimientos-de-tesoreria", filtros);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [exportando, setExportando] = useState(false);
  const { token, organizationId } = alcance;
  useEffect(() => {
    let vigente = true;
    const termina = consulta();
    setCargando(true);
    const espera = window.setTimeout(
      () => {
        obtenerMovimientos({ token, organizationId }, filtros)
          .then((resultado) => {
            if (!vigente) return;
            setDatos(resultado);
            setError("");
          })
          .catch((causa: unknown) => vigente && setError(mensaje(causa)))
          .finally(() => {
            if (vigente) setCargando(false);
            termina();
          });
      },
      filtros.buscar.trim() ? 250 : 0,
    );
    return () => {
      vigente = false;
      window.clearTimeout(espera);
      termina();
    };
  }, [token, organizationId, filtros, revision, setDatos, consulta]);

  const cambiar = (cambio: Partial<FiltrosMovimientos>) =>
    onFiltros({ ...filtros, pagina: 1, ...cambio });

  const alternar = (movimiento: MovimientoTesoreria) => {
    const conciliado = !movimiento.conciliado;
    setDatos(
      (actual) =>
        actual && {
          ...actual,
          movimientos: actual.movimientos.map((item) =>
            item.id === movimiento.id ? { ...item, conciliado } : item,
          ),
        },
    );
    conciliarMovimiento(alcance, movimiento.id, conciliado).catch(
      (causa: unknown) => {
        setError(mensaje(causa));
        setDatos(
          (actual) =>
            actual && {
              ...actual,
              movimientos: actual.movimientos.map((item) =>
                item.id === movimiento.id
                  ? { ...item, conciliado: !conciliado }
                  : item,
              ),
            },
        );
      },
    );
  };

  const exportar = async () => {
    setExportando(true);
    try {
      const filas: MovimientoTesoreria[] = [];
      for (let pagina = 1; pagina <= 100; pagina++) {
        const parte = await obtenerMovimientos(alcance, { ...filtros, pagina });
        filas.push(...parte.movimientos);
        if (pagina * parte.porPagina >= parte.total) break;
      }
      descargar(
        `movimientos-tesoreria-${hoyArgentina()}.csv`,
        aCsv([
          [
            "Fecha",
            "Cuenta",
            "Tipo",
            "Descripción",
            "Contraparte",
            "Entrada",
            "Salida",
            "Saldo",
            "Conciliado",
          ],
          ...filas.map((fila) => [
            fechaYHora(fila.fecha),
            fila.cuenta,
            fila.tipoNombre,
            fila.descripcion,
            fila.contraparte ?? "",
            importeParaPlanilla(fila.entradaMinor),
            importeParaPlanilla(fila.salidaMinor),
            importeParaPlanilla(fila.saldoMinor),
            fila.conciliado ? "Sí" : "No",
          ]),
        ]),
      );
    } catch (causa) {
      setError(mensaje(causa));
    } finally {
      setExportando(false);
    }
  };

  const unaCuenta = filtros.cuentas.length === 1;
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        <Buscador
          etiqueta="Buscar movimientos"
          placeholder="Descripción o contraparte"
          valor={filtros.buscar}
          onChange={(buscar) => cambiar({ buscar })}
        />
        <div className="w-full sm:w-44 2xl:w-56">
          <ProductFilterSelect
            flotante
            label="Cuenta"
            icon={<Wallet size={18} />}
            value={filtros.cuentas[0] ?? ""}
            options={[
              { value: "", label: "Todas" },
              ...cuentas.map((cuenta) => ({
                value: cuenta.id,
                label: cuenta.nombre,
              })),
            ]}
            onChange={(valor) => cambiar({ cuentas: valor ? [valor] : [] })}
          />
        </div>
        <div className="w-full sm:w-40 2xl:w-52">
          <ProductFilterSelect
            flotante
            label="Tipo"
            icon={<Tag size={18} />}
            value={filtros.tipos[0] ?? ""}
            options={[{ value: "", label: "Todos" }, ...TIPOS_MOVIMIENTO]}
            onChange={(valor) => cambiar({ tipos: valor ? [valor] : [] })}
          />
        </div>
        <div className="w-full sm:w-40 2xl:w-44">
          <ProductFilterSelect
            flotante
            label="Conciliado"
            icon={<ReceiptText size={18} />}
            value={filtros.conciliado}
            options={[
              { value: "", label: "Todos" },
              { value: "SI", label: "Conciliados" },
              { value: "NO", label: "Sin conciliar" },
            ]}
            onChange={(valor) =>
              cambiar({ conciliado: valor as FiltrosMovimientos["conciliado"] })
            }
          />
        </div>
        <div className="w-full sm:w-38 2xl:w-44">
          <SelectorFecha
            label="Desde"
            icon={<CalendarDays size={18} />}
            value={filtros.desde}
            max={filtros.hasta || hoyArgentina()}
            onChange={(desde) => cambiar({ desde })}
          />
        </div>
        <div className="w-full sm:w-38 2xl:w-44">
          <SelectorFecha
            label="Hasta"
            icon={<CalendarDays size={18} />}
            value={filtros.hasta}
            min={filtros.desde || undefined}
            max={hoyArgentina()}
            onChange={(hasta) => cambiar({ hasta })}
          />
        </div>
        <Boton
          alto="h-12"
          icono={<Download size={15} />}
          disabled={exportando || !datos?.total}
          onClick={() => void exportar()}
        >
          {exportando ? "Exportando…" : "Exportar"}
        </Boton>
      </div>
      {error && (
        <div className="p-3">
          <Aviso>{error}</Aviso>
        </div>
      )}
      <DataTable
        label="Movimientos de tesorería"
        minWidthClass="min-w-235"
        columns={[
          { label: "Fecha" },
          { label: "Cuenta" },
          { label: "Movimiento" },
          {
            label: "Entrada",
            align: "right",
            hint: { title: "Entrada", text: "Plata que entró a la cuenta." },
          },
          {
            label: "Salida",
            align: "right",
            hint: { title: "Salida", text: "Plata que salió de la cuenta." },
          },
          {
            label: "Saldo",
            align: "right",
            hint: {
              title: "Saldo",
              text: "Saldo de la cuenta después de cada movimiento. Con una sola cuenta elegida es el saldo de esa cuenta.",
            },
          },
          {
            label: "Conciliado",
            align: "center",
            hint: {
              title: "Conciliado",
              text: "Marcado cuando comprobaste el movimiento contra el resumen del banco o la billetera. Sirve para encontrar diferencias.",
            },
          },
        ]}
        footer={
          datos ? (
            <Paginador
              pagina={datos.pagina}
              porPagina={datos.porPagina}
              total={datos.total}
              onChange={(pagina) => onFiltros({ ...filtros, pagina })}
            />
          ) : null
        }
      >
        {!datos && cargando ? (
          <DataTableEsperando filas={10} columnas={7} alto="h-13" />
        ) : !datos ? (
          <DataTableEmpty colSpan={7}>
            <SinRespuesta />
          </DataTableEmpty>
        ) : !datos.movimientos.length ? (
          <DataTableEmpty colSpan={7}>
            No hay movimientos con estos filtros.
          </DataTableEmpty>
        ) : (
          datos.movimientos.map((movimiento) => (
            <DataTableRow key={movimiento.id}>
              <DataTableCell className="whitespace-nowrap">
                {fechaYHora(movimiento.fecha)}
              </DataTableCell>
              <DataTableCell>
                <span className="flex items-center gap-2 whitespace-nowrap">
                  <span className="text-slate-400">
                    <IconoCuenta tipo={movimiento.cuentaTipo} size={15} />
                  </span>
                  {movimiento.cuenta}
                </span>
              </DataTableCell>
              <DataTableCell>
                <CellText
                  primary={movimiento.descripcion}
                  secondary={[movimiento.tipoNombre, movimiento.contraparte]
                    .filter(Boolean)
                    .join(" · ")}
                />
              </DataTableCell>
              <DataTableCell align="right" numeric className="text-emerald-700">
                {movimiento.entradaMinor ? pesos(movimiento.entradaMinor) : ""}
              </DataTableCell>
              <DataTableCell align="right" numeric className="text-rose-700">
                {movimiento.salidaMinor ? pesos(movimiento.salidaMinor) : ""}
              </DataTableCell>
              <DataTableCell
                align="right"
                numeric
                className={unaCuenta ? "font-semibold" : "text-slate-500"}
              >
                {pesos(movimiento.saldoMinor)}
              </DataTableCell>
              <DataTableCell align="center">
                <input
                  type="checkbox"
                  aria-label={`Conciliado: ${movimiento.descripcion}`}
                  checked={movimiento.conciliado}
                  disabled={!puedeOperar}
                  onChange={() => alternar(movimiento)}
                  className="size-4 accent-teal-700"
                />
              </DataTableCell>
            </DataTableRow>
          ))
        )}
      </DataTable>
    </section>
  );
}

// --- Cierres de caja ---

function PestanaCierres({
  alcance,
  cuentas,
  puedeOperar,
  revision,
  consulta,
  onIrACaja,
  onRetiro,
}: {
  alcance: AlcanceFinanzas;
  cuentas: CuentaTesoreria[];
  puedeOperar: boolean;
  revision: number;
  consulta: AvisarConsulta;
  onIrACaja?: () => void;
  onRetiro: (cierre: CierreDeCaja) => void;
}) {
  const [filtros, setFiltros] = useEnPantalla(
    "tesoreria.cierres",
    FILTROS_CIERRES,
  );
  const [datos, setDatos] = useRecordado<Pagina<CierreDeCaja, "cierres">>(
    "cierres-de-caja",
    filtros,
  );
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const { token, organizationId } = alcance;
  useEffect(() => {
    let vigente = true;
    const termina = consulta();
    setCargando(true);
    const espera = window.setTimeout(
      () => {
        obtenerCierres({ token, organizationId }, filtros)
          .then((resultado) => {
            if (!vigente) return;
            setDatos(resultado);
            setError("");
          })
          .catch((causa: unknown) => vigente && setError(mensaje(causa)))
          .finally(() => {
            if (vigente) setCargando(false);
            termina();
          });
      },
      filtros.buscar.trim() ? 250 : 0,
    );
    return () => {
      vigente = false;
      window.clearTimeout(espera);
      termina();
    };
  }, [token, organizationId, filtros, revision, setDatos, consulta]);
  const cambiar = (cambio: Partial<FiltrosCierres>) =>
    setFiltros({ ...filtros, pagina: 1, ...cambio });
  const cajas = cuentas.filter((cuenta) => cuenta.tipo === "CAJA");
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        <Buscador
          etiqueta="Buscar cierres"
          placeholder="Caja, sucursal o quién cerró"
          valor={filtros.buscar}
          onChange={(buscar) => cambiar({ buscar })}
        />
        <div className="w-full sm:w-56">
          <ProductFilterSelect
            flotante
            label="Caja"
            icon={<CashRegisterIcon size={18} />}
            value={filtros.cuentaId}
            options={[
              { value: "", label: "Todas" },
              ...cajas.map((cuenta) => ({
                value: cuenta.id,
                label: cuenta.nombre,
              })),
            ]}
            onChange={(cuentaId) => cambiar({ cuentaId })}
          />
        </div>
        <div className="w-full sm:w-44">
          <SelectorFecha
            label="Desde"
            icon={<CalendarDays size={18} />}
            value={filtros.desde}
            max={filtros.hasta || hoyArgentina()}
            onChange={(desde) => cambiar({ desde })}
          />
        </div>
        <div className="w-full sm:w-44">
          <SelectorFecha
            label="Hasta"
            icon={<CalendarDays size={18} />}
            value={filtros.hasta}
            min={filtros.desde || undefined}
            max={hoyArgentina()}
            onChange={(hasta) => cambiar({ hasta })}
          />
        </div>
        {onIrACaja && (
          <Boton
            alto="h-12"
            icono={<CashRegisterIcon size={15} />}
            onClick={onIrACaja}
          >
            Ir a Caja
          </Boton>
        )}
      </div>
      {error && (
        <div className="p-3">
          <Aviso>{error}</Aviso>
        </div>
      )}
      <DataTable
        label="Cierres de caja"
        minWidthClass="min-w-235"
        columns={[
          { label: "Cierre" },
          { label: "Caja" },
          {
            label: "Esperado",
            align: "right",
            hint: {
              title: "Esperado",
              text: "Lo que tenía que haber en la caja: el fondo inicial más los cobros en efectivo, menos los pagos y retiros.",
            },
          },
          {
            label: "Contado",
            align: "right",
            hint: {
              title: "Contado",
              text: "Lo que se contó en la caja al cerrarla.",
            },
          },
          {
            label: "Diferencia",
            align: "right",
            hint: {
              title: "Diferencia",
              text: "Contado menos esperado. Positiva: sobró plata. Negativa: faltó.",
            },
          },
          {
            label: "Retiro",
            hint: {
              title: "Retiro",
              text: "La plata que se sacó de la caja al cerrarla y adónde fue. Lo que queda es el fondo de la próxima apertura.",
            },
          },
          { label: "", align: "right" },
        ]}
        footer={
          datos ? (
            <Paginador
              pagina={datos.pagina}
              porPagina={datos.porPagina}
              total={datos.total}
              onChange={(pagina) => setFiltros({ ...filtros, pagina })}
            />
          ) : null
        }
      >
        {!datos && cargando ? (
          <DataTableEsperando filas={10} columnas={7} alto="h-13" />
        ) : !datos ? (
          <DataTableEmpty colSpan={7}>
            <SinRespuesta />
          </DataTableEmpty>
        ) : !datos.cierres.length ? (
          <DataTableEmpty colSpan={7}>
            No hay cierres con estos filtros.
          </DataTableEmpty>
        ) : (
          datos.cierres.map((cierre) => {
            const diferencia = cierre.diferenciaMinor
              ? BigInt(cierre.diferenciaMinor)
              : 0n;
            return (
              <DataTableRow key={cierre.id}>
                <DataTableCell>
                  <CellText
                    primary={fechaYHora(cierre.cerradaAt)}
                    secondary={`N.º ${cierre.numero}${cierre.cerro ? ` · ${cierre.cerro}` : ""}`}
                  />
                </DataTableCell>
                <DataTableCell>
                  <CellText primary={cierre.caja} secondary={cierre.sucursal} />
                </DataTableCell>
                <DataTableCell align="right" numeric>
                  {pesos(cierre.esperadoMinor)}
                </DataTableCell>
                <DataTableCell align="right" numeric>
                  {pesos(cierre.contadoMinor)}
                </DataTableCell>
                <DataTableCell align="right" numeric>
                  {cierre.diferenciaMinor === null ? (
                    "—"
                  ) : diferencia === 0n ? (
                    <StatusLabel tone="ok">Sin diferencia</StatusLabel>
                  ) : (
                    <span
                      className={
                        diferencia > 0n ? "text-emerald-700" : "text-rose-700"
                      }
                      title={cierre.motivo ?? undefined}
                    >
                      {diferencia > 0n ? "Sobrante " : "Faltante "}
                      {pesos(diferencia < 0n ? -diferencia : diferencia)}
                    </span>
                  )}
                </DataTableCell>
                <DataTableCell>
                  {cierre.retiradoMinor ? (
                    <CellText
                      primary={pesos(cierre.retiradoMinor)}
                      secondary={
                        cierre.retiradoA ? `a ${cierre.retiradoA}` : undefined
                      }
                    />
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </DataTableCell>
                <DataTableCell align="right">
                  {puedeOperar && cierre.puedeRetirar && (
                    <Boton
                      variante="suave"
                      icono={<Banknote size={14} />}
                      onClick={() => onRetiro(cierre)}
                      ayuda={
                        "Anota la plata que se sacó de la caja al cerrarla y a qué cuenta fue (banco, caja fuerte)."
                      }
                    >
                      Registrar retiro
                    </Boton>
                  )}
                </DataTableCell>
              </DataTableRow>
            );
          })
        )}
      </DataTable>
    </section>
  );
}
