import { useEffect, useMemo, useState } from "react";
import { Bot, ChevronDown, GraduationCap } from "lucide-react";
import type { EstadoAsistenteGestion } from "@gestion/contracts";

import {
  AprendizajeDelAsistente,
  type FuenteDeAprendizaje,
} from "./aprendizaje-asistente";
import {
  asistenteGestionApi,
  EVENTO_ASISTENTE_CAMBIO,
} from "./lib/asistente-gestion-api";
import { useRecordado } from "./lib/recordado";

/**
 * Prender o apagar el asistente con IA de la gestión (DRO-46). Se ve sólo si
 * el superadmin lo habilitó para esta droguería; lo cambia quien administra
 * la organización.
 */
export function AsistenteGestionConfig({
  token,
  organizationId,
}: {
  token: string;
  organizationId: string;
}) {
  const [estado, setEstado] = useRecordado<EstadoAsistenteGestion | null>(
    "asistente-de-gestion",
  );
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [ensenando, setEnsenando] = useState(false);
  // Lo que se le enseña al asistente de la gestión (DRO-46): la misma
  // pantalla que el del catálogo, con su propia lista.
  const fuente = useMemo<FuenteDeAprendizaje>(
    () => ({
      de: "gestion",
      leer: async () => {
        const leido = await asistenteGestionApi.aprendizaje(
          token,
          organizationId,
        );
        return {
          respuestas: leido.respuestas,
          sinResponder: leido.sinResponder.map((p) => ({
            id: p.id,
            texto: p.question,
          })),
        };
      },
      ensenar: ({ desdePregunta, ...nueva }) =>
        asistenteGestionApi.ensenar(token, organizationId, {
          ...nueva,
          ...(desdePregunta ? { fromQuestionId: desdePregunta } : {}),
        }),
      cambiar: (id, cambio) =>
        asistenteGestionApi.cambiarRespuesta(token, organizationId, id, cambio),
      descartar: (id) =>
        asistenteGestionApi.descartarPregunta(token, organizationId, id),
      vacio:
        "Todavía no le enseñaste nada. Igual conoce todas las pantallas de la gestión y arma pedidos, cobros, pagos, clientes y ofertas.",
      ayuda:
        "Lo propio de tu empresa que no está en el sistema (horarios, cómo trabajan, a quién llamar). Una pregunta de ejemplo y la respuesta; entiende también la pregunta dicha de otra forma.",
    }),
    [token, organizationId],
  );
  useEffect(() => {
    let vigente = true;
    asistenteGestionApi
      .estado(token, organizationId)
      .then((e) => {
        if (vigente) setEstado(e);
      })
      // Si no contesta queda como estaba.
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [token, organizationId, setEstado]);
  if (!estado?.habilitado) return null;
  const cambiar = async () => {
    setGuardando(true);
    setError("");
    try {
      setEstado(
        await asistenteGestionApi.cambiarActivo(
          token,
          organizationId,
          !estado.activo,
        ),
      );
      window.dispatchEvent(new Event(EVENTO_ASISTENTE_CAMBIO));
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : "No se pudo cambiar.");
    } finally {
      setGuardando(false);
    }
  };
  return (
    <section className="flex items-start gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <Bot className="size-11 shrink-0 rounded-xl bg-marca-970 p-2.5 text-marca-535" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Asistente con IA</h2>
          <button
            type="button"
            role="switch"
            aria-checked={estado.activo}
            aria-label="Asistente con IA"
            disabled={!estado.puedeCambiar || guardando}
            onClick={() => void cambiar()}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${
              estado.activo ? "bg-teal-600" : "bg-slate-300"
            }`}
          >
            <span
              className={`absolute top-0.5 size-5 rounded-full bg-blanco shadow transition-all ${
                estado.activo ? "left-[22px]" : "left-0.5"
              }`}
            />
          </button>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Un chat abajo a la derecha, como el de la tienda, para armar pedidos,
          cobros, pagos, precios y ofertas, y consultar saldos, pedidos y stock.
          Cada operación se confirma antes de registrarse y respeta los permisos
          de cada usuario.
        </p>
        {!estado.iaConfigurada ? (
          <p className="mt-2 text-sm text-amber-700">
            El servidor todavía no tiene un servicio de IA configurado.
          </p>
        ) : null}
        {!estado.puedeCambiar ? (
          <p className="mt-2 text-xs text-slate-500">
            Lo prende o apaga quien administra la organización.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="mt-2 text-sm text-rose-700">
            {error}
          </p>
        ) : null}
        {estado.puedeCambiar ? (
          <div className="mt-3 border-t border-slate-100 pt-3">
            <button
              type="button"
              aria-expanded={ensenando}
              onClick={() => setEnsenando((x) => !x)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:text-teal-800"
            >
              <GraduationCap size={16} aria-hidden />
              Enseñarle respuestas
              <ChevronDown
                size={16}
                aria-hidden
                className={`transition-transform ${ensenando ? "rotate-180" : ""}`}
              />
            </button>
            {ensenando ? (
              <div className="mt-3">
                <AprendizajeDelAsistente
                  token={token}
                  organizationId={organizationId}
                  fuente={fuente}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
