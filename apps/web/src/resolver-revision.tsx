import { useEffect, useState } from "react";
import { Check, ShieldCheck, X } from "lucide-react";

import { Boton } from "./boton";
import { StatusToast } from "./status-toast";
import { VentanaPopup } from "./ventana-popup";
import { numeroDePedido, pesos } from "./lib/catalogo-online";
import { nombreDeQuienCobra } from "./lib/cobro-online";
import {
  getRevisionDeCobro,
  resolverRevisionDeCobro,
  type PedidoDeLaFarmacia,
  type RevisionDeCobro,
} from "./lib/catalogo-online-api";
import type { AccesoAlPago } from "./lib/use-cuentas-del-pago";

type Resultado = "COBRADO" | "NO_COBRADO";

/** Lo que contestó el procesador, en palabras. */
const ESTADO_DEL_PROCESADOR: Record<string, string> = {
  PAGADO: "pagado",
  PENDIENTE: "pendiente",
  VALIDANDO: "esperando la validación del banco",
  CREANDO: "sin terminar",
  RECHAZADO: "rechazado",
  CANCELADO: "cancelado",
  VENCIDO: "vencido",
  DEVUELTO: "devuelto",
  REVISAR: "con diferencias",
};

const OPCIONES: { id: Resultado; titulo: string; ayuda: string }[] = [
  {
    id: "COBRADO",
    titulo: "Se cobró",
    ayuda:
      "La plata está en tu cuenta. El pedido queda pagado: lo entregás o, si lo rechazás, se le devuelve al cliente.",
  },
  {
    id: "NO_COBRADO",
    titulo: "No se cobró",
    ayuda:
      "No hay plata de este pedido en tu cuenta. El cobro se cierra y el pedido vuelve a esperar el pago del cliente.",
  },
];

/**
 * «Resolver revisión» de un cobro online (SISTEMA-182). Antes un cobro «para
 * revisar» no tenía salida: el pedido quedaba trabado y la cuenta que cobró
 * no se podía cambiar. La persona compara con su cuenta y elige.
 */
export function ResolverRevision({
  pedido,
  acceso,
}: {
  pedido: PedidoDeLaFarmacia;
  acceso: AccesoAlPago;
}) {
  const [abierto, setAbierto] = useState(false);
  const [revision, setRevision] = useState<RevisionDeCobro>();
  const [elegido, setElegido] = useState<Resultado>();
  const [ocupado, setOcupado] = useState(false);
  const [falla, setFalla] = useState("");
  const [listo, setListo] = useState("");

  useEffect(() => {
    if (!abierto) return;
    let vigente = true;
    setRevision(undefined);
    setFalla("");
    void getRevisionDeCobro(acceso.token, acceso.organizationId, pedido.id)
      .then((datos) => {
        if (vigente) setRevision(datos);
      })
      .catch((causa: unknown) => {
        if (vigente)
          setFalla(causa instanceof Error ? causa.message : String(causa));
      });
    return () => {
      vigente = false;
    };
  }, [abierto, acceso.token, acceso.organizationId, pedido.id]);

  const cerrar = () => {
    setAbierto(false);
    setElegido(undefined);
  };

  const confirmar = async () => {
    if (!elegido) return;
    setOcupado(true);
    setFalla("");
    try {
      acceso.onActualizado(
        await resolverRevisionDeCobro(
          acceso.token,
          acceso.organizationId,
          pedido.id,
          elegido,
        ),
      );
      setListo(
        elegido === "COBRADO"
          ? `Pedido ${numeroDePedido(pedido.number)}: queda pagado.`
          : `Pedido ${numeroDePedido(pedido.number)}: el cobro se cerró sin pagar.`,
      );
      cerrar();
    } catch (causa) {
      setFalla(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setOcupado(false);
    }
  };

  const ahora = revision?.ahora;
  const quien = nombreDeQuienCobra(
    pedido.pagoOnline?.proveedor ?? "MERCADO_PAGO",
  );
  return (
    <>
      <Boton
        variante="suave"
        icono={<ShieldCheck size={15} aria-hidden />}
        onClick={() => setAbierto(true)}
        ayuda={`Revisaste el cobro en tu cuenta de ${quien}: decí si se cobró o no.`}
      >
        Resolver revisión
      </Boton>
      {abierto ? (
        <VentanaPopup
          titulo="Resolver revisión"
          subtitulo={`Pedido ${numeroDePedido(pedido.number)}`}
          icono={<ShieldCheck size={20} aria-hidden />}
          ancho="640px"
          ocupado={ocupado}
          onCerrar={cerrar}
          pie={
            <>
              <Boton
                icono={<X size={15} aria-hidden />}
                tecla="Esc"
                disabled={ocupado}
                onClick={cerrar}
              >
                Cancelar
              </Boton>
              <Boton
                variante="primario"
                icono={<Check size={15} aria-hidden />}
                disabled={!elegido || ocupado || !revision}
                onClick={() => void confirmar()}
              >
                {ocupado ? "Guardando…" : "Confirmar"}
              </Boton>
            </>
          }
        >
          <div className="flex flex-col gap-4 text-sm">
            {revision ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl bg-slate-50 p-3">
                <dt className="text-slate-500">Total del pedido</dt>
                <dd className="font-semibold tabular-nums text-slate-800">
                  {pesos(revision.amountMinor)}
                </dd>
                {revision.pagadoMinor ? (
                  <>
                    <dt className="text-slate-500">Informado como pagado</dt>
                    <dd className="tabular-nums text-slate-800">
                      {pesos(revision.pagadoMinor)}
                    </dd>
                  </>
                ) : null}
                {revision.operacion ? (
                  <>
                    <dt className="text-slate-500">Operación</dt>
                    <dd className="break-all font-mono text-xs text-slate-700">
                      {revision.operacion}
                    </dd>
                  </>
                ) : null}
                <dt className="text-slate-500">{quien} dice ahora</dt>
                <dd className="text-slate-800">
                  {ahora
                    ? `${ESTADO_DEL_PROCESADOR[ahora.estado ?? ""] ?? "sin cambios"}${
                        ahora.pagadoMinor
                          ? ` · ${pesos(ahora.pagadoMinor)}`
                          : ""
                      }${ahora.coincide ? "" : " · no coincide con el pedido"}`
                    : "no contestó: guiate por lo que ves en tu cuenta"}
                </dd>
                {revision.detalle ? (
                  <>
                    <dt className="text-slate-500">Por qué se revisa</dt>
                    <dd className="text-slate-700">{revision.detalle}</dd>
                  </>
                ) : null}
              </dl>
            ) : falla ? null : (
              <p className="aparece-si-tarda text-slate-500">
                Consultando a {quien}…
              </p>
            )}
            <div>
              <p className="font-medium text-slate-800">
                ¿Qué viste en tu cuenta de {quien}?
              </p>
              <div
                role="radiogroup"
                aria-label="Cómo terminó el cobro"
                className="mt-2 grid gap-2"
              >
                {OPCIONES.map((opcion) => (
                  <button
                    key={opcion.id}
                    type="button"
                    role="radio"
                    aria-checked={elegido === opcion.id}
                    onClick={() => setElegido(opcion.id)}
                    className={`rounded-xl border p-3 text-left ${
                      elegido === opcion.id
                        ? "border-marca-908 bg-marca-970"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <span className="block text-sm font-semibold text-slate-800">
                      {opcion.titulo}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-600">
                      {opcion.ayuda}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            {falla ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800"
              >
                {falla}
              </p>
            ) : null}
          </div>
        </VentanaPopup>
      ) : null}
      {listo ? (
        <StatusToast message={listo} onClose={() => setListo("")} />
      ) : null}
    </>
  );
}
