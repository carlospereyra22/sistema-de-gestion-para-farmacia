import { useState } from "react";
import { BadgeCheck, FileText, ImageIcon, Landmark } from "lucide-react";

import { Boton } from "./boton";
import { ProductFilterSelect } from "./product-filter-select";
import {
  bajarComprobante,
  marcarPagoRecibido,
  type DatosDeTransferencia,
  type PedidoDeLaFarmacia,
} from "./lib/catalogo-online-api";
import { resumenDeCuenta } from "./lib/catalogo-formas-pago";
import {
  faltaElegirCuenta,
  useCuentasDelPago,
  type AccesoAlPago,
} from "./lib/use-cuentas-del-pago";

const fechaCorta = (iso: string) =>
  new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));

/** «¿En qué cuenta te llegó?»: elige una de las cuentas de la farmacia. */
export function SelectorDeCuenta({
  cuentas,
  posicion,
  onPosicion,
}: {
  cuentas: readonly DatosDeTransferencia[];
  posicion: string;
  onPosicion: (posicion: string) => void;
}) {
  return (
    <div className="text-sm">
      <p className="font-medium text-slate-700">¿En qué cuenta te llegó?</p>
      <div className="mt-1">
        <ProductFilterSelect
          compact
          label="Cuenta en la que llegó la transferencia"
          value={posicion}
          icon={<Landmark size={16} aria-hidden />}
          options={[
            { value: "", label: "Elegí la cuenta" },
            ...cuentas.map((cuenta, indice) => ({
              value: String(indice),
              label: resumenDeCuenta(cuenta),
            })),
          ]}
          onChange={onPosicion}
        />
      </div>
    </div>
  );
}

/**
 * Pago por transferencia de un pedido del catálogo (SISTEMA-179): a qué
 * cuenta transfirió, los comprobantes que adjuntó el cliente y «Pago
 * recibido» cuando la farmacia controla que la plata llegó (eligiendo la
 * cuenta si el cliente no la indicó).
 */
export function PagoPorTransferenciaFarmacia({
  pedido,
  canManage,
  acceso,
}: {
  pedido: PedidoDeLaFarmacia;
  canManage: boolean;
  acceso: AccesoAlPago;
}) {
  const [marcando, setMarcando] = useState(false);
  const [abriendo, setAbriendo] = useState<string | null>(null);
  const [posicion, setPosicion] = useState("");
  const comprobantes = pedido.comprobantes ?? [];
  const vivo =
    pedido.status === "RECEIVED" ||
    pedido.status === "CONFIRMED" ||
    pedido.status === "DELIVERED";
  const puedeMarcar = canManage && vivo && !pedido.paymentConfirmedAt;
  const cuentas = useCuentasDelPago(
    acceso,
    puedeMarcar && !pedido.cuentaTransferida,
  );
  const elegir = faltaElegirCuenta(pedido, cuentas);

  const abrir = async (comprobanteId: string) => {
    // La pestaña se abre ya, con el clic: después el navegador la bloquea.
    const ventana = window.open("", "_blank");
    setAbriendo(comprobanteId);
    try {
      const archivo = await bajarComprobante(
        acceso.token,
        acceso.organizationId,
        pedido.id,
        comprobanteId,
      );
      const url = URL.createObjectURL(archivo);
      if (ventana) ventana.location.href = url;
      else window.open(url, "_blank");
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (causa) {
      ventana?.close();
      acceso.onError(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setAbriendo(null);
    }
  };

  const marcar = async () => {
    setMarcando(true);
    try {
      acceso.onActualizado(
        await marcarPagoRecibido(
          acceso.token,
          acceso.organizationId,
          pedido,
          elegir ? Number(posicion) : undefined,
        ),
      );
    } catch (causa) {
      acceso.onError(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setMarcando(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-slate-800">
          Pago por transferencia
        </span>
        {pedido.paymentConfirmedAt ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
            <BadgeCheck size={16} aria-hidden /> Pago recibido el{" "}
            {fechaCorta(pedido.paymentConfirmedAt)}
          </span>
        ) : (
          <span className="font-medium text-amber-700">Sin controlar</span>
        )}
      </div>
      {pedido.cuentaTransferida ? (
        <p className="flex items-center gap-2 text-slate-700">
          <Landmark size={15} className="shrink-0 text-teal-700" aria-hidden />
          <span>
            Transferido a{" "}
            <span className="font-semibold text-slate-900">
              {resumenDeCuenta(pedido.cuentaTransferida)}
            </span>
          </span>
        </p>
      ) : elegir ? (
        <p className="text-xs text-slate-500">
          El cliente no indicó a qué cuenta transfirió.
        </p>
      ) : null}
      {comprobantes.length ? (
        <ul className="flex flex-col gap-1.5">
          {comprobantes.map((comprobante) => (
            <li key={comprobante.id}>
              <button
                type="button"
                disabled={abriendo === comprobante.id}
                onClick={() => void abrir(comprobante.id)}
                className="flex w-full items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-left hover:border-teal-300 hover:bg-teal-50 disabled:opacity-60"
              >
                {comprobante.tipo.startsWith("image/") ? (
                  <ImageIcon size={16} className="text-teal-700" aria-hidden />
                ) : (
                  <FileText size={16} className="text-teal-700" aria-hidden />
                )}
                <span className="min-w-0 flex-1 truncate">
                  {comprobante.nombre}
                </span>
                <span className="text-xs text-slate-500">
                  {fechaCorta(comprobante.createdAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-slate-500">
          El cliente todavía no adjuntó el comprobante (es opcional).
        </p>
      )}
      {puedeMarcar ? (
        <div className="flex flex-wrap items-end justify-end gap-2">
          {elegir ? (
            <div className="min-w-56 flex-1">
              <SelectorDeCuenta
                cuentas={cuentas}
                posicion={posicion}
                onPosicion={setPosicion}
              />
            </div>
          ) : null}
          <Boton
            variante="suave"
            icono={<BadgeCheck size={15} aria-hidden />}
            disabled={marcando || (elegir && !posicion)}
            onClick={() => void marcar()}
            ayuda="Controlaste en tu cuenta que la transferencia llegó."
          >
            {marcando ? "Guardando…" : "Pago recibido"}
          </Boton>
        </div>
      ) : null}
    </div>
  );
}
