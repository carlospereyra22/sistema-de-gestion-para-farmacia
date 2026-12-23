import { useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Banknote,
  CreditCard,
  Landmark,
  Save,
  Scale,
  X,
} from "lucide-react";
import { Boton } from "../boton";
import { MoneyInput } from "../money-input";
import { ProductFilterSelect } from "../product-filter-select";
import { SearchableSaleSelect } from "../searchable-sale-select";
import { SelectorFecha } from "../selector-fecha";
import {
  aCentavos,
  aTextoDeImporte,
  fechaYHora,
  hoyArgentina,
  NOMBRE_ROL,
  NOMBRE_TIPO_CUENTA,
  pesos,
} from "../lib/finanzas";
import {
  crearCuenta,
  editarCuenta,
  FinanzasError,
  registrarOperacion,
  registrarRetiro,
  type AlcanceFinanzas,
  type CierreDeCaja,
  type CuentaContable,
  type CuentaTesoreria,
  type Rol,
  type TipoCuenta,
  type TipoOperacion,
} from "./api";
import { Ayuda } from "../ayuda";
import { Aviso, campo, ConAyuda, Dialogo } from "./piezas";

/** Diálogos de Tesorería (SISTEMA-151). */

/** Una solicitud por intento: si el servidor la rechazó, la próxima es otra. */
function useSolicitud() {
  const id = useRef(crypto.randomUUID());
  return {
    actual: () => id.current,
    renovar: () => {
      id.current = crypto.randomUUID();
    },
  };
}

const mensaje = (error: unknown) =>
  error instanceof Error ? error.message : "No se pudo completar la operación.";

const rechazada = (error: unknown) =>
  error instanceof FinanzasError && error.status >= 400 && error.status < 500;

function Etiqueta({
  texto,
  ayuda,
  children,
}: {
  texto: string;
  ayuda?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="text-sm text-slate-500">
      <p className="mb-1 flex items-center gap-1">
        {texto}
        {ayuda && <Ayuda titulo={texto}>{ayuda}</Ayuda>}
      </p>
      {children}
    </div>
  );
}

const opcionesDeCuentas = (cuentas: readonly CuentaTesoreria[]) =>
  cuentas.map((cuenta) => ({
    value: cuenta.id,
    label: `${cuenta.nombre} · ${pesos(cuenta.saldoMinor)}`,
  }));

const opcionesContables = (plan: readonly CuentaContable[] | null) =>
  (plan ?? [])
    .filter((cuenta) => cuenta.imputable && cuenta.activa)
    .map((cuenta) => ({
      value: cuenta.id,
      label: `${cuenta.codigo} · ${cuenta.nombre}`,
    }));

// --- Cuenta nueva o editada ---

export function DialogoCuenta({
  alcance,
  cuenta,
  plan,
  onClose,
  onListo,
}: {
  alcance: AlcanceFinanzas;
  /** Sin cuenta: alta. */
  cuenta?: CuentaTesoreria;
  plan: CuentaContable[] | null;
  onClose: () => void;
  onListo: (mensaje: string) => Promise<void> | void;
}) {
  const [tipo, setTipo] = useState<TipoCuenta>(cuenta?.tipo ?? "BANCO");
  const [nombre, setNombre] = useState(cuenta?.nombre ?? "");
  const [detalle, setDetalle] = useState(cuenta?.detalle ?? "");
  const [rol, setRol] = useState<string>(cuenta?.rol ?? "");
  const [contable, setContable] = useState(cuenta?.cuentaContableId ?? "");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const esCaja = cuenta?.tipo === "CAJA";
  const guardar = async () => {
    if (nombre.trim().length < 2) {
      setError("Escribí el nombre de la cuenta.");
      return;
    }
    setOcupado(true);
    setError("");
    try {
      if (!cuenta) {
        await crearCuenta(alcance, {
          tipo,
          nombre: nombre.trim(),
          detalle: detalle.trim() || undefined,
        });
        await onListo(`Cuenta ${nombre.trim()} creada.`);
      } else {
        await editarCuenta(alcance, cuenta.id, {
          nombre: nombre.trim(),
          detalle: detalle.trim() || null,
          ...(rol && rol !== cuenta.rol ? { rol: rol as Rol } : {}),
          ...(contable !== (cuenta.cuentaContableId ?? "")
            ? { cuentaContableId: contable || null }
            : {}),
        });
        await onListo(`Cuenta ${nombre.trim()} actualizada.`);
      }
    } catch (causa) {
      setError(mensaje(causa));
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Dialogo
      titulo={cuenta ? "Editar cuenta" : "Nueva cuenta"}
      icono={<Landmark size={18} />}
      onClose={onClose}
      pie={
        <>
          <Boton icono={<X size={15} />} tecla="Esc" onClick={onClose}>
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Save size={15} />}
            disabled={ocupado}
            onClick={() => void guardar()}
          >
            {ocupado ? "Guardando…" : "Guardar cuenta"}
          </Boton>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {!cuenta && (
          <Etiqueta
            texto="Tipo"
            ayuda="Caja es efectivo; banco, una cuenta bancaria; billetera, Mercado Pago u otra virtual; tarjetas, lo cobrado con tarjeta que todavía no te depositaron."
          >
            <ProductFilterSelect
              compact
              label="Tipo de cuenta"
              icon={null}
              value={tipo}
              options={(
                ["BANCO", "BILLETERA", "TARJETAS", "OTRA"] as const
              ).map((valor) => ({
                value: valor,
                label: NOMBRE_TIPO_CUENTA[valor]!,
              }))}
              onChange={(valor) => setTipo(valor as TipoCuenta)}
            />
          </Etiqueta>
        )}
        <label className="text-sm text-slate-500">
          Nombre
          <input
            className={`${campo} mt-1`}
            maxLength={80}
            value={nombre}
            placeholder="Ej. Banco Nación, Caja fuerte"
            onChange={(evento) => setNombre(evento.target.value)}
          />
        </label>
        <label className="text-sm text-slate-500 sm:col-span-2">
          Detalle (opcional)
          <input
            className={`${campo} mt-1`}
            maxLength={160}
            value={detalle}
            placeholder="CBU, alias o número de cuenta"
            onChange={(evento) => setDetalle(evento.target.value)}
          />
        </label>
        {cuenta && !esCaja && (
          <Etiqueta
            texto="Recibe por defecto"
            ayuda="Los cobros con ese medio (transferencia, tarjeta, Mercado Pago) se anotan solos en esta cuenta."
          >
            <ProductFilterSelect
              compact
              label="Medio que recibe por defecto"
              icon={null}
              value={rol}
              options={[
                {
                  value: cuenta.rol ?? "",
                  label: cuenta.rol
                    ? NOMBRE_ROL[cuenta.rol]!
                    : "Nada por defecto",
                },
                ...Object.entries(NOMBRE_ROL)
                  .filter(([valor]) => valor !== cuenta.rol)
                  .map(([value, label]) => ({ value, label })),
              ]}
              onChange={setRol}
            />
          </Etiqueta>
        )}
        {cuenta && plan && (
          <Etiqueta
            texto="Cuenta contable"
            ayuda="La cuenta del plan donde se registra esta plata en Contabilidad. Si no elegís, se usa la que corresponde al tipo."
          >
            <SearchableSaleSelect
              compact
              floatingOptions
              label="Cuenta contable"
              placeholder="La de su tipo"
              value={contable}
              options={[
                { value: "", label: "La de su tipo (por defecto)" },
                ...plan
                  .filter(
                    (item) =>
                      item.imputable && item.activa && item.tipo === "ACTIVO",
                  )
                  .map((item) => ({
                    value: item.id,
                    label: `${item.codigo} · ${item.nombre}`,
                  })),
              ]}
              onChange={setContable}
            />
          </Etiqueta>
        )}
      </div>
      {cuenta && !esCaja && rol && rol !== cuenta.rol && (
        <div className="mt-3">
          <Aviso tono="atencion">
            Desde ahora, {NOMBRE_ROL[rol]?.toLowerCase()} entran en esta cuenta.
            Lo ya registrado queda en la cuenta donde entró.
          </Aviso>
        </div>
      )}
      {esCaja && (
        <div className="mt-3">
          <Aviso tono="info">
            Es la cuenta de una caja de Caja: recibe el efectivo de esa caja.
          </Aviso>
        </div>
      )}
      {error && (
        <div className="mt-3">
          <Aviso>{error}</Aviso>
        </div>
      )}
    </Dialogo>
  );
}

// --- Movimientos, transferencias, ajustes, saldo inicial y liquidaciones ---

const TITULOS: Record<TipoOperacion, string> = {
  INGRESO: "Nuevo movimiento",
  EGRESO: "Nuevo movimiento",
  TRANSFERENCIA: "Transferir",
  AJUSTE: "Ajustar saldo",
  SALDO_INICIAL: "Saldo inicial",
  LIQUIDACION: "Acreditar liquidación de tarjetas",
};

export function DialogoOperacion({
  alcance,
  tipo: tipoInicial,
  cuentas,
  cuentaId: cuentaInicial,
  plan,
  onClose,
  onListo,
}: {
  alcance: AlcanceFinanzas;
  tipo: TipoOperacion;
  cuentas: CuentaTesoreria[];
  cuentaId?: string;
  plan: CuentaContable[] | null;
  onClose: () => void;
  onListo: (mensaje: string) => Promise<void> | void;
}) {
  const activas = cuentas.filter((cuenta) => cuenta.activa);
  const [tipo, setTipo] = useState<TipoOperacion>(tipoInicial);
  const [cuentaId, setCuentaId] = useState(
    cuentaInicial ??
      (tipoInicial === "LIQUIDACION"
        ? activas.find((cuenta) => cuenta.tipo === "TARJETAS")?.id
        : undefined) ??
      activas[0]?.id ??
      "",
  );
  const [destinoId, setDestinoId] = useState(
    tipoInicial === "LIQUIDACION"
      ? (activas.find((cuenta) => cuenta.rol === "TRANSFERENCIA")?.id ?? "")
      : "",
  );
  const [importe, setImporte] = useState("");
  const [comision, setComision] = useState("");
  const [retenciones, setRetenciones] = useState("");
  const [negativo, setNegativo] = useState(false);
  const [fecha, setFecha] = useState(hoyArgentina());
  const [descripcion, setDescripcion] = useState(
    tipoInicial === "SALDO_INICIAL"
      ? "Saldo inicial"
      : tipoInicial === "LIQUIDACION"
        ? "Liquidación de tarjetas"
        : "",
  );
  const [contraparte, setContraparte] = useState("");
  const [contable, setContable] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const solicitud = useSolicitud();
  const cuenta = activas.find((item) => item.id === cuentaId);
  const destino = activas.find((item) => item.id === destinoId);
  const conFecha =
    tipo !== "SALDO_INICIAL" &&
    cuenta?.tipo !== "CAJA" &&
    destino?.tipo !== "CAJA";
  const importeMinor = aCentavos(importe);
  const neto = useMemo(() => {
    if (tipo !== "LIQUIDACION" || !importeMinor) return null;
    return (
      BigInt(importeMinor) -
      BigInt(aCentavos(comision) || "0") -
      BigInt(aCentavos(retenciones) || "0")
    );
  }, [tipo, importeMinor, comision, retenciones]);

  const problema = (): string => {
    if (!cuenta) return "Elegí la cuenta.";
    if (tipo === "TRANSFERENCIA" || tipo === "LIQUIDACION") {
      if (!destino) return "Elegí la cuenta de destino.";
      if (destino.id === cuenta.id)
        return "El origen y el destino tienen que ser distintos.";
    }
    if (tipo === "LIQUIDACION" && neto !== null && neto <= 0n)
      return "La comisión y las retenciones no pueden superar el total.";
    if (
      tipo !== "AJUSTE" &&
      tipo !== "SALDO_INICIAL" &&
      (!importeMinor || importeMinor === "0")
    )
      return "Ingresá el importe.";
    if ((tipo === "AJUSTE" || tipo === "SALDO_INICIAL") && !importeMinor)
      return "Ingresá el saldo.";
    if (descripcion.trim().length < 3) return "Escribí una descripción.";
    return "";
  };

  const guardar = async () => {
    const motivo = problema();
    setError(motivo);
    if (motivo || !cuenta) return;
    const saldo = `${negativo && importeMinor !== "0" ? "-" : ""}${importeMinor}`;
    setOcupado(true);
    try {
      await registrarOperacion(alcance, {
        requestId: solicitud.actual(),
        tipo,
        cuentaId: cuenta.id,
        ...(tipo === "TRANSFERENCIA" || tipo === "LIQUIDACION"
          ? { cuentaDestinoId: destinoId }
          : {}),
        ...(tipo === "AJUSTE"
          ? { saldoMinor: saldo, saldoEsperadoMinor: cuenta.saldoMinor }
          : tipo === "SALDO_INICIAL"
            ? { saldoMinor: saldo }
            : { importeMinor }),
        ...(tipo === "LIQUIDACION"
          ? {
              comisionMinor: aCentavos(comision) || "0",
              retencionesMinor: aCentavos(retenciones) || "0",
            }
          : {}),
        ...(conFecha && fecha !== hoyArgentina() ? { fecha } : {}),
        descripcion: descripcion.trim(),
        ...(contraparte.trim() ? { contraparte: contraparte.trim() } : {}),
        ...(contable ? { cuentaContableId: contable } : {}),
      });
      solicitud.renovar();
      await onListo(
        tipo === "TRANSFERENCIA"
          ? `Transferencia de ${pesos(importeMinor)} registrada.`
          : tipo === "LIQUIDACION"
            ? "Liquidación acreditada."
            : tipo === "AJUSTE"
              ? `Saldo de ${cuenta.nombre} ajustado.`
              : tipo === "SALDO_INICIAL"
                ? `Saldo inicial de ${cuenta.nombre} cargado.`
                : "Movimiento registrado.",
      );
    } catch (causa) {
      if (rechazada(causa)) solicitud.renovar();
      setError(mensaje(causa));
    } finally {
      setOcupado(false);
    }
  };

  const esMovimiento = tipo === "INGRESO" || tipo === "EGRESO";
  const conContrapartida = esMovimiento || tipo === "AJUSTE";
  return (
    <Dialogo
      titulo={TITULOS[tipo]}
      icono={
        tipo === "TRANSFERENCIA" ? (
          <ArrowLeftRight size={18} />
        ) : tipo === "AJUSTE" || tipo === "SALDO_INICIAL" ? (
          <Scale size={18} />
        ) : tipo === "LIQUIDACION" ? (
          <CreditCard size={18} />
        ) : (
          <Banknote size={18} />
        )
      }
      onClose={() => !ocupado && onClose()}
      pie={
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
            variante="primario"
            icono={<Save size={15} />}
            disabled={ocupado}
            onClick={() => void guardar()}
          >
            {ocupado ? "Registrando…" : "Registrar"}
          </Boton>
        </>
      }
    >
      {esMovimiento && (
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          {(["INGRESO", "EGRESO"] as const).map((opcion) => (
            <button
              key={opcion}
              type="button"
              aria-pressed={tipo === opcion}
              onClick={() => setTipo(opcion)}
              className={`h-9 rounded-lg ${
                tipo === opcion
                  ? opcion === "INGRESO"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "bg-white text-rose-700 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              <span className="text-sm font-semibold">
                {opcion === "INGRESO" ? "Entra plata" : "Sale plata"}
              </span>
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Etiqueta
          texto={
            tipo === "TRANSFERENCIA" || tipo === "LIQUIDACION"
              ? "Desde"
              : "Cuenta"
          }
        >
          <ProductFilterSelect
            compact
            label="Cuenta"
            icon={null}
            value={cuentaId}
            disabled={
              Boolean(cuentaInicial) &&
              (tipo === "AJUSTE" || tipo === "SALDO_INICIAL")
            }
            options={opcionesDeCuentas(
              tipo === "LIQUIDACION"
                ? activas.filter((item) => item.tipo === "TARJETAS")
                : activas,
            )}
            onChange={setCuentaId}
          />
        </Etiqueta>
        {(tipo === "TRANSFERENCIA" || tipo === "LIQUIDACION") && (
          <Etiqueta texto="Hacia" ayuda="La cuenta que recibe la plata.">
            <ProductFilterSelect
              compact
              label="Cuenta de destino"
              icon={null}
              value={destinoId}
              options={[
                { value: "", label: "Elegí la cuenta…" },
                ...opcionesDeCuentas(
                  activas.filter(
                    (item) =>
                      item.id !== cuentaId &&
                      (tipo !== "LIQUIDACION" || item.tipo !== "CAJA"),
                  ),
                ),
              ]}
              onChange={setDestinoId}
            />
          </Etiqueta>
        )}
        {tipo === "AJUSTE" && cuenta && (
          <div className="text-sm text-slate-500">
            <p className="mb-1 flex items-center gap-1">
              Saldo en el sistema
              <Ayuda titulo="Saldo en el sistema">
                Lo que la gestión calcula que hay. El ajuste registra la
                diferencia con el saldo real.
              </Ayuda>
            </p>
            <p className="flex h-10 items-center rounded-lg bg-slate-50 px-3 font-semibold tabular-nums text-slate-800">
              {pesos(cuenta.saldoMinor)}
            </p>
          </div>
        )}
        <MoneyInput
          label={
            tipo === "AJUSTE" ? (
              <ConAyuda
                titulo="Saldo real"
                ayuda="Lo que realmente hay, por ejemplo según el resumen del banco."
              >
                Saldo real
              </ConAyuda>
            ) : tipo === "SALDO_INICIAL" ? (
              <ConAyuda
                titulo="Saldo inicial"
                ayuda="Lo que había en la cuenta el día que empezaste a usar Tesorería."
              >
                Saldo inicial
              </ConAyuda>
            ) : tipo === "LIQUIDACION" ? (
              <ConAyuda
                titulo="Total liquidado"
                ayuda="El total de ventas con tarjeta que incluye esta liquidación, antes de descuentos."
              >
                Total liquidado
              </ConAyuda>
            ) : (
              "Importe"
            )
          }
          labelClassName="text-sm text-slate-500 [&_input]:font-semibold"
          value={importe}
          onChange={setImporte}
        />
        {tipo === "LIQUIDACION" && (
          <>
            <MoneyInput
              label={
                <ConAyuda
                  titulo="Comisión y cargos"
                  ayuda="Lo que cobra la tarjeta o el procesador por la liquidación. Va a gastos."
                >
                  Comisión y cargos
                </ConAyuda>
              }
              labelClassName="text-sm text-slate-500"
              required={false}
              value={comision}
              onChange={setComision}
            />
            <MoneyInput
              label={
                <ConAyuda
                  titulo="Retenciones e impuestos"
                  ayuda="IVA, ganancias o ingresos brutos que te retienen en la liquidación. Se pueden descontar de los impuestos a pagar."
                >
                  Retenciones e impuestos
                </ConAyuda>
              }
              labelClassName="text-sm text-slate-500"
              required={false}
              value={retenciones}
              onChange={setRetenciones}
            />
            <div className="text-sm text-slate-500">
              <p className="mb-1 flex items-center gap-1">
                Llega al banco
                <Ayuda titulo="Llega al banco">
                  Total liquidado menos comisión y retenciones: lo que te
                  depositan.
                </Ayuda>
              </p>
              <p className="flex h-10 items-center rounded-lg bg-emerald-50 px-3 font-semibold tabular-nums text-emerald-800">
                {neto === null ? "—" : pesos(neto)}
              </p>
            </div>
          </>
        )}
        {conFecha && (
          <div className="text-sm text-slate-500">
            <p className="mb-1">Fecha</p>
            <SelectorFecha
              compact
              label="Fecha del movimiento"
              value={fecha}
              max={hoyArgentina()}
              permitirVacio={false}
              onChange={setFecha}
            />
          </div>
        )}
        <label className="text-sm text-slate-500 sm:col-span-2">
          {tipo === "AJUSTE" ? "Motivo del ajuste" : "Descripción"}
          <input
            className={`${campo} mt-1`}
            maxLength={300}
            value={descripcion}
            placeholder={
              esMovimiento
                ? "Ej. Pago de luz, aporte del dueño"
                : tipo === "TRANSFERENCIA"
                  ? "Ej. Depósito del efectivo"
                  : tipo === "LIQUIDACION"
                    ? "Ej. Liquidación Visa del 10/12"
                    : "Ej. Diferencia con el extracto"
            }
            onChange={(evento) => setDescripcion(evento.target.value)}
          />
        </label>
        {(esMovimiento || tipo === "LIQUIDACION") && (
          <label className="text-sm text-slate-500">
            {tipo === "LIQUIDACION"
              ? "Tarjeta o procesador"
              : "Contraparte (opcional)"}
            <input
              className={`${campo} mt-1`}
              maxLength={160}
              value={contraparte}
              placeholder={
                tipo === "LIQUIDACION"
                  ? "Ej. Visa, Payway"
                  : "Ej. Edenor, el dueño"
              }
              onChange={(evento) => setContraparte(evento.target.value)}
            />
          </label>
        )}
        {conContrapartida && plan && (
          <Etiqueta
            texto="Cuenta contable (opcional)"
            ayuda="De qué es el movimiento en Contabilidad: por ejemplo Luz, Alquiler o Aporte del dueño. Si la dejás, se usa la de siempre."
          >
            <SearchableSaleSelect
              compact
              floatingOptions
              label="Cuenta contable de la contrapartida"
              placeholder={
                tipo === "INGRESO"
                  ? "Otros ingresos"
                  : tipo === "EGRESO"
                    ? "Gastos generales"
                    : "Diferencias de caja"
              }
              value={contable}
              options={[
                { value: "", label: "La de siempre" },
                ...opcionesContables(plan),
              ]}
              onChange={setContable}
            />
          </Etiqueta>
        )}
        {(tipo === "AJUSTE" || tipo === "SALDO_INICIAL") && (
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={negativo}
              onChange={(evento) => setNegativo(evento.target.checked)}
              className="size-4 accent-teal-700"
            />
            Saldo negativo (descubierto)
          </label>
        )}
      </div>
      <div className="mt-3 space-y-2">
        {(cuenta?.tipo === "CAJA" || destino?.tipo === "CAJA") &&
          (tipo === "TRANSFERENCIA" || esMovimiento) && (
            <Aviso tono="info">
              El efectivo de una caja se mueve en su sesión abierta y lo ve el
              cierre de Caja. Lo que se saca al cerrar va como Retiro en Cierres
              de caja.
            </Aviso>
          )}
        {tipo === "AJUSTE" && cuenta && importeMinor && (
          <Aviso tono="atencion">
            Se registra una diferencia de{" "}
            {pesos(
              BigInt(`${negativo ? "-" : ""}${importeMinor}`) -
                BigInt(cuenta.saldoMinor),
            )}
            .
          </Aviso>
        )}
        {(tipo === "EGRESO" ||
          tipo === "TRANSFERENCIA" ||
          tipo === "LIQUIDACION") &&
          cuenta &&
          cuenta.tipo !== "CAJA" &&
          importeMinor &&
          BigInt(importeMinor) > BigInt(cuenta.saldoMinor) && (
            <Aviso
              tono={cuenta.tipo === "BANCO" ? "atencion" : "error"}
              titulo={
                cuenta.tipo === "BANCO"
                  ? "El banco queda en descubierto"
                  : "No alcanza el saldo"
              }
            >
              {cuenta.nombre} tiene {pesos(cuenta.saldoMinor)} y sale{" "}
              {pesos(importeMinor)}.{" "}
              {cuenta.tipo === "BANCO"
                ? "Revisá el importe: si es correcto, se registra igual."
                : "Revisá el importe o, si la cuenta ya tenía plata antes de usar Tesorería, cargá su saldo inicial."}
            </Aviso>
          )}
        {tipo === "SALDO_INICIAL" && (
          <Aviso tono="info">
            Es lo que tenía la cuenta cuando empezó Tesorería. Se carga una sola
            vez; después se corrige con Ajustar.
          </Aviso>
        )}
        {error && <Aviso>{error}</Aviso>}
      </div>
    </Dialogo>
  );
}

// --- Retiro de un cierre ---

export function DialogoRetiro({
  alcance,
  cierre,
  cuentas,
  onClose,
  onListo,
}: {
  alcance: AlcanceFinanzas;
  cierre: CierreDeCaja;
  cuentas: CuentaTesoreria[];
  onClose: () => void;
  onListo: (mensaje: string) => Promise<void> | void;
}) {
  const destinos = cuentas.filter(
    (cuenta) => cuenta.activa && cuenta.tipo !== "CAJA",
  );
  const [destinoId, setDestinoId] = useState(
    destinos.find((cuenta) => cuenta.rol === "TRANSFERENCIA")?.id ??
      destinos[0]?.id ??
      "",
  );
  const [importe, setImporte] = useState(
    cierre.contadoMinor ? aTextoDeImporte(cierre.contadoMinor) : "",
  );
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const solicitud = useSolicitud();
  const guardar = async () => {
    const importeMinor = aCentavos(importe);
    if (!importeMinor || importeMinor === "0") {
      setError("Ingresá cuánto se retiró.");
      return;
    }
    if (!destinoId) {
      setError("Elegí adónde fue la plata.");
      return;
    }
    setOcupado(true);
    setError("");
    try {
      await registrarRetiro(alcance, cierre.id, {
        requestId: solicitud.actual(),
        cuentaDestinoId: destinoId,
        importeMinor,
      });
      await onListo(`Retiro de ${pesos(importeMinor)} registrado.`);
    } catch (causa) {
      if (rechazada(causa)) solicitud.renovar();
      setError(mensaje(causa));
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Dialogo
      titulo="Registrar retiro"
      icono={<Banknote size={18} />}
      ancho="sm"
      onClose={() => !ocupado && onClose()}
      pie={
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
            variante="primario"
            icono={<Save size={15} />}
            disabled={ocupado}
            onClick={() => void guardar()}
          >
            {ocupado ? "Registrando…" : "Registrar retiro"}
          </Boton>
        </>
      }
    >
      <div className="mb-4 rounded-xl bg-slate-50 p-3 text-sm">
        <p className="font-semibold text-slate-800">{cierre.caja}</p>
        <p className="mt-0.5 text-slate-500">
          Cerrada el {fechaYHora(cierre.cerradaAt)} · Contado{" "}
          {pesos(cierre.contadoMinor)}
        </p>
      </div>
      <div className="grid gap-3">
        <MoneyInput
          label="Importe retirado"
          labelClassName="text-sm text-slate-500 [&_input]:font-semibold"
          value={importe}
          onChange={setImporte}
        />
        <Etiqueta
          texto="Adónde fue"
          ayuda="La cuenta donde quedó la plata retirada: el banco, una caja fuerte u otra."
        >
          <ProductFilterSelect
            compact
            label="Cuenta de destino del retiro"
            icon={null}
            value={destinoId}
            options={destinos.map((cuenta) => ({
              value: cuenta.id,
              label: cuenta.nombre,
            }))}
            onChange={setDestinoId}
          />
        </Etiqueta>
        <Aviso tono="info">
          Lo que queda en la caja es el fondo de la próxima apertura.
        </Aviso>
        {error && <Aviso>{error}</Aviso>}
      </div>
    </Dialogo>
  );
}
