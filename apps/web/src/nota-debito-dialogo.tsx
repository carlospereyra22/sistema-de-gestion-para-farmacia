import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { NotaDebito, NotasDebitoVenta } from "@gestion/contracts";
import {
  ALICUOTAS_IVA,
  NOMBRE_DE_ALICUOTA,
  type AlicuotaIva,
} from "@gestion/fiscal";
import {
  Banknote,
  Check,
  CircleCheck,
  FilePlus2,
  Percent,
  Plus,
  Printer,
  Store,
  TriangleAlert,
  X,
} from "lucide-react";
import { Boton } from "./boton";
import { Marca } from "./detalle-piezas";
import { Espera } from "./espera";
import {
  cashSessionLabel,
  preferredCashSessionId,
} from "./lib/active-cash-register";
import {
  crearNotaDebito,
  getCash,
  notasDebitoVenta,
  type Sale,
} from "./lib/api";
import { aCentavos, fechaYHora, pesos } from "./lib/finanzas";
import {
  estadoDeNotaDebito,
  faltaEnNotaDebito,
  medioDeNotaDebito,
  mediosDeNotaDebito,
  tituloDeNotaDebito,
  type MedioDeNotaDebito,
} from "./lib/nota-debito";
import { letraDeLaFactura, numeroDeVenta } from "./lib/numero-venta";
import { useTaparDetalle } from "./lib/tapar-detalle";
import { useUnaVez } from "./lib/una-vez";
import { MoneyInput } from "./money-input";
import { ProductFilterSelect } from "./product-filter-select";
import { field, PayableDialog } from "./supplier-payables/dialog";

type Alcance = {
  token: string;
  organizationId: string;
  branchId: string;
  sale: Sale;
  /** Abre el comprobante de una nota, para verlo, imprimirlo o reenviarlo. */
  onVer: (saleId: string, interna: boolean) => void;
};

/**
 * Botón «Nota de débito» del detalle de una venta (SISTEMA-207): le suma un
 * importe, como un interés o un flete. Con una factura autorizada va a ARCA;
 * con un comprobante interno es interna.
 */
export function NotaDebitoBoton({
  puedeHacer,
  puedeFiar,
  onDone,
  ...alcance
}: Alcance & {
  /** Sin permiso para cobrar conceptos a mano, sólo se ven las que ya tiene. */
  puedeHacer: boolean;
  /** Vender a cuenta corriente. */
  puedeFiar: boolean;
  onDone: () => void;
}) {
  const { sale } = alcance;
  const [abierto, setAbierto] = useState(false);
  const notas = sale.notasDebito ?? 0;
  const factura = sale.fiscalDocuments?.[0] ?? sale.fiscalTrial;
  if (
    sale.status !== "COMPLETED" ||
    sale.notaDeDebitoDe ||
    (!notas &&
      (!puedeHacer ||
        (sale.documentType === "INVOICE" && factura?.status !== "AUTHORIZED")))
  )
    return null;
  return (
    <>
      <Boton
        variante="suave"
        icono={<FilePlus2 size={15} aria-hidden />}
        onClick={() => setAbierto(true)}
      >
        {!notas
          ? "Nota de débito"
          : notas === 1
            ? "Ver nota de débito"
            : `Ver ${notas} notas de débito`}
      </Boton>
      {abierto
        ? createPortal(
            <NotasDeDebito
              {...alcance}
              puedeHacer={puedeHacer}
              puedeFiar={puedeFiar}
              onVer={(saleId, interna) => {
                setAbierto(false);
                alcance.onVer(saleId, interna);
              }}
              onDone={onDone}
              onClose={() => setAbierto(false)}
            />,
            document.body,
          )
        : null}
    </>
  );
}

/** Las que tiene la venta, hacer otra y el resumen de la recién hecha. */
function NotasDeDebito({
  token,
  organizationId,
  branchId,
  sale,
  puedeHacer,
  puedeFiar,
  onVer,
  onDone,
  onClose,
}: Alcance & {
  puedeHacer: boolean;
  puedeFiar: boolean;
  onDone: () => void;
  onClose: () => void;
}) {
  const [datos, setDatos] = useState<NotasDebitoVenta>();
  const [error, setError] = useState("");
  const [haciendo, setHaciendo] = useState(!sale.notasDebito);
  const [hecha, setHecha] = useState<NotaDebito>();
  const { enviando, unaVez } = useUnaVez();
  // Se abre con los datos ya cargados, para que no se vea crecer; si tarda, igual.
  const [tardo, setTardo] = useState(false);
  const lista = tardo || Boolean(datos) || Boolean(error);
  useTaparDetalle(lista);
  useEffect(() => {
    const espera = setTimeout(() => setTardo(true), 400);
    return () => clearTimeout(espera);
  }, []);
  useEffect(() => {
    let vigente = true;
    void notasDebitoVenta(token, organizationId, branchId, sale.id)
      .then((valor) => {
        if (vigente) setDatos(valor);
      })
      .catch((causa: unknown) => {
        if (vigente)
          setError(
            causa instanceof Error
              ? causa.message
              : "No se pudo cargar la venta.",
          );
      });
    return () => {
      vigente = false;
    };
  }, [token, organizationId, branchId, sale.id]);
  if (!lista) return null;

  const cerrar = () => {
    if (!enviando) onClose();
  };
  return (
    <PayableDialog
      title={
        haciendo || hecha
          ? `Nota de débito ${letraDeLaFactura(sale)}`.trim()
          : "Notas de débito"
      }
      icono={<FilePlus2 size={20} />}
      onClose={cerrar}
    >
      <p className="-mt-2 mb-4 text-sm text-slate-500">
        De la {sale.documentType === "INVOICE" ? "" : "venta "}
        {numeroDeVenta(sale).texto} · {pesos(sale.totalMinor)}
        {datos?.tipo === "FACTURA_PRUEBA" ? " · prueba" : ""}
      </p>
      {!datos && !error ? (
        <p role="status" className="min-h-40 text-sm text-slate-500">
          <Espera>Cargando la venta…</Espera>
        </p>
      ) : !datos ? (
        <p
          role="alert"
          className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
        >
          {error}
        </p>
      ) : hecha ? (
        <Hecha nota={hecha} onVer={onVer} onListo={cerrar} />
      ) : haciendo && datos.tipo ? (
        <NotaDebitoFormulario
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          sale={sale}
          datos={datos}
          puedeFiar={puedeFiar}
          enviando={enviando}
          unaVez={unaVez}
          onCancelar={datos.notas.length ? () => setHaciendo(false) : cerrar}
          onHecha={(nuevos, notaId) => {
            setDatos(nuevos);
            setHecha(nuevos.notas.find((nota) => nota.saleId === notaId));
            setHaciendo(false);
            onDone();
          }}
        />
      ) : (
        <>
          {datos.notas.length ? (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {datos.notas.map((nota) => (
                <Renglon
                  key={nota.saleId}
                  nota={nota}
                  onVer={() => onVer(nota.saleId, !nota.fiscal)}
                />
              ))}
            </ul>
          ) : null}
          {datos.motivo && (haciendo || !datos.notas.length) ? (
            <p className="rounded-xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-900">
              {datos.motivo}
            </p>
          ) : null}
          <footer className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            <Boton icono={<X size={15} />} tecla="Esc" onClick={cerrar}>
              Cerrar
            </Boton>
            {puedeHacer && datos.tipo ? (
              <Boton
                variante="primario"
                icono={<Plus size={15} />}
                onClick={() => setHaciendo(true)}
              >
                Hacer otra
              </Boton>
            ) : null}
          </footer>
        </>
      )}
    </PayableDialog>
  );
}

function Renglon({ nota, onVer }: { nota: NotaDebito; onVer: () => void }) {
  const estado = estadoDeNotaDebito(nota);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0 flex-1 basis-52">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-800">
          {tituloDeNotaDebito(nota)}
          <Marca tono={estado.tono}>{estado.texto}</Marca>
        </p>
        <p className="break-words text-sm text-slate-600">{nota.reason}</p>
        <p className="text-xs text-slate-500">
          {fechaYHora(nota.date)} · {medioDeNotaDebito(nota.method)}
        </p>
      </div>
      <p
        className={`text-sm font-semibold tabular-nums ${nota.cancelled ? "text-slate-400 line-through" : "text-slate-900"}`}
      >
        {pesos(nota.totalMinor)}
      </p>
      <Boton icono={<Printer size={15} />} onClick={onVer}>
        Ver / imprimir
      </Boton>
    </li>
  );
}

/** Qué se cobra, cuánto y cómo. Se prueba solo, sin pedirle nada a la API. */
export function NotaDebitoFormulario({
  token,
  organizationId,
  branchId,
  sale,
  datos,
  puedeFiar,
  enviando,
  unaVez,
  onCancelar,
  onHecha,
}: Omit<Alcance, "onVer"> & {
  datos: NotasDebitoVenta;
  puedeFiar: boolean;
  enviando: boolean;
  unaVez: (accion: () => Promise<void>) => Promise<void>;
  onCancelar: () => void;
  onHecha: (datos: NotasDebitoVenta, notaId: string) => void;
}) {
  // Un pedido por intento: si la respuesta se pierde, reintentar no la repite.
  const requestId = useRef(crypto.randomUUID());
  const aCuenta = datos.cuentaCorriente && puedeFiar;
  const [motivo, setMotivo] = useState("");
  const [importe, setImporte] = useState("");
  const [alicuota, setAlicuota] = useState<AlicuotaIva | null>(
    datos.alicuotaSugerida,
  );
  const [metodo, setMetodo] = useState<MedioDeNotaDebito>(
    // Lo que se vendió fiado suele sumarse a la misma cuenta.
    aCuenta && sale.payments.some(({ method }) => method === "ACCOUNT")
      ? "ACCOUNT"
      : "CASH",
  );
  // Sin respuesta no se sabe si hay alguna abierta: no se afirma que no hay.
  const [cajas, setCajas] = useState<
    { value: string; label: string }[] | "fallo"
  >();
  const [caja, setCaja] = useState("");
  const [confirmado, setConfirmado] = useState(false);
  const [error, setError] = useState("");
  // Lo que falta se dice recién al intentar, y se va apenas se completa.
  const [intentado, setIntentado] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => campo.current?.focus(), []);
  useEffect(() => {
    let vigente = true;
    void getCash(token, organizationId, branchId)
      .then((cash) => {
        if (!vigente) return;
        const abiertas = cash.sessions.filter((sesion) => !sesion.closedAt);
        setCajas(
          abiertas.map((sesion) => ({
            value: sesion.id,
            label: cashSessionLabel(sesion, cash.registers),
          })),
        );
        setCaja(preferredCashSessionId(abiertas, organizationId, branchId));
      })
      .catch(() => {
        if (vigente) setCajas("fallo");
      });
    return () => {
      vigente = false;
    };
  }, [token, organizationId, branchId]);
  const importeMinor = aCentavos(importe);
  const real = datos.tipo === "FACTURA";
  const falta = faltaEnNotaDebito(datos, {
    motivo,
    importeMinor,
    metodo,
    caja,
    confirmado,
  });
  const aviso = intentado && falta ? falta : error;
  const hacer = () =>
    unaVez(async () => {
      setIntentado(true);
      setError("");
      if (falta) return;
      try {
        const { notaId, ...nuevos } = await crearNotaDebito(
          token,
          organizationId,
          branchId,
          sale.id,
          {
            requestId: requestId.current,
            reason: motivo.trim(),
            amountMinor: Number(importeMinor),
            vatRate: alicuota ?? undefined,
            method: metodo,
            cashSessionId: metodo === "ACCOUNT" ? undefined : caja,
            confirmProduction: real ? true : undefined,
          },
        );
        onHecha(nuevos, notaId);
      } catch (causa) {
        setError(
          causa instanceof Error
            ? causa.message
            : "No se pudo completar. Fijate en el historial antes de repetirla.",
        );
      }
    });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void hacer();
      }}
      className="space-y-4"
    >
      <label className="block text-sm text-slate-700">
        Qué se cobra
        <input
          ref={campo}
          value={motivo}
          maxLength={160}
          disabled={enviando}
          placeholder="Ej.: interés por pago tarde"
          onChange={(event) => setMotivo(event.target.value)}
          className={`${field} mt-1`}
        />
      </label>
      <div className={`grid gap-4 ${alicuota ? "sm:grid-cols-2" : ""}`}>
        <MoneyInput
          label="Importe"
          labelClassName="block text-sm text-slate-700"
          value={importe}
          required={false}
          disabled={enviando}
          onChange={setImporte}
        />
        {alicuota ? (
          <div className="text-sm text-slate-700">
            IVA, ya incluido en el importe
            <div className="mt-1">
              <ProductFilterSelect
                compact
                label="IVA"
                icon={<Percent size={16} aria-hidden />}
                value={alicuota}
                disabled={enviando}
                options={ALICUOTAS_IVA.map((value) => ({
                  value,
                  label: NOMBRE_DE_ALICUOTA[value],
                }))}
                onChange={(valor) => setAlicuota(valor as AlicuotaIva)}
              />
            </div>
          </div>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="text-sm text-slate-700">
          Se cobra con
          <div className="mt-1">
            <ProductFilterSelect
              compact
              label="Se cobra con"
              icon={<Banknote size={16} aria-hidden />}
              value={metodo}
              disabled={enviando}
              options={mediosDeNotaDebito(aCuenta)}
              onChange={(valor) => setMetodo(valor as MedioDeNotaDebito)}
            />
          </div>
        </div>
        {metodo === "ACCOUNT" ? (
          <p className="self-end pb-2 text-sm text-slate-500">
            Se suma a lo que debe el cliente.
          </p>
        ) : (
          <div className="text-sm text-slate-700">
            Entra en la caja
            <div className="mt-1">
              <ProductFilterSelect
                compact
                label="Entra en la caja"
                icon={<Store size={16} aria-hidden />}
                value={caja}
                disabled={enviando || !Array.isArray(cajas) || !cajas.length}
                options={
                  Array.isArray(cajas) && cajas.length
                    ? caja
                      ? cajas
                      : [{ value: "", label: "Elegí la caja" }, ...cajas]
                    : [
                        {
                          value: "",
                          label: !cajas
                            ? "Buscando cajas…"
                            : cajas === "fallo"
                              ? "No se pudieron ver las cajas"
                              : "No hay cajas abiertas",
                        },
                      ]
                }
                onChange={setCaja}
              />
            </div>
          </div>
        )}
      </div>
      {real ? (
        <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <input
            type="checkbox"
            checked={confirmado}
            disabled={enviando}
            onChange={(event) => setConfirmado(event.target.checked)}
            className="mt-0.5 size-4 accent-teal-700"
          />
          Se emite en ARCA una nota de débito real, que se suma a la factura.
        </label>
      ) : datos.tipo === "INTERNA" ? (
        <p className="text-sm text-slate-500">
          Es interna, como el comprobante de la venta: no se manda a ARCA.
        </p>
      ) : (
        <p className="text-sm font-medium text-amber-700">
          Es de prueba: no tiene validez fiscal. El cobro se registra igual.
        </p>
      )}
      {aviso ? (
        <p
          role="alert"
          className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
        >
          {aviso}
        </p>
      ) : null}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p className="text-sm text-slate-600">
          Total a cobrar{" "}
          <strong className="ml-1 text-lg tabular-nums text-teal-800">
            {pesos(importeMinor || "0")}
          </strong>
        </p>
        <div className="flex flex-wrap gap-2">
          <Boton
            icono={<X size={15} />}
            tecla="Esc"
            disabled={enviando}
            onClick={onCancelar}
          >
            Cancelar
          </Boton>
          <Boton
            type="submit"
            variante="primario"
            icono={<Check size={15} />}
            disabled={enviando}
          >
            {enviando ? "Haciendo…" : "Hacer nota de débito"}
          </Boton>
        </div>
      </footer>
    </form>
  );
}

/** Resumen al terminar: cuánto cobrar y, si va a ARCA, cómo quedó. */
function Hecha({
  nota,
  onVer,
  onListo,
}: {
  nota: NotaDebito;
  onVer: (saleId: string, interna: boolean) => void;
  onListo: () => void;
}) {
  const estado = estadoDeNotaDebito(nota);
  const terminada = !nota.fiscal || nota.fiscal.status === "AUTHORIZED";
  const rechazada = nota.fiscal?.status === "REJECTED";
  const aCuenta = nota.method === "ACCOUNT";
  return (
    <div>
      <div className="flex flex-col items-center text-center">
        <span
          className={`grid size-12 place-items-center rounded-full ${rechazada ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-600"}`}
        >
          {rechazada ? (
            <TriangleAlert size={26} aria-hidden />
          ) : (
            <CircleCheck size={26} aria-hidden />
          )}
        </span>
        <p className="mt-3 text-base font-semibold">
          {rechazada
            ? "ARCA rechazó la nota de débito"
            : "Nota de débito hecha"}
        </p>
        <p className="mt-1 flex flex-wrap items-center justify-center gap-2 text-sm text-slate-500">
          {tituloDeNotaDebito(nota)}
          <Marca tono={estado.tono}>{estado.texto}</Marca>
        </p>
      </div>
      <div className="mt-5 rounded-xl border border-teal-100 bg-marca-970 p-4 text-center">
        <p className="text-sm text-marca-535">
          {aCuenta
            ? "Se sumó a la cuenta corriente del cliente"
            : `Cobrale al cliente (${medioDeNotaDebito(nota.method).toLowerCase()})`}
        </p>
        <p className="mt-1 text-2xl font-semibold tabular-nums text-teal-800">
          {pesos(nota.totalMinor)}
        </p>
        <p className="mt-1 break-words text-sm text-slate-600">{nota.reason}</p>
      </div>
      {!terminada ? (
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          El cobro quedó registrado: no la repitas.{" "}
          {rechazada
            ? "Desde Ver / imprimir se vuelve a emitir y, si no corresponde, se anula desde el historial."
            : "La nota se sigue enviando sola a ARCA."}
        </p>
      ) : null}
      {rechazada && nota.fiscal?.detail ? (
        <p className="mt-1 break-words text-xs text-slate-500">
          {nota.fiscal.detail}
        </p>
      ) : null}
      <footer className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
        <Boton
          icono={<Printer size={15} />}
          onClick={() => onVer(nota.saleId, !nota.fiscal)}
        >
          Ver / imprimir
        </Boton>
        <Boton
          // El botón que se tocó ya no está: el foco sigue acá.
          autoFocus
          variante="primario"
          icono={<Check size={15} />}
          tecla="Esc"
          onClick={onListo}
        >
          Listo
        </Boton>
      </footer>
    </div>
  );
}
