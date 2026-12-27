import { useEffect } from "react";
import type { EventoFiscal } from "@gestion/contracts";
import { Espera } from "./espera";
import type { ContextoFiscal } from "./lib/alta-fiscal";
import { fechaYHora } from "./lib/finanzas";
import { useRecordado } from "./lib/recordado";
import { usePage } from "./lib/use-page";
import { useReintento } from "./lib/use-reintento";
import { getHistorialFiscal } from "./lib/vinculo-arca-api";
import { Pagination } from "./pagination";
import { SinRespuesta } from "./sin-respuesta";

const POR_PAGINA = 10;

/** Qué se cambió en la facturación de la empresa, quién y cuándo. */
export function HistorialFiscal({
  token,
  organizationId,
}: Pick<ContextoFiscal, "token" | "organizationId">) {
  const [eventos, setEventos] =
    useRecordado<EventoFiscal[]>("historial-fiscal");
  const { fallo, setFallo, intento, reintentar } = useReintento();
  useEffect(() => {
    let activo = true;
    getHistorialFiscal(token, organizationId)
      .then((lista) => {
        if (activo) setEventos(lista);
      })
      .catch(() => {
        if (activo) setFallo(true);
      });
    return () => {
      activo = false;
    };
  }, [token, organizationId, intento, setEventos, setFallo]);
  if (!eventos)
    return fallo ? (
      <SinRespuesta
        motivo="No se pudo leer el historial."
        onReintentar={reintentar}
      />
    ) : (
      <p className="min-h-40 text-sm text-slate-500">
        <Espera>Leyendo el historial…</Espera>
      </p>
    );
  return <ListaDeEventos eventos={eventos} />;
}

export function ListaDeEventos({ eventos }: { eventos: EventoFiscal[] }) {
  const { current, totalPages, setPage, visible } = usePage(
    eventos,
    POR_PAGINA,
    "facturacion.historial",
  );
  if (!eventos.length)
    return (
      <p className="text-sm text-slate-500">Todavía no hubo ningún cambio.</p>
    );
  return (
    <div className="space-y-4">
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {visible.map(({ id, fecha, que, quien, sucursal }) => (
          <li
            key={id}
            className="grid gap-x-6 gap-y-0.5 px-4 py-3 text-sm @2xl:grid-cols-[150px_minmax(0,1fr)_200px]"
          >
            <span className="tabular-nums text-slate-500">
              {fechaYHora(fecha)}
            </span>
            <span className="min-w-0 break-words font-medium text-slate-800">
              {que}
              {sucursal && (
                <span className="block font-normal text-slate-500">
                  {sucursal}
                </span>
              )}
            </span>
            <span className="min-w-0 break-words text-slate-500 @2xl:text-right">
              {quien ?? "El sistema"}
            </span>
          </li>
        ))}
      </ul>
      {totalPages > 1 && (
        <Pagination
          total={eventos.length}
          currentPage={current}
          totalPages={totalPages}
          pageSize={POR_PAGINA}
          noun="cambios"
          label="Páginas del historial"
          onChange={setPage}
        />
      )}
    </div>
  );
}
