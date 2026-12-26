import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  Ban,
  Check,
  ClipboardList,
  RotateCcw,
  Truck,
  X,
} from "lucide-react";
import type { EntreEmpresas } from "@gestion/contracts";

import { Boton } from "./boton";
import { Aviso, Dialogo } from "./finanzas/piezas";
import type { Transfer } from "./lib/api";
import {
  enOrden,
  enUnidades,
  productoYLote,
  unidadesEnviadas,
} from "./lib/transferencias-entre-empresas";
import type { FaltaAceptarReceta } from "./lib/transferencias-entre-empresas-api";
import { useUnaVez } from "./lib/una-vez";
import { field } from "./supplier-payables/dialog";

/** Un envío por vez y, si falla, el motivo en la misma ventana. */
function useConfirmar(accion: () => Promise<void>) {
  const { enviando, unaVez } = useUnaVez();
  const [error, setError] = useState("");
  const confirmar = () =>
    void unaVez(async () => {
      setError("");
      try {
        await accion();
      } catch (causa) {
        setError(
          causa instanceof Error ? causa.message : "No se pudo completar.",
        );
      }
    });
  return { enviando, error, confirmar };
}

/** De → a, con la empresa y la sucursal de cada lado. */
export function DeEmpresaAEmpresa({
  origen,
  destino,
}: Pick<EntreEmpresas, "origen" | "destino">) {
  const punta = ({ empresa, sucursal }: EntreEmpresas["origen"]) => (
    <span className="min-w-0">
      <span className="block text-sm font-semibold text-slate-800">
        {empresa}
      </span>
      <span className="block text-sm text-slate-500">{sucursal}</span>
    </span>
  );
  return (
    <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">
      {punta(origen)}
      <ArrowRight size={18} aria-label="a" className="shrink-0 text-teal-600" />
      {punta(destino)}
    </div>
  );
}

/** Todo lo que lleva. Con muchos se recorre acá: lo de abajo queda a la vista. */
function Productos({ transfer }: { transfer: Transfer }) {
  return (
    <ul className="mt-3 max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
      {enOrden(transfer).map((item) => (
        <li
          key={item.id}
          className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
        >
          <span className="min-w-0 break-words text-slate-700">
            {productoYLote(item)}
          </span>
          <span className="shrink-0 font-semibold tabular-nums text-slate-800">
            {enUnidades(item.quantity)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Va algo bajo receta a una empresa que no es farmacia (SISTEMA-203, pedido del
 * usuario): se avisa y decide la persona.
 */
export function AvisoDeReceta({
  aviso,
  onAceptar,
  onCancelar,
}: {
  aviso: Pick<FaltaAceptarReceta, "empresa" | "productos">;
  onAceptar: () => Promise<void>;
  onCancelar: () => void;
}) {
  const { enviando, error, confirmar } = useConfirmar(onAceptar);
  const { empresa, productos } = aviso;
  return (
    <Dialogo
      titulo="Venta bajo receta"
      icono={<ClipboardList size={18} aria-hidden />}
      ancho="sm"
      onClose={onCancelar}
      pie={
        <>
          <Boton icono={<X size={15} />} tecla="Esc" onClick={onCancelar}>
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Check size={15} />}
            disabled={enviando}
            onClick={confirmar}
          >
            Aceptar
          </Boton>
        </>
      }
    >
      <ul className="space-y-1 rounded-xl bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800">
        {productos.map((producto) => (
          <li key={producto} className="break-words">
            {producto}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        {productos.length > 1 ? "Se venden" : "Se vende"} bajo receta y{" "}
        <strong className="font-semibold text-slate-800">{empresa}</strong> no
        es una farmacia. ¿Querés prepararla igual?
      </p>
      <ErrorAlConfirmar error={error} />
    </Dialogo>
  );
}

/** Qué papel lleva según el CUIT de cada empresa. No frena: sólo lo dice. */
function AvisoDelCuit({ origen, destino, mismoCuit }: EntreEmpresas) {
  if (mismoCuit)
    return (
      <Aviso tono="info" titulo="Las dos usan el mismo CUIT">
        Es un movimiento interno: va con remito y sin factura.
      </Aviso>
    );
  if (mismoCuit === false)
    return (
      <Aviso tono="atencion" titulo="Cada empresa tiene su CUIT">
        Para ARCA es una venta de {origen.empresa} a {destino.empresa}:
        corresponde factura, además del remito. Hacela por fuera; si la hacés
        desde Ventas, el stock baja dos veces.
      </Aviso>
    );
  return (
    <Aviso tono="info" titulo="Falta cargar el CUIT de alguna de las dos">
      Si es el mismo, va con remito y sin factura. Si es distinto, también
      corresponde factura. Se carga en Organización › Facturación.
    </Aviso>
  );
}

/** Resumen antes de que la mercadería salga del stock hacia otra empresa. */
export function DespacharAOtraEmpresa({
  transfer,
  entreEmpresas,
  onDespachar,
  onCerrar,
}: {
  transfer: Transfer;
  entreEmpresas: EntreEmpresas;
  onDespachar: (comprobante: string) => Promise<void>;
  onCerrar: () => void;
}) {
  const [comprobante, setComprobante] = useState("");
  const { enviando, error, confirmar } = useConfirmar(() =>
    onDespachar(comprobante),
  );
  const unidades = unidadesEnviadas(transfer);
  return (
    <Dialogo
      titulo={`Despachar a ${entreEmpresas.destino.empresa}`}
      icono={<Truck size={18} aria-hidden />}
      onClose={onCerrar}
      pie={
        <>
          <Boton icono={<X size={15} />} tecla="Esc" onClick={onCerrar}>
            Volver
          </Boton>
          <Boton
            variante="primario"
            icono={<Truck size={15} />}
            disabled={enviando}
            onClick={confirmar}
          >
            Despachar
          </Boton>
        </>
      }
    >
      <DeEmpresaAEmpresa {...entreEmpresas} />
      <Productos transfer={transfer} />
      <label className="mt-4 block text-sm font-medium text-slate-700">
        Remito o factura (opcional)
        <input
          value={comprobante}
          maxLength={60}
          autoComplete="off"
          onChange={(evento) => setComprobante(evento.target.value)}
          placeholder="Por ejemplo: R 0001-00001234"
          className={`${field} mt-1 font-normal`}
        />
      </label>
      <div className="mt-4">
        <AvisoDelCuit {...entreEmpresas} />
      </div>
      <p className="mt-4 text-sm text-slate-600">
        Al despachar, {enUnidades(unidades)} {unidades === 1 ? "sale" : "salen"}{" "}
        del stock de {entreEmpresas.origen.sucursal}.
      </p>
      <ErrorAlConfirmar error={error} />
    </Dialogo>
  );
}

/** Cancelar lo que todavía no se recibió. Si ya salió, el stock vuelve. */
export function CancelarTransferencia({
  transfer,
  origen,
  destino,
  onCancelar,
  onCerrar,
}: {
  transfer: Transfer;
  origen: string;
  destino: string;
  onCancelar: (motivo: string) => Promise<void>;
  onCerrar: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  const { enviando, error, confirmar } = useConfirmar(() => onCancelar(motivo));
  const salio = transfer.status === "IN_TRANSIT";
  return (
    <Dialogo
      titulo="Cancelar transferencia"
      icono={<Ban size={18} aria-hidden />}
      onClose={onCerrar}
      pie={
        <>
          <Boton icono={<X size={15} />} tecla="Esc" onClick={onCerrar}>
            Volver
          </Boton>
          <Boton
            variante="peligro"
            icono={<Ban size={15} />}
            disabled={enviando || (salio && motivo.trim().length < 3)}
            onClick={confirmar}
          >
            Cancelar transferencia
          </Boton>
        </>
      }
    >
      <p className="text-sm text-slate-600">
        {origen} → {destino}
      </p>
      <Productos transfer={transfer} />
      {salio ? (
        <>
          <Nota icono={<RotateCcw size={16} aria-hidden />}>
            Vuelve al stock de {origen}, al mismo lote del que salió.
          </Nota>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            Motivo
            <input
              autoFocus
              value={motivo}
              maxLength={300}
              onChange={(evento) => setMotivo(evento.target.value)}
              placeholder="Por ejemplo: se mandó un producto equivocado"
              className={`${field} mt-1 font-normal`}
            />
          </label>
        </>
      ) : (
        <p className="mt-3 text-sm text-slate-600">
          Todavía no salió: el stock no cambia.
        </p>
      )}
      <ErrorAlConfirmar error={error} />
    </Dialogo>
  );
}

const Nota = ({
  icono,
  children,
}: {
  icono: ReactNode;
  children: ReactNode;
}) => (
  <p className="mt-3 flex items-center gap-2 text-sm text-slate-600">
    <span className="shrink-0 text-teal-700">{icono}</span>
    {children}
  </p>
);

const ErrorAlConfirmar = ({ error }: { error: string }) =>
  error ? (
    <div className="mt-4">
      <Aviso tono="error">{error}</Aviso>
    </div>
  ) : null;
