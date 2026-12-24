import { useEffect, useState } from "react";
import { ArrowLeftRight, RefreshCw } from "lucide-react";
import type { ResumenEntreEmpresas as Resumen } from "@gestion/contracts";

import { Boton } from "./boton";
import { DataTable, DataTableRow } from "./data-table";
import { Espera } from "./espera";
import { Aviso, Dialogo } from "./finanzas/piezas";
import { hoyArgentina, mesDe, pesos } from "./lib/finanzas";
import {
  getResumenEntreEmpresas,
  type SucursalEnUso,
} from "./lib/transferencias-entre-empresas-api";
import { useReintento } from "./lib/use-reintento";
import { useResumenRecordado } from "./lib/use-resumen-entre-empresas";
import { ReportHelp } from "./report-states";
import { SelectorFecha } from "./selector-fecha";
import { SinRespuesta } from "./sin-respuesta";

type Fila = Resumen["empresas"][number];

/** Lo que se ve de cada empresa: columnas en la PC, renglones en el celular. */
const DATOS: {
  label: string;
  hint?: { title: string; text: string };
  destacado?: boolean;
  de: (fila: Fila) => string;
}[] = [
  { label: "Le mandaste", de: ({ enviadoMinor }) => enviadoMinor },
  { label: "Te mandó", de: ({ recibidoMinor }) => recibidoMinor },
  {
    label: "Diferencia",
    hint: {
      title: "Diferencia",
      text: "Lo que le mandaste menos lo que te mandó en estas fechas. No descuenta lo que ya se hayan pagado.",
    },
    destacado: true,
    de: ({ enviadoMinor, recibidoMinor }) =>
      (BigInt(enviadoMinor) - BigInt(recibidoMinor)).toString(),
  },
  {
    label: "En camino",
    hint: {
      title: "En camino",
      text: "Lo que le mandaste y todavía no recibió, sin importar las fechas.",
    },
    de: ({ enCaminoMinor }) => enCaminoMinor,
  },
];
const cifra = (destacado?: boolean) =>
  `whitespace-nowrap text-right tabular-nums ${destacado ? "font-semibold text-slate-800" : ""}`;

/** Cuánto se pasó con cada empresa del mismo dueño, al costo (SISTEMA-203). */
export function ResumenEntreEmpresas({
  sucursal: { token, organizationId, branchId },
  onCerrar,
}: {
  sucursal: SucursalEnUso;
  onCerrar: () => void;
}) {
  const [periodo, setPeriodo] = useState(() => mesDe(hoyArgentina()));
  const { desde, hasta } = periodo;
  const [resumen, setResumen] = useResumenRecordado(periodo);
  const [consultando, setConsultando] = useState(true);
  const { fallo, setFallo, intento, reintentar } = useReintento();
  useEffect(() => {
    let vigente = true;
    setConsultando(true);
    void getResumenEntreEmpresas(
      { token, organizationId, branchId },
      { desde, hasta },
    )
      .then((leido) => {
        if (!vigente) return;
        setResumen(leido);
        setFallo(false);
      })
      .catch(() => vigente && setFallo(true))
      .finally(() => vigente && setConsultando(false));
    return () => {
      vigente = false;
    };
  }, [
    token,
    organizationId,
    branchId,
    desde,
    hasta,
    intento,
    setResumen,
    setFallo,
  ]);
  return (
    <Dialogo
      titulo="Mercadería entre tus empresas"
      icono={<ArrowLeftRight size={18} aria-hidden />}
      ancho="lg"
      onClose={onCerrar}
    >
      <p className="text-sm text-slate-600">
        Lo que se pasaron, al costo con que salió. No son ventas.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <SelectorFecha
          label="Desde"
          value={desde}
          max={hasta}
          permitirVacio={false}
          onChange={(valor) => setPeriodo({ desde: valor, hasta })}
        />
        <SelectorFecha
          label="Hasta"
          value={hasta}
          min={desde}
          permitirVacio={false}
          onChange={(valor) => setPeriodo({ desde, hasta: valor })}
        />
      </div>
      <div className="mt-4 min-h-40">
        {!resumen ? (
          <div className="grid min-h-40 place-items-center text-sm text-slate-500">
            {fallo ? (
              <SinRespuesta onReintentar={reintentar} />
            ) : (
              <Espera>Consultando…</Espera>
            )}
          </div>
        ) : !resumen.empresas.length ? (
          <p className="grid min-h-40 place-items-center text-center text-sm text-slate-500">
            En estas fechas no hubo mercadería entre tus empresas.
          </p>
        ) : (
          <>
            <ul className="space-y-3 md:hidden">
              {resumen.empresas.map((empresa) => (
                <li
                  key={empresa.id}
                  className="rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-600"
                >
                  <p className="font-semibold text-slate-800">{empresa.name}</p>
                  <dl className="mt-2 space-y-1.5">
                    {DATOS.map(({ label, hint, destacado, de }) => (
                      <div key={label} className="flex justify-between gap-3">
                        <dt className="flex items-center gap-1">
                          {label}
                          {hint ? <ReportHelp {...hint} /> : null}
                        </dt>
                        <dd className={cifra(destacado)}>
                          {pesos(de(empresa))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
            <div className="max-md:hidden">
              <DataTable
                label="Mercadería entre empresas"
                minWidthClass="min-w-160"
                busy={consultando}
                atenuar={false}
                columns={[
                  { label: "Empresa" },
                  ...DATOS.map(({ label, hint }) => ({
                    label,
                    hint,
                    align: "right" as const,
                  })),
                ]}
              >
                {resumen.empresas.map((empresa) => (
                  <DataTableRow key={empresa.id}>
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {empresa.name}
                    </td>
                    {DATOS.map(({ label, destacado, de }) => (
                      <td
                        key={label}
                        className={`px-4 py-3 ${cifra(destacado)}`}
                      >
                        {pesos(de(empresa))}
                      </td>
                    ))}
                  </DataTableRow>
                ))}
              </DataTable>
            </div>
          </>
        )}
      </div>
      {resumen && fallo ? (
        <div className="mt-4">
          <Aviso
            tono="atencion"
            acciones={
              <Boton
                variante="suave"
                icono={<RefreshCw size={15} />}
                onClick={reintentar}
              >
                Reintentar
              </Boton>
            }
          >
            No se pudieron actualizar los datos.
          </Aviso>
        </div>
      ) : null}
      {resumen?.parcial ? (
        <p className="mt-3 text-sm text-slate-500">
          Falta lo de las sucursales a las que no entrás.
        </p>
      ) : null}
    </Dialogo>
  );
}
