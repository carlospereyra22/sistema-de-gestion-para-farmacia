import { useState } from "react";
import {
  Check,
  Clock3,
  Eye,
  MessageCircle,
  PackageCheck,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";
import type { AvisoDeOptica, RenglonDeAvisoDeOptica } from "@gestion/contracts";

import { Boton } from "./boton";
import { useEnPantalla } from "./lib/en-pantalla";
import { fechaCorta, hoyArgentina } from "./lib/finanzas";
import { getAvisos, marcarAviso } from "./lib/optica-api";
import { cuandoDelAviso } from "./lib/optica";
import { useUnaVez } from "./lib/una-vez";
import { useListado } from "./lib/use-listado";
import { AvisarDueno } from "./mascota-dialogos";
import { SinActualizar, Vacio } from "./mascotas-workspace";
import { Marca } from "./optica-trabajo-ficha";
import { Pagination } from "./pagination";
import { SinRespuesta } from "./sin-respuesta";
import type { SesionDeOptica } from "./trabajos-workspace";

const FILTROS: readonly {
  valor: AvisoDeOptica;
  texto: string;
  icono: LucideIcon;
  vacio: string;
}[] = [
  {
    valor: "RETIRAR",
    texto: "Listos para retirar",
    icono: PackageCheck,
    vacio: "No hay trabajos esperando que los pasen a buscar.",
  },
  {
    valor: "ATRASADOS",
    texto: "Vencen hoy o atrasados",
    icono: Clock3,
    vacio: "No hay trabajos atrasados.",
  },
  {
    valor: "RENOVAR",
    texto: "Control de la vista",
    icono: Eye,
    vacio:
      "A nadie le toca un control en estos días. Aparecen acá si al cargar la receta ponés el próximo control.",
  },
  {
    valor: "REPONER",
    texto: "Reponer lentes",
    icono: RefreshCw,
    vacio:
      "A nadie le toca reponer lentes de contacto. Aparecen acá si en el trabajo ponés cuándo reponerlos.",
  },
];

/** A quién escribirle hoy, y por qué. */
export function AvisosDeOptica({
  token,
  organizationId,
  branchId,
  onAbrir,
  onAviso,
}: SesionDeOptica) {
  const [filtro, setFiltro] = useEnPantalla<AvisoDeOptica>(
    "optica.avisos.filtro",
    "RETIRAR",
  );
  const [pagina, setPagina] = useEnPantalla("optica.avisos.pagina", 1);
  const { leida, fallo, reintentar, leer } = useListado({
    clave: "optica.avisos",
    filtro,
    pagina,
    setPagina,
    pedir: (cual, pagina) =>
      getAvisos(token, organizationId, branchId, cual, pagina),
  });
  const [avisando, setAvisando] = useState<{
    aviso: AvisoDeOptica;
    renglon: RenglonDeAvisoDeOptica;
  }>();
  const { enviando, unaVez } = useUnaVez();
  const listo = async (mensaje: string) => {
    await leer().catch(() => undefined);
    setAvisando(undefined);
    onAviso(mensaje);
  };
  const yaEsta = (aviso: AvisoDeOptica, id: string) =>
    void unaVez(async () => {
      try {
        await marcarAviso(token, organizationId, aviso, id, "DESCARTADO");
        await listo("Listo: no se avisa más por esa fecha.");
      } catch (causa) {
        onAviso(causa instanceof Error ? causa.message : "No se pudo guardar.");
      }
    });
  // Los renglones son del filtro con que se pidieron, no del recién tocado.
  const suyo = FILTROS.find(({ valor }) => valor === leida?.filtro);
  const total = leida?.total ?? 0;
  return (
    <section className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-3">
        <div
          role="tablist"
          aria-label="Por qué avisar"
          className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1"
        >
          {FILTROS.map(({ valor, texto }) => (
            <button
              key={valor}
              type="button"
              role="tab"
              aria-selected={filtro === valor}
              onClick={() => {
                setFiltro(valor);
                setPagina(1);
              }}
              className={`flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 max-sm:px-2 ${filtro === valor ? "bg-white text-teal-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
            >
              <span className="text-sm font-medium">{texto}</span>
              <span className="min-w-6 rounded bg-slate-200/70 px-1.5 text-center text-xs text-slate-600">
                {leida ? leida.cuenta[valor] : "\u00a0"}
              </span>
            </button>
          ))}
        </div>
      </div>
      {fallo && leida ? <SinActualizar onReintentar={reintentar} /> : null}
      {leida?.items.length && suyo ? (
        <ul className="flex-1 divide-y divide-slate-100">
          {leida.items.map((r) => {
            const Icono = suyo.icono;
            const cuando = cuandoDelAviso(suyo.valor, r);
            const { trabajoId } = r;
            return (
              <li
                key={r.id}
                className="flex flex-wrap items-center gap-3 px-4 py-3"
              >
                <span
                  aria-hidden
                  className="grid size-10 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535"
                >
                  <Icono size={18} />
                </span>
                <div className="min-w-0 flex-1 basis-52">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {r.cliente.name}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {r.numero ? `N° ${r.numero} · ` : ""}
                    {r.detalle}
                  </p>
                </div>
                <div className="flex-1 basis-40">
                  <Marca tono={cuando.tono}>{cuando.texto}</Marca>
                  {suyo.valor !== "ATRASADOS" ? (
                    <p
                      className={`mt-0.5 text-xs ${r.avisadoEn ? "text-emerald-700" : "text-slate-500"}`}
                    >
                      {r.avisadoEn
                        ? `Avisado el ${fechaCorta(hoyArgentina(new Date(r.avisadoEn)))}`
                        : "Sin avisar"}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {leida.puedeCambiar ? (
                    <Boton
                      variante="suave"
                      icono={<MessageCircle size={15} />}
                      onClick={() =>
                        setAvisando({ aviso: suyo.valor, renglon: r })
                      }
                    >
                      Avisar
                    </Boton>
                  ) : null}
                  {trabajoId ? (
                    <Boton
                      icono={<Eye size={15} />}
                      onClick={() => onAbrir(trabajoId)}
                    >
                      Ver trabajo
                    </Boton>
                  ) : null}
                  {leida.puedeCambiar &&
                  (suyo.valor === "RENOVAR" || suyo.valor === "REPONER") ? (
                    <Boton
                      icono={<Check size={15} />}
                      ayuda="Ya se hizo o no va: no se avisa más por esta fecha."
                      disabled={enviando}
                      onClick={() => yaEsta(suyo.valor, r.id)}
                    >
                      Ya está
                    </Boton>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Vacio>
          {suyo ? (
            suyo.vacio
          ) : fallo ? (
            <SinRespuesta onReintentar={reintentar} />
          ) : (
            <span className="aparece-si-tarda">Cargando…</span>
          )}
        </Vacio>
      )}
      <Pagination
        integrated
        total={total}
        currentPage={leida?.pagina ?? 1}
        totalPages={Math.max(1, Math.ceil(total / (leida?.porPagina ?? 20)))}
        pageSize={leida?.porPagina ?? 20}
        noun={total === 1 ? "aviso" : "avisos"}
        label="Páginas de avisos"
        onChange={setPagina}
        sinDatos={!leida}
      />
      {avisando ? (
        <AvisarDueno
          dueno={avisando.renglon.cliente}
          mensaje={avisando.renglon.mensaje}
          onCerrar={() => setAvisando(undefined)}
          onAbierto={async () => {
            const { aviso, renglon } = avisando;
            // Un atraso no se marca: se va solo cuando el trabajo llega.
            if (aviso !== "ATRASADOS")
              await marcarAviso(
                token,
                organizationId,
                aviso,
                renglon.id,
                "AVISADO",
              );
            await listo(
              aviso === "ATRASADOS" ? "Mensaje abierto." : "Aviso anotado.",
            );
          }}
        />
      ) : null}
    </section>
  );
}
