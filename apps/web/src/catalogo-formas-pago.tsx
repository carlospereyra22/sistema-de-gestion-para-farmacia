import { useEffect, useState, type KeyboardEvent } from "react";
import {
  AlertTriangle,
  CreditCard,
  Landmark,
  Plus,
  Save,
  Trash2,
} from "lucide-react";

import { Boton } from "./boton";
import { Interruptor } from "./catalogo-configuracion";
import {
  getFormasDePagoCatalogo,
  guardarFormasDePagoCatalogo,
  type DatosDeTransferencia,
  type FormaDelCatalogo,
  type FormasDePagoCatalogo,
  type FormasDePagoParaGuardar,
} from "./lib/catalogo-online-api";
import {
  AYUDA_FORMA,
  avisoAlias,
  avisoCbu,
  cbuLegible,
  cuentasParaGuardar,
  cuentaVacia,
  digitosCbu,
  firmaDeFormas,
  MAXIMO_CUENTAS,
  problemaDeFormasDePago,
  TITULO_FORMA,
} from "./lib/catalogo-formas-pago";
import { avisoCuit, digitosCuit, formatearCuit } from "./lib/cuit";

const campo =
  "mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50";

const CLAVE: Record<
  FormaDelCatalogo,
  keyof Omit<FormasDePagoParaGuardar, "cuentas">
> = {
  CASH: "cashEnabled",
  TRANSFER: "transferEnabled",
  CARD: "cardEnabled",
  MERCADO_PAGO: "mercadoPagoEnabled",
};

/** Cómo se ve una cuenta guardada al editarla: CBU en grupos y CUIT con guiones. */
const cuentaParaEditar = (
  cuenta: DatosDeTransferencia,
): DatosDeTransferencia => ({
  ...cuenta,
  cbu: cuenta.cbu ? cbuLegible(cuenta.cbu) : null,
  cuit: cuenta.cuit ? formatearCuit(cuenta.cuit) : null,
});

const paraEditar = (leidas: FormasDePagoCatalogo): FormasDePagoParaGuardar => {
  const prendida = (forma: FormaDelCatalogo) =>
    leidas.formas.find((f) => f.forma === forma)?.prendida ?? false;
  return {
    cashEnabled: prendida("CASH"),
    transferEnabled: prendida("TRANSFER"),
    cardEnabled: prendida("CARD"),
    mercadoPagoEnabled: prendida("MERCADO_PAGO"),
    cuentas: leidas.cuentas.map(cuentaParaEditar),
  };
};

// Enter en un campo no manda el formulario de toda la configuración.
const sinEnviar = (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.key === "Enter") event.preventDefault();
};

/**
 * Configuración → Formas de pago del catálogo (SISTEMA-179): qué acepta la
 * farmacia (todas arrancan apagadas) y a qué cuentas le pueden transferir
 * (una o varias). Se guarda aparte de la configuración.
 */
export function CatalogoFormasDePago({
  token,
  organizationId,
  onError,
  onGuardado,
}: {
  token: string;
  organizationId: string;
  onError: (mensaje: string) => void;
  onGuardado: (mensaje: string) => void;
}) {
  const [leidas, setLeidas] = useState<FormasDePagoCatalogo>();
  const [datos, setDatos] = useState<FormasDePagoParaGuardar>();
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let activo = true;
    void getFormasDePagoCatalogo(token, organizationId)
      .then((respuesta) => {
        if (!activo) return;
        setLeidas(respuesta);
        setDatos(paraEditar(respuesta));
      })
      .catch((causa: unknown) => {
        if (activo)
          onError(causa instanceof Error ? causa.message : String(causa));
      });
    return () => {
      activo = false;
    };
  }, [token, organizationId, onError]);

  if (!leidas || !datos || !leidas.configurado) return null;

  const cambiada = firmaDeFormas(datos) !== firmaDeFormas(paraEditar(leidas));
  const problema = problemaDeFormasDePago(datos);
  const sinFormas = leidas.publicado && !leidas.disponibles.length;
  // Con la transferencia prendida siempre hay al menos una cuenta para llenar.
  const cuentas = datos.cuentas.length ? datos.cuentas : [cuentaVacia()];
  const cambiarCuenta = (
    indice: number,
    cambio: Partial<DatosDeTransferencia>,
  ) =>
    setDatos({
      ...datos,
      cuentas: cuentas.map((cuenta, i) =>
        i === indice ? { ...cuenta, ...cambio } : cuenta,
      ),
    });

  const guardar = async () => {
    setGuardando(true);
    try {
      const guardadas = await guardarFormasDePagoCatalogo(
        token,
        organizationId,
        { ...datos, cuentas: cuentasParaGuardar(datos.cuentas) },
      );
      setLeidas(guardadas);
      setDatos(paraEditar(guardadas));
      onGuardado("Formas de pago guardadas.");
    } catch (causa) {
      onError(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535">
          <CreditCard size={18} aria-hidden />
        </span>
        <div>
          <h3 className="text-base font-semibold text-slate-800">
            Formas de pago
          </h3>
          <p className="text-sm text-slate-500">
            Cómo te pueden pagar los clientes en el catálogo. La cuenta
            corriente se ofrece sola a los clientes que la tienen habilitada.
          </p>
        </div>
      </div>

      {sinFormas ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
        >
          <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden />
          Tu catálogo está publicado pero no tiene ninguna forma de pago: los
          clientes no pueden hacer pedidos (salvo a cuenta corriente). Prendé al
          menos una.
        </p>
      ) : null}

      <div className="grid gap-x-8 md:grid-cols-2">
        {leidas.formas.map(({ forma, motivo }) => {
          const prendida = datos[CLAVE[forma]];
          return (
            <div key={forma}>
              <Interruptor
                label={TITULO_FORMA[forma]}
                hint={AYUDA_FORMA[forma]}
                checked={prendida}
                onChange={(valor) =>
                  setDatos({ ...datos, [CLAVE[forma]]: valor })
                }
              />
              {/* Prendida y guardada pero sin ofrecer: por qué. */}
              {prendida && motivo && !cambiada ? (
                <p className="-mt-2 pb-3 text-xs text-amber-700">{motivo}</p>
              ) : null}
            </div>
          );
        })}
      </div>

      {datos.transferEnabled ? (
        <div className="flex flex-col gap-3">
          <div>
            <p className="text-sm font-medium text-slate-800">
              Cuentas para transferir
            </p>
            <p className="text-xs text-slate-500">
              Una o varias (tu banco, tu Mercado Pago…). El cliente las ve todas
              al confirmar un pedido por transferencia. En cada una alcanza con
              el CBU, el CVU o el alias.
            </p>
          </div>
          <div className="grid gap-3 xl:grid-cols-2">
            {cuentas.map((cuenta, indice) => (
              <EditorDeCuenta
                key={indice}
                numero={indice + 1}
                cuenta={cuenta}
                onCambiar={(cambio) => cambiarCuenta(indice, cambio)}
                onQuitar={
                  cuentas.length > 1
                    ? () =>
                        setDatos({
                          ...datos,
                          cuentas: cuentas.filter((_, i) => i !== indice),
                        })
                    : undefined
                }
              />
            ))}
          </div>
          {cuentas.length < MAXIMO_CUENTAS ? (
            <div>
              <Boton
                variante="suave"
                icono={<Plus size={15} aria-hidden />}
                onClick={() =>
                  setDatos({ ...datos, cuentas: [...cuentas, cuentaVacia()] })
                }
              >
                Agregar otra cuenta
              </Boton>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {cambiada && problema ? (
          <p className="mr-auto text-sm text-amber-800">{problema}</p>
        ) : null}
        <Boton
          variante="primario"
          icono={<Save size={15} aria-hidden />}
          disabled={!cambiada || Boolean(problema) || guardando}
          onClick={() => void guardar()}
        >
          {guardando ? "Guardando…" : "Guardar formas de pago"}
        </Boton>
      </div>
    </section>
  );
}

/** Una cuenta para transferir, en su tarjeta (SISTEMA-179). */
function EditorDeCuenta({
  numero,
  cuenta,
  onCambiar,
  onQuitar,
}: {
  numero: number;
  cuenta: DatosDeTransferencia;
  onCambiar: (cambio: Partial<DatosDeTransferencia>) => void;
  /** Sin él (una sola cuenta), no se puede quitar. */
  onQuitar?: () => void;
}) {
  const avisoDelCbu = avisoCbu(digitosCbu(cuenta.cbu ?? ""));
  const avisoDelAlias = avisoAlias(cuenta.alias ?? "");
  const avisoDelCuit = avisoCuit(digitosCuit(cuenta.cuit ?? ""));
  const titulo = cuenta.banco?.trim() || `Cuenta ${numero}`;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Landmark size={16} className="text-teal-700" aria-hidden />
          {titulo}
        </p>
        {onQuitar ? (
          <button
            type="button"
            onClick={onQuitar}
            aria-label={`Quitar ${titulo}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
          >
            <Trash2 size={15} aria-hidden /> Quitar
          </button>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          Banco o billetera
          <input
            className={campo}
            value={cuenta.banco ?? ""}
            maxLength={80}
            placeholder="Banco Macro, Mercado Pago…"
            onKeyDown={sinEnviar}
            onChange={(event) => onCambiar({ banco: event.target.value })}
          />
        </label>
        <label className="text-sm font-medium text-slate-700">
          CBU o CVU
          <input
            className={`${campo} font-mono`}
            value={cuenta.cbu ?? ""}
            inputMode="numeric"
            maxLength={30}
            placeholder="22 números"
            aria-invalid={Boolean(avisoDelCbu)}
            onKeyDown={sinEnviar}
            onChange={(event) => onCambiar({ cbu: event.target.value })}
          />
          {avisoDelCbu ? (
            <span className="mt-1 block text-xs font-normal text-amber-700">
              {avisoDelCbu}
            </span>
          ) : null}
        </label>
        <label className="text-sm font-medium text-slate-700">
          Alias
          <input
            className={campo}
            value={cuenta.alias ?? ""}
            maxLength={20}
            placeholder="farmacia.ejemplo"
            aria-invalid={Boolean(avisoDelAlias)}
            onKeyDown={sinEnviar}
            onChange={(event) => onCambiar({ alias: event.target.value })}
          />
          {avisoDelAlias ? (
            <span className="mt-1 block text-xs font-normal text-amber-700">
              {avisoDelAlias}
            </span>
          ) : null}
        </label>
        <label className="text-sm font-medium text-slate-700">
          Titular de la cuenta
          <input
            className={campo}
            value={cuenta.titular ?? ""}
            maxLength={120}
            onKeyDown={sinEnviar}
            onChange={(event) => onCambiar({ titular: event.target.value })}
          />
        </label>
        <label className="text-sm font-medium text-slate-700">
          CUIT del titular
          <input
            className={`${campo} font-mono`}
            value={cuenta.cuit ?? ""}
            inputMode="numeric"
            maxLength={13}
            placeholder="30-12345678-9"
            aria-invalid={Boolean(avisoDelCuit)}
            onKeyDown={sinEnviar}
            onChange={(event) =>
              onCambiar({ cuit: formatearCuit(event.target.value) })
            }
          />
          {avisoDelCuit ? (
            <span className="mt-1 block text-xs font-normal text-amber-700">
              {avisoDelCuit}
            </span>
          ) : null}
        </label>
        <label className="text-sm font-medium text-slate-700">
          Aclaración{" "}
          <span className="font-normal text-slate-500">(opcional)</span>
          <input
            className={campo}
            value={cuenta.nota ?? ""}
            maxLength={200}
            placeholder="Mandanos el comprobante por el chat"
            onKeyDown={sinEnviar}
            onChange={(event) => onCambiar({ nota: event.target.value })}
          />
        </label>
      </div>
    </div>
  );
}
