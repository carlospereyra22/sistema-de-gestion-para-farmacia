import { useCallback, useEffect, useState } from "react";
import { HandCoins, ShoppingCart } from "lucide-react";
import type { CoberturasPendientes } from "@gestion/contracts";

import { Boton } from "./boton";
import { fechaCorta, pesos } from "./lib/finanzas";
import { nombreDeEstado, TONO_DE_ESTADO } from "./lib/optica";
import { getCoberturas, getCobro } from "./lib/optica-api";
import { useRecordado } from "./lib/recordado";
import { useUnaVez } from "./lib/una-vez";
import { useReintento } from "./lib/use-reintento";
import { SinActualizar, Vacio } from "./mascotas-workspace";
import { Marca } from "./optica-trabajo-ficha";
import { SinRespuesta } from "./sin-respuesta";
import type { SesionDeOptica } from "./trabajos-workspace";

/** Lo mismo que admite la API en una venta. */
const POR_VENTA = 50;

/** Lo que cubren las obras sociales y todavía no se les cargó. */
export function ObrasSociales({
  token,
  organizationId,
  branchId,
  onCobrar,
  onAbrir,
  onAviso,
}: SesionDeOptica) {
  const [leida, setLeida] = useRecordado<CoberturasPendientes>(
    "optica.coberturas",
    branchId,
  );
  const { fallo, setFallo, intento, reintentar } = useReintento();
  const [fuera, setFuera] = useState<ReadonlySet<string>>(new Set());
  const { enviando, unaVez } = useUnaVez();
  const leer = useCallback(
    () => getCoberturas(token, organizationId, branchId),
    [token, organizationId, branchId],
  );
  useEffect(() => {
    let vigente = true;
    void leer()
      .then((nueva) => {
        if (!vigente) return;
        setFallo(false);
        setLeida(nueva);
      })
      .catch(() => vigente && setFallo(true));
    return () => {
      vigente = false;
    };
  }, [leer, intento, setLeida, setFallo]);
  const cambiar = (id: string) =>
    setFuera((antes) => {
      const nuevos = new Set(antes);
      if (!nuevos.delete(id)) nuevos.add(id);
      return nuevos;
    });

  if (!leida?.obrasSociales.length)
    return (
      <section className="flex flex-1 flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
        <Vacio>
          {leida ? (
            "No hay nada pendiente de cargar a una obra social. Aparece acá cuando un trabajo tiene una parte cubierta."
          ) : fallo ? (
            <SinRespuesta onReintentar={reintentar} />
          ) : (
            <span className="aparece-si-tarda">Cargando…</span>
          )}
        </Vacio>
      </section>
    );
  return (
    <div className="grid gap-4">
      <p className="text-sm text-slate-600">
        Elegí los trabajos y cargáselos a la obra social en una sola venta.
        Dejala a cuenta corriente: cuando te pague, registrás el pago ahí.
      </p>
      {fallo ? <SinActualizar onReintentar={reintentar} /> : null}
      {leida.obrasSociales.map((o) => {
        const elegidos = o.trabajos.filter(({ id }) => !fuera.has(id));
        const juntos = elegidos.slice(0, POR_VENTA);
        const suma = juntos.reduce(
          (total, t) => total + BigInt(t.coberturaMinor),
          0n,
        );
        return (
          <section
            key={o.id}
            aria-label={o.name}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <header className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
              <span
                aria-hidden
                className="grid size-10 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535"
              >
                <HandCoins size={18} />
              </span>
              <div className="min-w-0 flex-1 basis-40">
                <h3 className="truncate text-base font-semibold text-slate-900">
                  {o.name}
                </h3>
                <p className="text-sm text-slate-500 tabular-nums">
                  {o.trabajos.length}{" "}
                  {o.trabajos.length === 1 ? "trabajo" : "trabajos"} ·{" "}
                  {pesos(o.totalMinor)}
                </p>
              </div>
              {onCobrar ? (
                <Boton
                  variante="primario"
                  icono={<ShoppingCart size={15} />}
                  disabled={!juntos.length || enviando}
                  onClick={() =>
                    void unaVez(async () => {
                      try {
                        onCobrar(
                          await getCobro(
                            token,
                            organizationId,
                            branchId,
                            "OBRA_SOCIAL",
                            juntos.map(({ id }) => id),
                          ),
                        );
                      } catch (causa) {
                        onAviso(
                          causa instanceof Error
                            ? causa.message
                            : "No se pudo armar la venta.",
                        );
                      }
                    })
                  }
                >
                  Cargarle {pesos(suma)}
                </Boton>
              ) : null}
            </header>
            {elegidos.length > POR_VENTA ? (
              <p className="bg-amber-50 px-4 py-2 text-sm text-amber-800">
                Van de a {POR_VENTA} por venta: se cargan los primeros y después
                seguís con el resto.
              </p>
            ) : null}
            <ul className="divide-y divide-slate-100">
              {o.trabajos.map((t) => (
                <li
                  key={t.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5"
                >
                  <input
                    type="checkbox"
                    aria-label={`Incluir el trabajo N° ${t.numero} de ${t.cliente}`}
                    checked={!fuera.has(t.id)}
                    onChange={() => cambiar(t.id)}
                    className="size-4 shrink-0 accent-teal-600"
                  />
                  <button
                    type="button"
                    onClick={() => onAbrir(t.id)}
                    className="min-w-0 flex-1 basis-48 text-left hover:text-teal-700"
                  >
                    <span className="block truncate text-sm font-medium text-slate-900">
                      N° {t.numero} · {t.cliente}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {[
                        fechaCorta(t.fecha),
                        t.afiliado ? `Afiliado ${t.afiliado}` : "Sin afiliado",
                        t.autorizacion
                          ? `Autorización ${t.autorizacion}`
                          : "Sin autorización",
                      ].join(" · ")}
                    </span>
                  </button>
                  <Marca tono={TONO_DE_ESTADO[t.estado]}>
                    {nombreDeEstado(t.estado)}
                  </Marca>
                  <span className="w-28 text-right text-sm font-medium text-slate-900 tabular-nums">
                    {pesos(t.coberturaMinor)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {leida.incompleto ? (
        <p className="text-sm text-slate-500">
          Hay más trabajos: aparecen a medida que cargás éstos.
        </p>
      ) : null}
    </div>
  );
}
