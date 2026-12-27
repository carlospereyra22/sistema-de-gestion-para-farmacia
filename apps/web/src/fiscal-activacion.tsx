import { Fragment, useEffect, useState } from "react";
import type {
  SeriesDeLaSucursal,
  SucursalFiscal,
  VinculoArca,
} from "@gestion/contracts";
import { BadgeCheck, Clock3, RefreshCw } from "lucide-react";
import { Aviso } from "./alta-fiscal-autorizacion";
import { Boton } from "./boton";
import { ConfirmarConResumen } from "./confirmar-con-resumen";
import { Espera } from "./espera";
import type { ContextoFiscal } from "./lib/alta-fiscal";
import { activateProduction } from "./lib/api";
import { formatearCuit } from "./lib/cuit";
import {
  traducirErrorDeArca,
  type ResultadoDeConexion,
} from "./lib/errores-arca";
import {
  formatearPunto,
  numeroDeComprobante,
  proximoNumero,
} from "./lib/puntos-de-venta";
import { getSeries, getVinculoArca } from "./lib/vinculo-arca-api";
import { ResultadoConexionArca } from "./resultado-conexion-arca";

/** Último paso con la ARCA real: activar cada sucursal. No emite nada. */
export function ActivarSucursales(contexto: ContextoFiscal) {
  const { vinculo } = contexto;
  const [elegida, setElegida] = useState<SucursalFiscal>();
  if (!vinculo.activacionDisponible) return <ActivacionPendiente />;
  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-slate-600">
        Antes de activar te mostramos con qué número sigue cada comprobante.
        Activar no emite ninguna factura.
      </p>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {vinculo.sucursales
          .filter(({ punto, activa }) => punto !== null && !activa)
          .map((sucursal) => (
            <li
              key={sucursal.id}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4"
            >
              <div className="min-w-0 flex-1 basis-48">
                <h4 className="break-words text-base font-semibold text-slate-900">
                  {sucursal.nombre}
                </h4>
                <p className="text-sm text-slate-500">
                  Punto de venta {formatearPunto(sucursal.punto!)}
                </p>
              </div>
              <Boton
                variante="primario"
                icono={<BadgeCheck size={15} />}
                onClick={() => setElegida(sucursal)}
              >
                Revisar y activar
              </Boton>
            </li>
          ))}
      </ul>
      {elegida && (
        <ActivarSucursal
          {...contexto}
          sucursal={elegida}
          onClose={() => setElegida(undefined)}
        />
      )}
    </div>
  );
}

/** Falta habilitar el servidor: no depende de la empresa. */
export const ActivacionPendiente = () => (
  <div className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm leading-6 text-sky-950">
    <Clock3 size={20} aria-hidden="true" className="mt-0.5 shrink-0" />
    <div>
      <p className="font-semibold">Falta un paso nuestro</p>
      <p>
        Todavía no habilitamos la facturación real. Lo que cargaste queda
        guardado y vas a poder activarla desde acá.
      </p>
    </div>
  </div>
);

/** Lee de ARCA por qué número va la sucursal y la activa. */
export function ActivarSucursal({
  token,
  organizationId,
  vinculo,
  poner,
  tarea,
  sucursal,
  onClose,
}: ContextoFiscal & { sucursal: SucursalFiscal; onClose: () => void }) {
  const [leidas, setLeidas] = useState<SeriesDeLaSucursal>();
  const [problema, setProblema] = useState<ResultadoDeConexion>();
  const [vuelta, setVuelta] = useState(0);
  const { ambiente, modalidad } = vinculo;
  useEffect(() => {
    let activo = true;
    getSeries(token, organizationId, sucursal.id)
      .then((series) => {
        if (activo) setLeidas(series);
      })
      .catch((causa: unknown) => {
        if (activo)
          setProblema(traducirErrorDeArca(causa, { modalidad, ambiente }));
      });
    return () => {
      activo = false;
    };
  }, [token, organizationId, sucursal.id, modalidad, ambiente, vuelta]);
  return (
    <ConfirmarActivacion
      sucursal={sucursal.nombre}
      perfil={vinculo.perfil}
      leidas={leidas}
      problema={problema}
      onReintentar={() => {
        setProblema(undefined);
        setVuelta((valor) => valor + 1);
      }}
      onClose={onClose}
      onConfirm={async ({ punto, series: [factura] }) => {
        await activateProduction(token, organizationId, {
          branchId: sucursal.id,
          point: punto,
          exclusive: true,
        });
        // Ya quedó activada: si falla la lectura no hay que decir que no.
        const estado = await getVinculoArca(token, organizationId).catch(
          () => undefined,
        );
        if (estado) poner(estado);
        tarea.setAviso({
          ok: true,
          texto: `${sucursal.nombre} ya puede facturar.${factura ? ` La próxima ${factura.nombre} sale con el número ${proximoNumero(punto, factura.ultimo)}.` : ""}`,
        });
      }}
    />
  );
}

/** A nombre de quién y con qué número sigue la sucursal, antes de activarla. */
export function ConfirmarActivacion({
  sucursal,
  perfil,
  leidas,
  problema,
  onReintentar,
  onConfirm,
  onClose,
}: {
  sucursal: string;
  perfil: VinculoArca["perfil"];
  /** Sin leer todavía no se puede activar: no se sabría con qué número sigue. */
  leidas?: SeriesDeLaSucursal;
  problema?: ResultadoDeConexion;
  onReintentar: () => void;
  onConfirm: (leidas: SeriesDeLaSucursal) => Promise<void>;
  onClose: () => void;
}) {
  const [nadieMas, setNadieMas] = useState(false);
  const usados = leidas?.series.filter(({ ultimo }) => ultimo > 0) ?? [];
  return (
    <ConfirmarConResumen
      titulo={`Activar la facturación en ${sucursal}`}
      icono={<BadgeCheck size={20} />}
      iconoDelBoton={<BadgeCheck size={15} />}
      boton="Activar"
      bloqueado={!leidas || (leidas.deOtroSistema && !nadieMas)}
      renglones={
        leidas && [
          ["Factura a nombre de", perfil.razonSocial],
          ["CUIT", formatearCuit(perfil.cuit)],
          ["Punto de venta", formatearPunto(leidas.punto)],
          ...leidas.series.map(({ nombre, ultimo }): [string, string] => [
            `Próxima ${nombre}`,
            proximoNumero(leidas.punto, ultimo),
          ]),
        ]
      }
      onClose={onClose}
      onConfirm={() => onConfirm(leidas!)}
    >
      <p>
        Desde que la actives, las facturas de esta sucursal tienen validez
        fiscal. Activar no emite ninguna: la primera sale con una venta.
      </p>
      {problema ? (
        <>
          <ResultadoConexionArca resultado={problema} />
          <Boton icono={<RefreshCw size={15} />} onClick={onReintentar}>
            Volver a consultar
          </Boton>
        </>
      ) : (
        !leidas && (
          <p className="min-h-10">
            <Espera>Consultando en ARCA por qué número va…</Espera>
          </p>
        )
      )}
      {leidas?.deOtroSistema && (
        <>
          <Aviso titulo="Seguís la numeración de otro programa">
            {usados.map(({ nombre, ultimo }) => (
              <Fragment key={nombre}>
                Última {nombre}:{" "}
                <span className="whitespace-nowrap tabular-nums">
                  {numeroDeComprobante(leidas.punto, ultimo)}
                </span>
                .{" "}
              </Fragment>
            ))}
            El otro programa tiene que dejar de usar este punto: si facturan los
            dos, los números se cruzan. Si lo vas a seguir usando, creá un punto
            nuevo para este sistema.
          </Aviso>
          <label className="flex cursor-pointer items-start gap-3 text-slate-700">
            <input
              type="checkbox"
              checked={nadieMas}
              onChange={(evento) => setNadieMas(evento.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-teal-700"
            />
            <span className="font-semibold text-slate-900">
              El otro programa ya no factura con este punto.
            </span>
          </label>
        </>
      )}
    </ConfirmarConResumen>
  );
}
