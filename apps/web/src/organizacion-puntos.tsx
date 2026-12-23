import { useEffect, useState } from "react";
import { CalendarClock, Gift, ListChecks, Save, Sigma } from "lucide-react";

import { Boton } from "./boton";
import { Interruptor } from "./catalogo-configuracion";
import { MoneyInput } from "./money-input";
import { ProductFilterSelect } from "./product-filter-select";
import { StatusToast } from "./status-toast";
import { ReportHelp } from "./report-states";
import {
  getConfiguracionPuntos,
  guardarConfiguracionPuntos,
  type ConfiguracionGuardada,
  type FormaDeSumar,
} from "./lib/puntos-api";
import { useBorrador } from "./lib/use-borrador";
import {
  OPCIONES_FORMA,
  configuracionDe,
  ejemploPuntos,
  formularioDe,
  opcionesVencimiento,
  type FormularioPuntos,
} from "./lib/puntos-configuracion";

const campo =
  "mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm tabular-nums outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50 disabled:cursor-not-allowed disabled:text-slate-400";

/** Nombre de un campo con su (i): la ayuda de Reportes (ReportHelp). */
function Etiqueta({ texto, ayuda }: { texto: string; ayuda: string }) {
  return (
    <p className="flex items-center gap-1.5">
      {texto}
      <ReportHelp title={texto} text={ayuda} />
    </p>
  );
}

/**
 * Puntos de clientes (SISTEMA-129): la farmacia elige dónde valen (farmacia,
 * catálogo o los dos), cómo se suman, cuánto vale cada punto y si vencen. Se
 * muestra sólo si la plataforma habilitó el módulo. Ver docs/PUNTOS.md.
 */
export function OrganizacionPuntos({
  token,
  organizationId,
  puedeCambiar,
  conCatalogo,
}: {
  token: string;
  organizationId: string;
  /** ORGANIZATION_MANAGE. */
  puedeCambiar: boolean;
  /** La farmacia tiene Catálogo online: se ve el canal Catálogo. */
  conCatalogo: boolean;
}) {
  const {
    leido,
    borrador: formulario,
    recibir,
    guardado,
    cambiar: setFormulario,
  } = useBorrador<ConfiguracionGuardada, FormularioPuntos>(
    "puntos",
    formularioDe,
  );
  const guardada = leido?.guardada ?? true;
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState<{ texto: string; id: number }>();

  useEffect(() => {
    let vigente = true;
    getConfiguracionPuntos(token, organizationId)
      .then((leida) => {
        if (!vigente) return;
        recibir(leida);
        setError("");
      })
      .catch((causa: unknown) => {
        if (vigente)
          setError(
            causa instanceof Error
              ? causa.message
              : "No se pudo ver la configuración de puntos.",
          );
      });
    return () => {
      vigente = false;
    };
  }, [token, organizationId, recibir]);

  const cambiar = <K extends keyof FormularioPuntos>(
    clave: K,
    valor: FormularioPuntos[K],
  ) => setFormulario((actual) => ({ ...actual, [clave]: valor }));

  const guardar = async () => {
    if (!formulario) return;
    const resultado = configuracionDe(formulario);
    if ("error" in resultado) {
      setError(resultado.error);
      return;
    }
    setGuardando(true);
    setError("");
    try {
      const respuesta = await guardarConfiguracionPuntos(
        token,
        organizationId,
        resultado.configuracion,
      );
      guardado({ ...respuesta, guardada: true });
      setAviso({
        texto: respuesta.paused
          ? "Guardado. Los puntos quedaron en pausa: nadie suma ni canjea."
          : "Guardado. Desde ahora los clientes suman con esta configuración.",
        id: Date.now(),
      });
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar.");
    } finally {
      setGuardando(false);
    }
  };

  const ejemplo = formulario ? ejemploPuntos(formulario) : null;
  const bloqueado = !puedeCambiar || guardando;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535">
          <Gift size={22} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Puntos de clientes</h2>
          <p className="mt-1 text-sm text-slate-500">
            Los clientes suman puntos con cada compra, en todas las sucursales,
            y los usan como descuento. Los de cuenta corriente suman cuando
            pagan.
          </p>
          {!formulario ? (
            error ? (
              <p role="alert" className="mt-4 text-sm text-rose-700">
                {error}
              </p>
            ) : (
              <p className="aparece-si-tarda mt-4 text-sm text-slate-500">
                Cargando…
              </p>
            )
          ) : (
            <>
              {!guardada ? (
                <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  Todavía no está en marcha: revisá la configuración y guardala
                  para que los clientes empiecen a sumar.
                </p>
              ) : null}
              <div className="mt-4 grid gap-5 xl:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-niebla-973 px-4 py-1">
                  <Interruptor
                    label="Pausar los puntos"
                    hint="Nadie suma ni canjea en ningún lado. Los saldos se conservan."
                    checked={formulario.paused}
                    onChange={(valor) =>
                      puedeCambiar && cambiar("paused", valor)
                    }
                  />
                  <Interruptor
                    label="En el local"
                    hint="Ventas del mostrador y cobros de cuenta corriente, en todas las sucursales."
                    checked={formulario.posActive}
                    onChange={(valor) =>
                      puedeCambiar && cambiar("posActive", valor)
                    }
                  />
                  {conCatalogo ? (
                    <Interruptor
                      label="En el catálogo online"
                      hint="El cliente ve sus puntos, los aparta en el pedido y suma cuando lo vendés."
                      checked={formulario.catalogActive}
                      onChange={(valor) =>
                        puedeCambiar && cambiar("catalogActive", valor)
                      }
                    />
                  ) : null}
                </div>
                <div className="grid content-start gap-4 sm:grid-cols-2">
                  <div className="text-sm">
                    <Etiqueta
                      texto="Cómo se suman"
                      ayuda="Porcentaje: una parte de lo que paga el cliente vuelve en puntos. 1 punto cada $X: suma un punto por cada tanto que paga; lo que no llega a un punto no se guarda."
                    />
                    <div className="mt-1">
                      <ProductFilterSelect
                        compact
                        label="Cómo se suman"
                        value={formulario.earnMode}
                        options={OPCIONES_FORMA}
                        icon={<Sigma size={16} />}
                        disabled={bloqueado}
                        onChange={(valor) =>
                          cambiar("earnMode", valor as FormaDeSumar)
                        }
                      />
                    </div>
                  </div>
                  {formulario.earnMode === "PERCENT" ? (
                    <div className="text-sm">
                      <Etiqueta
                        texto="Porcentaje que vuelve en puntos"
                        ayuda="Qué parte de lo que paga vuelve en puntos, según lo que valen. Con 10 % y 1 punto = $1, una compra de $10.000 suma 1.000 puntos ($1.000)."
                      />
                      <span className="relative block">
                        <input
                          aria-label="Porcentaje que vuelve en puntos"
                          inputMode="decimal"
                          className={`${campo} pr-8`}
                          value={formulario.porcentaje}
                          disabled={bloqueado}
                          onChange={(e) =>
                            cambiar("porcentaje", e.target.value)
                          }
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-3 mt-1 flex items-center text-sm text-slate-400">
                          %
                        </span>
                      </span>
                    </div>
                  ) : (
                    <div className="text-sm">
                      <Etiqueta
                        texto="Suma 1 punto cada"
                        ayuda="Cada cuántos pesos pagados suma un punto. Con $1.000, una compra de $3.500 suma 3 puntos."
                      />
                      <MoneyInput
                        label=""
                        ariaLabel="Suma 1 punto cada"
                        labelClassName="block text-sm"
                        value={formulario.cadaPesos}
                        disabled={bloqueado}
                        onChange={(valor) => cambiar("cadaPesos", valor)}
                      />
                    </div>
                  )}
                  <div className="text-sm">
                    <Etiqueta
                      texto="Cuánto valen los puntos"
                      ayuda="Cuánto descuentan al usarlos. Ejemplo: 5 puntos = $1 quiere decir que con 500 puntos el cliente tiene $100 de descuento."
                    />
                    <div className="mt-1 flex items-center gap-2">
                      <span className="relative block w-28 shrink-0">
                        <input
                          aria-label="Cantidad de puntos"
                          inputMode="numeric"
                          className={`${campo.replace("mt-1 ", "")} pr-11`}
                          value={formulario.puntosPorValor}
                          disabled={bloqueado}
                          onChange={(e) =>
                            cambiar(
                              "puntosPorValor",
                              e.target.value.replace(/\D/g, ""),
                            )
                          }
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-slate-400">
                          pts
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold text-slate-500">
                        =
                      </span>
                      <div className="min-w-0 flex-1">
                        <MoneyInput
                          label=""
                          ariaLabel="Pesos que descuentan esos puntos"
                          labelClassName="block text-sm [&>.money-input-field]:mt-0"
                          value={formulario.valorPunto}
                          disabled={bloqueado}
                          onChange={(valor) => cambiar("valorPunto", valor)}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="text-sm">
                    <Etiqueta
                      texto="Mínimo para canjear"
                      ayuda="No: el cliente puede usar sus puntos desde 1. Sí: necesita juntar al menos esa cantidad para usarlos."
                    />
                    <div className="mt-1 flex gap-2">
                      <div className="w-24 shrink-0">
                        <ProductFilterSelect
                          compact
                          label="Hay mínimo para canjear"
                          value={formulario.conMinimo ? "si" : "no"}
                          options={[
                            { value: "no", label: "No" },
                            { value: "si", label: "Sí" },
                          ]}
                          icon={<ListChecks size={16} />}
                          disabled={bloqueado}
                          onChange={(valor) =>
                            cambiar("conMinimo", valor === "si")
                          }
                        />
                      </div>
                      <span className="relative block min-w-0 flex-1">
                        <input
                          aria-label="Mínimo de puntos para canjear"
                          inputMode="numeric"
                          className={`${campo.replace("mt-1 ", "")} pr-12`}
                          value={formulario.conMinimo ? formulario.minimo : ""}
                          disabled={bloqueado || !formulario.conMinimo}
                          placeholder={
                            formulario.conMinimo ? "Cantidad" : "Sin mínimo"
                          }
                          onChange={(e) =>
                            cambiar("minimo", e.target.value.replace(/\D/g, ""))
                          }
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-slate-400">
                          pts
                        </span>
                      </span>
                    </div>
                  </div>
                  <div className="text-sm">
                    <Etiqueta
                      texto="Máximo con puntos"
                      ayuda="Hasta qué parte de una compra se puede pagar con puntos. 100 %: toda la compra. 50 %: como mucho la mitad; el resto se paga con otro medio."
                    />
                    <span className="relative block">
                      <input
                        aria-label="Parte de la compra que se paga con puntos"
                        inputMode="decimal"
                        className={`${campo} pr-8`}
                        value={formulario.tope}
                        disabled={bloqueado}
                        onChange={(e) => cambiar("tope", e.target.value)}
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3 mt-1 flex items-center text-sm text-slate-400">
                        %
                      </span>
                    </span>
                  </div>
                  <div className="text-sm">
                    <Etiqueta
                      texto="Vencimiento"
                      ayuda="Si los puntos vencen, cuánto tiempo después de sumarlos. Al usarlos se descuentan primero los que vencen antes."
                    />
                    <div className="mt-1">
                      <ProductFilterSelect
                        compact
                        label="Vencimiento de los puntos"
                        value={formulario.vencimiento}
                        options={opcionesVencimiento(formulario.vencimiento)}
                        icon={<CalendarClock size={16} />}
                        disabled={bloqueado}
                        onChange={(valor) => cambiar("vencimiento", valor)}
                      />
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="min-w-0 text-sm text-slate-600">
                  {ejemplo ? (
                    <>
                      <span className="font-medium text-slate-700">
                        Ejemplo:
                      </span>{" "}
                      {ejemplo}
                    </>
                  ) : null}
                </p>
                {puedeCambiar ? (
                  <Boton
                    variante="primario"
                    icono={<Save size={15} />}
                    disabled={guardando}
                    onClick={() => void guardar()}
                  >
                    {guardando ? "Guardando…" : "Guardar puntos"}
                  </Boton>
                ) : (
                  <p className="text-xs text-slate-500">
                    Lo cambia quien administra la empresa.
                  </p>
                )}
              </div>
              {error ? (
                <p role="alert" className="mt-2 text-sm text-rose-700">
                  {error}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
      {aviso ? (
        <StatusToast
          key={aviso.id}
          message={aviso.texto}
          onClose={() => setAviso(undefined)}
        />
      ) : null}
    </section>
  );
}
