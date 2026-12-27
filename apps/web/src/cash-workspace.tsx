import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { useRecordado } from "./lib/recordado";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
} from "react";
import { createPortal } from "react-dom";
import { ArrowLeftRight, Printer } from "lucide-react";
import { CashCloseForm } from "./cash-close-form";
import { CashClosureDetail } from "./cash-closure-detail";
import { CashHistory } from "./cash-history";
import { CashLatestClosure, type UltimoCierre } from "./cash-latest-closure";
import { CashOpeningSuggestion } from "./cash-opening-suggestion";
import { CashOrganizationRegisters } from "./cash-organization-registers";
import { CashMetrics, CashStatusBar, CashTimeline } from "./cash-overview";
import { CashPendingCollections } from "./cash-pending-collections";
import { CashRegisterIcon } from "./cash-register-icon";
import { CashRegisterPicker } from "./cash-register-picker";
import { ownOpenRegisterNotice } from "./lib/active-cash-register";
import { formatAmountTyping } from "./lib/amount-typing";
import {
  cashSettingsRequest,
  createCashMovement,
  getCashClosures,
  getCashManagement,
  getCashPendingCollections,
  getCashRecentActivity,
  getLatestCashClosure,
  openCashSession,
  type CashClosure,
  type CashManagement,
  type CashPendingCollection,
  type CashRecentActivity,
  type CashRegister,
  type CashSession,
  type CashSettings,
} from "./lib/api";
import { typedCashMinor } from "./lib/cash-count";
import {
  defaultClosureRange,
  hasAssignedCollections,
  pendingCollectionsSummary,
} from "./lib/cash-session-view";
import { lotCostInput } from "./lib/lot-cost";
import { TOKEN_SIN_CONEXION } from "./lib/cache-local";
import { useConectividad } from "./lib/conectividad";
import { guardarOperacionCaja } from "./lib/caja-sin-conexion";
import { SinConexionError } from "./lib/api-fetch";
import { ImprimirCajaDialog } from "./imprimir-caja-dialog";
import { argentineToday } from "./lib/report-view";
import { MoneyInput } from "./money-input";
import { ClosureVisibility, RegisterManager } from "./record-maintenance";
import { Espera } from "./espera";
import { SinRespuesta } from "./sin-respuesta";
import { useReintento } from "./lib/use-reintento";

const fallback = (cause: unknown, message: string) =>
  cause instanceof Error ? cause.message : message;

export function CashWorkspace({
  active,
  branchName,
  toolbarTarget,
  token,
  organizationId,
  branchId,
  leida,
  registers,
  openSessions,
  registerId,
  onRegisterChange,
  session,
  ventasSinEnviar = 0,
  cierreLocal,
  done,
  error,
}: {
  active: boolean;
  branchName?: string;
  toolbarTarget: HTMLDivElement | null;
  token: string;
  organizationId: string;
  branchId: string;
  /** Sin valor: esperando. Falso: falló y no se sabe si hay cajas. */
  leida?: boolean;
  registers: CashRegister[];
  openSessions: CashSession[];
  registerId: string;
  onRegisterChange: (registerId: string) => void;
  session?: CashSession;
  /** Ventas cobradas sin conexión en esta sucursal que todavía no llegaron. */
  ventasSinEnviar?: number;
  /** Último cierre hecho sin conexión que todavía no llegó (SISTEMA-67). */
  cierreLocal?: CashClosure;
  /** Vuelve a pedir la caja; termina cuando lo nuevo ya está a la vista. */
  done: () => Promise<void>;
  error: (value: string) => void;
}): ReactElement {
  const { enLinea } = useConectividad();
  const sinConexion = !enLinea || token === TOKEN_SIN_CONEXION;
  const [tab, setTab] = useState<"session" | "history" | "all">("session");
  // Abre Configurar cajas desde la pantalla sin cajas (SISTEMA-160).
  const [pedirCaja, setPedirCaja] = useState(0);
  const [imprimiendo, setImprimiendo] = useState(false);
  const [opening, setOpening] = useState("");
  const [cashBusy, setCashBusy] = useState(false);
  const cashPending = useRef(false);
  const movementRequest = useRef<{ signature: string; id: string } | null>(
    null,
  );
  const [movementType, setMovementType] = useState<"IN" | "OUT">("IN");
  const [movementAmount, setMovementAmount] = useState("");
  const [movementReason, setMovementReason] = useState("");
  const [ultimoCierre, setUltimoCierre] = useState<UltimoCierre>();
  const [closureDetailId, setClosureDetailId] = useState<string>();
  const [management, setManagement] = useState<CashManagement>();
  const [rules, setRules] = useState<CashSettings>();
  const [archived, setArchived] = useState(false);
  const [range, setRange] = useState(() => defaultClosureRange(new Date()));
  // Sin definir hasta la primera respuesta: vacío es que no hay.
  const [closures, setClosures] = useRecordado<CashClosure[]>(
    "cierres",
    branchId,
    archived,
    range,
  );
  const cierresSinRespuesta = useReintento();
  const [historyRegisterId, setHistoryRegisterId] = useState("");
  const memoria = useMemoriaDePantallas();
  const [pendingRows, setPendingRows] = useState<CashPendingCollection[]>();
  const cobrosVisibles = pendingRows ?? memoria?.cobros;
  const gestionVisible = management ?? memoria?.caja?.gestion;
  const reglasVisibles = rules ?? memoria?.caja?.reglas;
  const [pendingOpen, setPendingOpen] = useState(false);
  const [recent, setRecent] = useState<{
    registerId: string;
    activity?: CashRecentActivity;
    failed?: boolean;
  }>();
  const closureRequest = useRef(0);
  const rangeInvalid = Boolean(range.from && range.to && range.from > range.to);
  useEffect(() => {
    if (active) void done();
    else setPendingOpen(false);
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadClosures = async () => {
    if (rangeInvalid) return;
    const request = ++closureRequest.current;
    const rows = await getCashClosures(
      token,
      organizationId,
      branchId,
      range.from || undefined,
      range.to || undefined,
      archived,
    );
    if (request === closureRequest.current) setClosures(rows);
  };
  const loadPending = useCallback(() => {
    void getCashPendingCollections(token, organizationId, branchId)
      .then((filas) => {
        if (memoria) memoria.cobros = filas;
        setPendingRows(filas);
      })
      .catch(() => setPendingRows(undefined));
  }, [token, organizationId, branchId, memoria]);
  useEffect(() => {
    if (active) loadPending();
  }, [active, loadPending, openSessions]);
  const sessionId = session?.id;
  // Mientras está abierta, lo que se sabía del cierre anterior deja de valer: al
  // cerrarla no se ve el viejo, y sus movimientos no desaparecen un instante.
  useEffect(() => {
    if (!session) return;
    setUltimoCierre(undefined);
    setRecent({ registerId: session.cashRegisterId, activity: session });
  }, [session]);
  useEffect(() => {
    if (!active || sessionId || !registerId) return;
    let cancelled = false;
    setRecent((current) =>
      current?.registerId === registerId ? current : { registerId },
    );
    void getCashRecentActivity(token, organizationId, branchId, registerId)
      .then((activity) => {
        if (!cancelled) setRecent({ registerId, activity });
      })
      .catch(() => {
        if (!cancelled) setRecent({ registerId, failed: true });
      });
    return () => {
      cancelled = true;
    };
  }, [
    active,
    sessionId,
    registerId,
    token,
    organizationId,
    branchId,
    closures,
  ]);
  useEffect(() => {
    let cancelled = false;
    if (!active) return;
    void Promise.all([
      getCashManagement(token, organizationId, branchId),
      cashSettingsRequest(token, organizationId, branchId),
    ])
      .then(([value, settings]) => {
        if (!cancelled) {
          if (memoria) memoria.caja = { gestion: value, reglas: settings };
          setManagement(value);
          setRules(settings);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled)
          error(fallback(cause, "No se pudo cargar la gestión de cajas."));
      });
    return () => {
      cancelled = true;
    };
  }, [token, organizationId, branchId, registers, active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!active) return;
    cierresSinRespuesta.setFallo(false);
    void loadClosures().catch((cause: unknown) => {
      cierresSinRespuesta.setFallo(true);
      error(fallback(cause, "No se pudieron cargar los cierres."));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    branchId,
    organizationId,
    token,
    archived,
    active,
    range,
    cierresSinRespuesta.intento,
  ]);
  const open = async (event: FormEvent) => {
    event.preventDefault();
    if (cashPending.current) return;
    const openingMinor =
      rules?.askOpeningAmount === false ? 0 : typedCashMinor(opening);
    if (!registerId) {
      error("Seleccioná una caja para abrir la sesión.");
      return;
    }
    if (openingMinor === null) {
      error("Ingresá un fondo inicial válido.");
      return;
    }
    cashPending.current = true;
    setCashBusy(true);
    // Sin conexión la apertura queda en la PC y se manda sola (SISTEMA-67).
    const abrirSinConexion = async () => {
      await guardarOperacionCaja(organizationId, branchId, {
        tipo: "APERTURA",
        cashRegisterId: registerId,
        openingAmountMinor: openingMinor,
      });
      onRegisterChange(registerId);
      await done();
      setOpening("");
    };
    try {
      if (sinConexion) {
        await abrirSinConexion();
        return;
      }
      try {
        await openCashSession(
          token,
          organizationId,
          branchId,
          registerId,
          openingMinor,
        );
      } catch (cause) {
        if (!(cause instanceof SinConexionError)) throw cause;
        await abrirSinConexion();
        return;
      }
      onRegisterChange(registerId);
      // Primero la caja abierta: el formulario no se vacía antes (SISTEMA-194).
      await done();
      setOpening("");
      // La caja ya abrió y se puede usar: esta consulta no la frena (el botón de
      // Movimiento decía «Guardando…» hasta que contestaba). Si falla, sólo no
      // se ofrece el diálogo.
      void getCashPendingCollections(token, organizationId, branchId)
        .catch(() => pendingRows ?? [])
        .then((rows) => {
          if (hasAssignedCollections(rows, registerId)) setPendingOpen(true);
        });
    } catch (cause) {
      error(fallback(cause, "No se pudo abrir la caja."));
    } finally {
      cashPending.current = false;
      setCashBusy(false);
    }
  };
  // Lo escrito para una caja no debe registrarse por error en otra.
  const chooseRegister = (id: string) => {
    setOpening("");
    setMovementAmount("");
    setMovementReason("");
    onRegisterChange(id);
  };
  const register = registers.find((item) => item.id === registerId);
  const movement = async (event: FormEvent) => {
    event.preventDefault();
    if (
      !session ||
      cashPending.current ||
      !management?.canManage ||
      management.canMove === false ||
      !rules?.allowManualMovements
    )
      return;
    const amountMinor = typedCashMinor(movementAmount);
    if (!amountMinor) {
      error("Ingresá un importe mayor a cero.");
      return;
    }
    if (
      rules?.requireMovementReason !== false &&
      movementReason.trim().length < 3
    ) {
      error("Indicá un motivo de al menos 3 caracteres.");
      return;
    }
    const signature = JSON.stringify([
      session.id,
      movementType,
      movementAmount,
      movementReason.trim(),
    ]);
    if (movementRequest.current?.signature !== signature)
      movementRequest.current = { signature, id: crypto.randomUUID() };
    cashPending.current = true;
    setCashBusy(true);
    // Sin conexión el movimiento queda en la PC y se manda solo (SISTEMA-67).
    const moverSinConexion = () =>
      guardarOperacionCaja(organizationId, branchId, {
        tipo: "MOVIMIENTO",
        sessionId: session.id,
        type: movementType,
        amountMinor,
        reason: movementReason.trim(),
      });
    try {
      if (sinConexion) await moverSinConexion();
      else
        try {
          await createCashMovement(
            token,
            organizationId,
            branchId,
            session.id,
            {
              clientOperationId: movementRequest.current.id,
              type: movementType,
              amountMinor,
              reason: movementReason,
            },
          );
        } catch (cause) {
          if (!(cause instanceof SinConexionError)) throw cause;
          await moverSinConexion();
        }
      movementRequest.current = null;
      // El importe se borra junto con los totales nuevos, no antes.
      await done();
      setMovementType("IN");
      setMovementAmount("");
      setMovementReason("");
    } catch (cause) {
      error(fallback(cause, "No se pudo registrar el movimiento de caja."));
    } finally {
      cashPending.current = false;
      setCashBusy(false);
    }
  };
  const lastClosure = cierreLocal ?? ultimoCierre?.closure;
  const lastCounted =
    lastClosure?.cashRegisterId === registerId
      ? lastClosure.closingAmountMinor
      : null;
  /** Imprimir arranca en lo que se está mirando (SISTEMA-211). */
  const paraImprimir = () => {
    const hoy = argentineToday();
    const dia = (instante: string) => argentineToday(new Date(instante));
    if (tab === "history")
      return {
        desde: range.from || range.to || hoy,
        hasta: range.to || hoy,
        cajaId: historyRegisterId,
      };
    if (tab === "all") return { desde: hoy, hasta: hoy, cajaId: "" };
    // La caja abierta, desde que abrió; cerrada, su último cierre.
    if (session)
      return { desde: dia(session.openedAt), hasta: hoy, cajaId: registerId };
    return lastClosure?.closedAt && lastClosure.cashRegisterId === registerId
      ? {
          desde: dia(lastClosure.openedAt),
          hasta: dia(lastClosure.closedAt),
          cajaId: registerId,
        }
      : { desde: hoy, hasta: hoy, cajaId: registerId };
  };
  const ownOpenNotice = ownOpenRegisterNotice(openSessions, registers);
  const noPermission = management && !management.canManage && (
    <p className="mt-3 text-xs text-slate-500">
      No tenés permiso para abrir ni cerrar cajas.
    </p>
  );
  return (
    <div className={active ? "cash-workspace" : "hidden"}>
      {active &&
        toolbarTarget &&
        createPortal(
          <>
            {(gestionVisible?.registers ?? registers).length > 0 && (
              <button
                type="button"
                aria-label="Imprimir"
                onClick={() => setImprimiendo(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-teal-800"
              >
                <Printer size={15} aria-hidden />
                <span className="hidden sm:inline">Imprimir</span>
              </button>
            )}
            {management?.canManage && (
              <RegisterManager
                branchName={branchName}
                token={token}
                organizationId={organizationId}
                branchId={branchId}
                registers={management.registers}
                done={() => void done()}
                abrirAhora={pedirCaja}
              />
            )}
          </>,
          toolbarTarget,
        )}
      {active && imprimiendo && (
        <ImprimirCajaDialog
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          branchName={branchName ?? ""}
          cajas={gestionVisible?.registers ?? registers}
          inicial={paraImprimir()}
          onClose={() => setImprimiendo(false)}
        />
      )}
      <CashStatusBar
        session={session}
        leida={Boolean(leida) || registers.length > 0}
        registerName={register?.name}
        responsibleName={register?.responsibleName}
        pending={cobrosVisibles && pendingCollectionsSummary(cobrosVisibles)}
        onPending={() => setPendingOpen(true)}
        registerPicker={
          registers.length > 1 ? (
            <CashRegisterPicker
              registers={registers}
              openSessions={openSessions}
              value={registerId}
              onChange={chooseRegister}
              disabled={cashBusy}
            />
          ) : undefined
        }
      />
      <nav aria-label="Secciones de caja" className="cash-tabs">
        {(
          [
            ["session", "Sesión"],
            ["history", "Historial"],
            ["all", "Todas las cajas"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => setTab(value)}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === "all" ? (
        <CashOrganizationRegisters
          token={token}
          organizationId={organizationId}
          refreshKey={openSessions}
        />
      ) : tab === "history" ? (
        <CashHistory
          closures={closures}
          onReintentar={
            cierresSinRespuesta.fallo
              ? cierresSinRespuesta.reintentar
              : undefined
          }
          registers={management?.registers ?? registers}
          from={range.from}
          to={range.to}
          registerId={historyRegisterId}
          archived={archived}
          canArchive={Boolean(management?.canArchive)}
          rangeInvalid={rangeInvalid}
          onFrom={(from) => setRange((value) => ({ ...value, from }))}
          onTo={(to) => setRange((value) => ({ ...value, to }))}
          onRegister={setHistoryRegisterId}
          onArchived={(value) => {
            setClosures(undefined);
            setArchived(value);
          }}
          onView={setClosureDetailId}
          actions={(closure) =>
            management?.canArchive && (
              <ClosureVisibility
                key={`${closure.id}-${archived}`}
                token={token}
                organizationId={organizationId}
                branchId={branchId}
                id={closure.id}
                label={`${closure.cashRegisterName} · ${new Date(closure.closedAt!).toLocaleString("es-AR", { hourCycle: "h23" })}`}
                archived={archived}
                done={() => {
                  void loadClosures().catch((cause: unknown) =>
                    error(
                      fallback(cause, "No se pudieron actualizar los cierres."),
                    ),
                  );
                }}
              />
            )
          }
        />
      ) : !leida && !registers.length && !session ? (
        <section className="cash-card grid min-h-72 place-items-center px-6 py-16 text-center text-sm text-slate-500">
          {leida === false ? (
            <SinRespuesta onReintentar={() => void done()} />
          ) : (
            <Espera>Consultando las cajas…</Espera>
          )}
        </section>
      ) : !registers.length && !session ? (
        // Sin cajas no hay nada que abrir: en vez del hueco y de Abrir caja,
        // cómo crear la primera (SISTEMA-160).
        <section className="cash-card grid place-items-center px-6 py-16 text-center">
          <span className="grid size-16 place-items-center rounded-2xl bg-marca-970 text-marca-535">
            <CashRegisterIcon size={30} />
          </span>
          <h2 className="mt-5 text-lg font-semibold text-slate-900">
            {gestionVisible?.registers.some((r) => !r.active)
              ? "No hay cajas habilitadas en esta sucursal"
              : "Todavía no hay cajas en esta sucursal"}
          </h2>
          <p className="mt-2 max-w-md text-sm text-slate-500">
            Con una caja abrís la sesión del día, cobrás en efectivo y hacés el
            arqueo al cerrar.
          </p>
          {!gestionVisible ? (
            // Todavía no se sabe qué puede hacer: se guarda el lugar.
            <span aria-hidden className="mt-6 h-11" />
          ) : gestionVisible.canManage ? (
            <button
              type="button"
              onClick={() => setPedirCaja((n) => n + 1)}
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <CashRegisterIcon size={18} />
              {gestionVisible.registers.some((r) => !r.active)
                ? "Crear o restaurar una caja"
                : "Crear caja"}
            </button>
          ) : (
            <p className="mt-6 text-sm text-slate-600">
              Pedile a quien administra la empresa que cree una.
            </p>
          )}
        </section>
      ) : (
        <div className={`cash-session ${session ? "" : "is-closed"}`}>
          {session ? (
            <CashMetrics session={session} />
          ) : active && registerId ? (
            <CashLatestClosure
              key={`${organizationId}:${branchId}:${registerId}`}
              token={token}
              organizationId={organizationId}
              branchId={branchId}
              registerId={registerId}
              refreshKey={closures}
              onView={setClosureDetailId}
              ultimo={ultimoCierre}
              onUltimo={setUltimoCierre}
              cierreLocal={cierreLocal}
            />
          ) : (
            <div className="cash-metrics" />
          )}
          <CashTimeline
            key={session?.id ?? "closed"}
            session={session}
            recent={
              recent?.registerId === registerId
                ? recent
                : registerId
                  ? {}
                  : undefined
            }
          />
          {session &&
          gestionVisible?.canManage &&
          gestionVisible.canMove !== false &&
          reglasVisibles?.allowManualMovements !== false ? (
            <form
              onSubmit={(event) => void movement(event)}
              className="cash-card cash-manual"
            >
              <div className="cash-card-heading">
                <span className="cash-icon bg-slate-50 text-slate-500">
                  <ArrowLeftRight size={20} />
                </span>
                <h2>Movimiento manual</h2>
              </div>
              <div
                className="cash-movement-toggle"
                role="group"
                aria-label="Tipo de movimiento"
              >
                <button
                  type="button"
                  aria-pressed={movementType === "IN"}
                  onClick={() => setMovementType("IN")}
                >
                  ↑ Ingreso
                </button>
                <button
                  type="button"
                  aria-pressed={movementType === "OUT"}
                  onClick={() => setMovementType("OUT")}
                >
                  ↓ Egreso
                </button>
              </div>
              <MoneyInput
                label="Importe"
                value={movementAmount}
                onChange={setMovementAmount}
              />
              <label className="mt-4 block text-sm">
                Motivo
                <input
                  required={rules?.requireMovementReason !== false}
                  maxLength={300}
                  value={movementReason}
                  onChange={(event) => setMovementReason(event.target.value)}
                  className="mt-1 h-10 w-full border px-3"
                />
              </label>
              <button
                disabled={cashBusy || !management || !rules}
                className="mt-5 w-full bg-teal-700 py-2 text-sm text-white disabled:opacity-50"
              >
                {cashBusy
                  ? "Guardando…"
                  : movementType === "IN"
                    ? "Registrar ingreso"
                    : "Registrar egreso"}
              </button>
            </form>
          ) : session ? (
            <section className="cash-card cash-manual">
              <div className="cash-card-heading">
                <span className="cash-icon">
                  <ArrowLeftRight size={20} />
                </span>
                <h2>Movimiento manual</h2>
              </div>
              <p className="py-8 text-sm text-slate-500">
                {!gestionVisible ? (
                  <Espera>Consultando permisos de caja…</Espera>
                ) : reglasVisibles?.allowManualMovements === false ? (
                  "Los movimientos manuales están deshabilitados en esta sucursal."
                ) : (
                  "No tenés permiso para registrar movimientos de caja."
                )}
              </p>
            </section>
          ) : null}
          <section className="cash-card cash-close">
            <div className="cash-card-heading">
              <span className="cash-icon bg-amber-50 text-amber-600">
                <CashRegisterIcon size={20} />
              </span>
              <h2>{session ? "Cerrar caja" : "Abrir caja"}</h2>
            </div>
            {session ? (
              <CashCloseForm
                key={session.id}
                session={session}
                token={token}
                organizationId={organizationId}
                branchId={branchId}
                disabled={!gestionVisible?.canManage || cashBusy}
                consultando={!management}
                ventasSinEnviar={ventasSinEnviar}
                sinConexion={sinConexion}
                pendingCollections={
                  pendingRows?.filter(
                    (row) => row.destinationRegisterId === registerId,
                  ).length
                }
                onRejected={() => void done()}
                onClosed={async () => {
                  onRegisterChange(registerId);
                  void loadClosures().catch(() =>
                    error(
                      "El cierre se guardó, pero no se pudo actualizar el historial.",
                    ),
                  );
                  // El cierre nuevo llega antes de sacar la caja abierta: la
                  // tarjeta no pasa por «Consultando último cierre…».
                  if (!sinConexion)
                    await getLatestCashClosure(
                      token,
                      organizationId,
                      branchId,
                      registerId,
                    )
                      .then((closure) =>
                        setUltimoCierre({ registerId, closure }),
                      )
                      .catch(() => {});
                  await done();
                }}
              />
            ) : (
              <form onSubmit={(event) => void open(event)}>
                {reglasVisibles?.askOpeningAmount !== false && (
                  <>
                    <MoneyInput
                      label="Fondo inicial"
                      value={opening}
                      onChange={setOpening}
                    />
                    {lastCounted && lastCounted !== "0" && (
                      <CashOpeningSuggestion
                        amountMinor={lastCounted}
                        onUse={() =>
                          setOpening(
                            formatAmountTyping(lotCostInput(lastCounted)),
                          )
                        }
                      />
                    )}
                  </>
                )}
                <button
                  disabled={
                    cashBusy || !management?.canManage || Boolean(ownOpenNotice)
                  }
                  className="mt-5 w-full bg-teal-700 py-2 text-sm text-white disabled:opacity-50"
                >
                  {register ? `Abrir ${register.name}` : "Abrir caja"}
                </button>
                {ownOpenNotice && (
                  <p className="mt-3 text-xs text-amber-800">{ownOpenNotice}</p>
                )}
              </form>
            )}
            {noPermission}
          </section>
        </div>
      )}
      <CashPendingCollections
        token={token}
        organizationId={organizationId}
        branchId={branchId}
        registers={registers}
        canManage={Boolean(management?.canManage)}
        registerId={registerId}
        open={pendingOpen && active}
        onClose={() => setPendingOpen(false)}
        onAssigned={() => {
          loadPending();
          void done();
        }}
      />
      {active && closureDetailId && (
        <CashClosureDetail
          key={closureDetailId}
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          id={closureDetailId}
          onClose={() => setClosureDetailId(undefined)}
        />
      )}
    </div>
  );
}
