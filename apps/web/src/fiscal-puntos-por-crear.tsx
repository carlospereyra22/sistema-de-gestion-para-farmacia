import type { ReactNode } from "react";
import type { VinculoArca } from "@gestion/contracts";
import { Check, Copy } from "lucide-react";
import { Boton } from "./boton";
import { ENLACE_ARCA, EnlaceExterno } from "./guia-certificado";
import {
  DOMICILIO_DEL_LOCAL,
  DONDE_SE_CREAN,
  numeroLibre,
  textoParaElContador,
  type PuntoParaCrear,
} from "./lib/puntos-de-venta";
import { useCopiar } from "./lib/use-copiar";
import { EnArca, PasosEnArca } from "./pasos-numerados";

/** Puntos de venta que faltan en ARCA, con los datos para cargarlos allá. */
export function PuntosPorCrear({
  titulo,
  porCrear,
  perfil,
  children,
}: {
  titulo: string;
  porCrear: readonly PuntoParaCrear[];
  perfil: VinculoArca["perfil"];
  /** Botón para seguir cuando ya están creados. */
  children?: ReactNode;
}) {
  const { estado, copiar } = useCopiar();
  const [administracion, , abm, agregar] = DONDE_SE_CREAN;
  return (
    <section className="space-y-4 rounded-xl border border-slate-200 p-4">
      <div>
        <h4 className="text-base font-semibold text-slate-900">{titulo}</h4>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          Se hace una sola vez y puede hacerlo tu contador. ARCA pide crearlo al
          menos 3 días hábiles antes de empezar a usarlo.
        </p>
      </div>
      <PasosEnArca
        pasos={[
          <>
            Entrá a <EnlaceExterno href={ENLACE_ARCA}>ARCA</EnlaceExterno>, abrí{" "}
            <EnArca>{administracion}</EnArca> y elegí la empresa.
          </>,
          <>
            Tocá <EnArca>{abm}</EnArca> y después <EnArca>{agregar}</EnArca>.
          </>,
          <>
            Cargá estos datos y confirmá. El nombre del sistema puede variar un
            poco: buscá el que diga lo mismo.
          </>,
        ]}
      />
      <ul className="space-y-3">
        {porCrear.map(
          ({ sucursalId, sucursal, numero, sistema, domicilio }, indice) => (
            <li
              key={sucursalId}
              className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
            >
              {porCrear.length > 1 && (
                <p className="mb-2 font-semibold text-slate-900">{sucursal}</p>
              )}
              <dl className="grid gap-x-6 gap-y-2 text-sm @2xl:grid-cols-[auto_minmax(0,1fr)]">
                <Dato etiqueta="Número">{numero ?? numeroLibre(indice)}</Dato>
                <Dato etiqueta="Sistema">{sistema}</Dato>
                <Dato etiqueta="Domicilio">
                  {domicilio || DOMICILIO_DEL_LOCAL}
                </Dato>
              </dl>
            </li>
          ),
        )}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Boton
          icono={
            estado === "copiado" ? <Check size={15} /> : <Copy size={15} />
          }
          onClick={() => void copiar(textoParaElContador(porCrear, perfil))}
        >
          {estado === "copiado"
            ? "Copiado"
            : estado === "fallo"
              ? "No se pudo copiar"
              : "Copiar para mi contador"}
        </Boton>
        {children}
      </div>
    </section>
  );
}

function Dato({
  etiqueta,
  children,
}: {
  etiqueta: string;
  children: ReactNode;
}) {
  return (
    <>
      <dt className="text-slate-500 max-@2xl:-mb-2">{etiqueta}</dt>
      <dd className="min-w-0 break-words font-semibold text-slate-800">
        {children}
      </dd>
    </>
  );
}
