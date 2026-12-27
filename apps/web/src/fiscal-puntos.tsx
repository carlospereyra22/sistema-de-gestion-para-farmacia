import { useEffect, useRef, useState, type ReactNode } from "react";
import type {
  PuntosDeLaEmpresa,
  SeriesDeLaSucursal,
  SucursalFiscal,
} from "@gestion/contracts";
import { ArrowLeft, Check, Hash, RefreshCw, Store } from "lucide-react";
import { Aviso } from "./alta-fiscal-autorizacion";
import { Boton } from "./boton";
import { Espera } from "./espera";
import { PuntosPorCrear } from "./fiscal-puntos-por-crear";
import { puedePreguntarleAArca, type ContextoFiscal } from "./lib/alta-fiscal";
import { ErrorFiscal } from "./lib/api";
import {
  traducirErrorDeArca,
  type ResultadoDeConexion,
} from "./lib/errores-arca";
import {
  PUNTO_MAXIMO,
  formatearPunto,
  numeroDeComprobante,
  proximoNumero,
  puntosParaElegir,
  puntosQueNoSirven,
} from "./lib/puntos-de-venta";
import { useRecordado } from "./lib/recordado";
import { useUnaVez } from "./lib/una-vez";
import {
  asignarPunto,
  getPuntosDeArca,
  getSeries,
} from "./lib/vinculo-arca-api";
import { ProductFilterSelect } from "./product-filter-select";
import { ResultadoConexionArca } from "./resultado-conexion-arca";
import { PayableDialog } from "./supplier-payables/dialog";

/**
 * Con qué punto de venta factura cada sucursal (SISTEMA-207). Los lee de ARCA:
 * acá sólo se eligen, y se muestra cuáles faltan crear.
 */
export function PuntosDeVenta({
  token,
  organizationId,
  vinculo,
  poner,
  tarea,
  alCostado,
}: ContextoFiscal & {
  /** Estado y botones de cada sucursal, en el resumen. */
  alCostado?: (sucursal: SucursalFiscal) => ReactNode;
}) {
  const [leidos, setLeidos] = useRecordado<PuntosDeLaEmpresa>("puntos-de-arca");
  const [problema, setProblema] = useState<ResultadoDeConexion>();
  const [leyendo, setLeyendo] = useState(true);
  const [vuelta, setVuelta] = useState(0);
  const [elegida, setElegida] = useState<SucursalFiscal>();
  const { ambiente, modalidad, perfil, sucursales } = vinculo;
  const conectada = puedePreguntarleAArca(vinculo);
  useEffect(() => {
    if (!conectada) return;
    let activo = true;
    getPuntosDeArca(token, organizationId)
      .then((puntos) => {
        if (!activo) return;
        setLeidos(puntos);
        setProblema(undefined);
      })
      .catch((causa: unknown) => {
        if (activo)
          setProblema(traducirErrorDeArca(causa, { modalidad, ambiente }));
      })
      .finally(() => {
        if (activo) setLeyendo(false);
      });
    return () => {
      activo = false;
    };
  }, [
    token,
    organizationId,
    modalidad,
    ambiente,
    conectada,
    vuelta,
    setLeidos,
  ]);
  const releer = () => {
    setLeyendo(true);
    setVuelta((valor) => valor + 1);
  };
  const botonDeLeer = (texto: string, principal = false) => (
    <Boton
      variante={principal ? "suave" : "secundario"}
      icono={<RefreshCw size={15} className={leyendo ? "gira-si-tarda" : ""} />}
      onClick={releer}
    >
      {texto}
    </Boton>
  );
  const sinUso = leidos ? puntosQueNoSirven(leidos.puntos) : [];
  return (
    <div className="space-y-5">
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {sucursales.map((sucursal) => (
          <li
            key={sucursal.id}
            className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4"
          >
            <div className="flex min-w-0 flex-1 basis-56 items-start gap-3">
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535"
              >
                <Store size={19} />
              </span>
              <div className="min-w-0">
                <h4 className="break-words text-base font-semibold text-slate-900">
                  {sucursal.nombre}
                </h4>
                <p className="break-words text-sm text-slate-500">
                  {sucursal.domicilio || "Sin domicilio cargado"}
                </p>
              </div>
            </div>
            <div className="min-w-24">
              <p className="text-sm text-slate-500">Punto de venta</p>
              <p
                className={`text-base font-semibold tabular-nums ${sucursal.punto ? "text-slate-900" : "text-slate-400"}`}
              >
                {sucursal.punto ? formatearPunto(sucursal.punto) : "Sin elegir"}
              </p>
            </div>
            {alCostado?.(sucursal)}
            <Boton
              variante={sucursal.punto ? "secundario" : "primario"}
              icono={<Hash size={15} />}
              // Sin haber leído los de ARCA no hay entre qué elegir.
              disabled={!leidos || !conectada}
              onClick={() => setElegida(sucursal)}
              className="min-w-[132px]"
            >
              {sucursal.punto ? "Cambiar" : "Elegir punto"}
            </Boton>
          </li>
        ))}
      </ul>
      {!conectada && (
        <p className="text-sm text-slate-500">
          Los puntos se leen de ARCA: vas a poder cambiarlos cuando la empresa
          esté conectada.
        </p>
      )}
      {conectada && problema && (
        <div className="space-y-3">
          <ResultadoConexionArca resultado={problema} />
          {botonDeLeer("Volver a probar")}
        </div>
      )}
      {conectada && !leidos && !problema && (
        <p className="min-h-10 text-sm text-slate-500">
          <Espera>Leyendo en ARCA los puntos de la empresa…</Espera>
        </p>
      )}
      {conectada && leidos && !problema && (
        <>
          {leidos.porCrear.length > 0 ? (
            <PuntosPorCrear
              titulo={
                leidos.porCrear.length === 1
                  ? "Falta crear un punto de venta en ARCA"
                  : `Faltan crear ${leidos.porCrear.length} puntos de venta en ARCA`
              }
              porCrear={leidos.porCrear}
              perfil={perfil}
            >
              {botonDeLeer("Ya lo creé, leer de ARCA", true)}
            </PuntosPorCrear>
          ) : (
            !leidos.sinListado && botonDeLeer("Volver a leer de ARCA")
          )}
          {sinUso.length > 0 && (
            <details className="rounded-xl border border-slate-200 px-4 py-3 text-sm">
              <summary className="cursor-pointer font-medium text-slate-700">
                Otros puntos que tenés en ARCA ({sinUso.length})
              </summary>
              <ul className="mt-2 divide-y divide-slate-100">
                {sinUso.map(({ numero, motivo }) => (
                  <li key={numero} className="flex flex-wrap gap-x-4 py-2">
                    <span className="font-semibold tabular-nums text-slate-800">
                      {formatearPunto(numero)}
                    </span>
                    <span className="min-w-0 flex-1 basis-56 text-slate-600">
                      {motivo}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {elegida && leidos && (
        <ElegirPunto
          sucursal={elegida}
          puntos={leidos}
          leerSeries={(punto) =>
            getSeries(token, organizationId, elegida.id, punto)
          }
          onClose={() => setElegida(undefined)}
          onGuardar={async (pedido) => {
            poner(
              await asignarPunto(token, organizationId, elegida.id, pedido),
            );
            tarea.setAviso({
              ok: true,
              texto: `${elegida.nombre} usa el punto de venta ${formatearPunto(pedido.punto)}.`,
            });
            releer();
          }}
        />
      )}
    </div>
  );
}

type Pedido = { punto: number; exclusivo: boolean; confirmarCambio?: boolean };
type LeerSeries = (punto: number) => Promise<SeriesDeLaSucursal>;

export function ElegirPunto({
  sucursal,
  puntos,
  leerSeries,
  onGuardar,
  onClose,
}: {
  sucursal: SucursalFiscal;
  puntos: PuntosDeLaEmpresa;
  leerSeries: LeerSeries;
  onGuardar: (pedido: Pedido) => Promise<void>;
  onClose: () => void;
}) {
  const opciones = puntosParaElegir(puntos.puntos, sucursal.id);
  const [numero, setNumero] = useState(() =>
    String(
      sucursal.punto ?? (opciones.length === 1 ? opciones[0]!.numero : ""),
    ),
  );
  const [exclusivo, setExclusivo] = useState(false);
  const [error, setError] = useState("");
  /** La sucursal ya factura con otro: qué pasa si se cambia. */
  const [cambio, setCambio] = useState("");
  const { enviando, unaVez } = useUnaVez();
  const punto = Number(numero);
  const valido = Number.isInteger(punto) && punto >= 1 && punto <= PUNTO_MAXIMO;
  /** Es el que ya usa: no hay nada que cambiar. */
  const elMismo = punto === sucursal.punto;
  const cerrar = () => {
    if (!enviando) onClose();
  };
  const elegir = (valor: string) => {
    setNumero(valor);
    setError("");
    setCambio("");
  };
  return (
    <PayableDialog
      title={`Punto de venta de ${sucursal.nombre}`}
      icono={<Hash size={20} />}
      onClose={cerrar}
    >
      <form
        className="space-y-4"
        onSubmit={(evento) => {
          evento.preventDefault();
          if (!valido || !exclusivo || elMismo) return;
          void unaVez(async () => {
            setError("");
            try {
              await onGuardar({
                punto,
                exclusivo,
                ...(cambio ? { confirmarCambio: true } : {}),
              });
              onClose();
            } catch (causa) {
              if (
                causa instanceof ErrorFiscal &&
                causa.codigo === "CAMBIO_DE_PUNTO"
              )
                setCambio(causa.message);
              else
                setError(
                  causa instanceof Error
                    ? causa.message
                    : "No se pudo guardar el punto de venta.",
                );
            }
          });
        }}
      >
        {puntos.sinListado ? (
          <label className="block max-w-xs text-sm font-medium text-slate-700">
            Número del punto de venta
            <input
              type="text"
              inputMode="numeric"
              maxLength={5}
              disabled={enviando}
              value={numero}
              placeholder="1"
              onChange={(evento) =>
                elegir(evento.target.value.replace(/\D/g, ""))
              }
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50 disabled:bg-slate-50"
            />
            <span className="mt-1 block font-normal text-slate-500">
              La ARCA de prueba no informa los puntos: poné cualquier número,
              por ejemplo 1.
            </span>
          </label>
        ) : opciones.length === 0 ? (
          <Aviso titulo="No hay puntos libres">
            Todos los que tenés en ARCA están en uso o no sirven para facturar
            desde acá. Creá uno nuevo y volvé a leerlos.
          </Aviso>
        ) : (
          <div className="max-w-md text-sm font-medium text-slate-700">
            <p>Punto de venta</p>
            <div className="mt-1.5 font-normal">
              <ProductFilterSelect
                compact
                label="Punto de venta"
                icon={null}
                disabled={enviando}
                value={numero}
                options={[
                  { value: "", label: "Elegí un punto" },
                  ...opciones.map(({ numero: opcion, tipo }) => ({
                    value: String(opcion),
                    label: `${formatearPunto(opcion)} · ${tipo}`,
                  })),
                ]}
                onChange={elegir}
              />
            </div>
            {valido && (
              <ComoSigue key={punto} punto={punto} leerSeries={leerSeries} />
            )}
          </div>
        )}
        <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={exclusivo}
            disabled={enviando}
            onChange={(evento) => setExclusivo(evento.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-teal-700"
          />
          <span>
            <span className="font-semibold text-slate-900">
              Este punto lo usa sólo este sistema, en esta sucursal.
            </span>
            <span className="mt-0.5 block text-slate-500">
              Si otro programa también factura con él, las numeraciones se
              cruzan y ARCA rechaza las facturas.
            </span>
          </span>
        </label>
        {cambio && <Aviso titulo="La sucursal ya factura">{cambio}</Aviso>}
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
          >
            {error}
          </p>
        )}
        <footer className="flex flex-wrap justify-end gap-2 pt-2">
          <Boton
            icono={<ArrowLeft size={15} />}
            tecla="Esc"
            disabled={enviando}
            onClick={cerrar}
          >
            Volver
          </Boton>
          <Boton
            type="submit"
            variante={cambio ? "peligro" : "primario"}
            icono={<Check size={15} />}
            disabled={enviando || !valido || !exclusivo || elMismo}
          >
            {enviando
              ? "Un momento…"
              : cambio
                ? "Cambiar igual"
                : "Usar este punto"}
          </Boton>
        </footer>
      </form>
    </PayableDialog>
  );
}

/** Con qué número sigue el punto elegido. Lo dice ARCA: no se puede cambiar. */
function ComoSigue({
  punto,
  leerSeries,
}: {
  punto: number;
  leerSeries: LeerSeries;
}) {
  const [leidas, setLeidas] = useState<SeriesDeLaSucursal | "fallo">();
  const leer = useRef(leerSeries);
  useEffect(() => {
    let activo = true;
    leer
      .current(punto)
      .then((series) => {
        if (activo) setLeidas(series);
      })
      .catch(() => {
        if (activo) setLeidas("fallo");
      });
    return () => {
      activo = false;
    };
  }, [punto]);
  return (
    <p
      aria-live="polite"
      className="mt-2 min-h-12 font-normal leading-6 text-slate-600"
    >
      {!leidas ? (
        <Espera>Consultando en ARCA por qué número va…</Espera>
      ) : leidas === "fallo" ? (
        "No pudimos leer por qué número va. Podés elegirlo igual: la numeración la lleva ARCA."
      ) : (
        <NumeracionDelPunto leidas={leidas} />
      )}
    </p>
  );
}

/** La última factura del punto y la que sigue, para quien viene de otro programa. */
export function NumeracionDelPunto({
  leidas: { punto, series },
}: {
  leidas: SeriesDeLaSucursal;
}) {
  const [factura] = series;
  if (!factura) return null;
  const proxima = (
    <strong className="whitespace-nowrap font-semibold tabular-nums text-slate-900">
      {proximoNumero(punto, factura.ultimo)}
    </strong>
  );
  return factura.ultimo > 0 ? (
    <>
      La numeración sigue donde quedó. La última {factura.nombre} fue la{" "}
      <span className="whitespace-nowrap tabular-nums">
        {numeroDeComprobante(punto, factura.ultimo)}
      </span>{" "}
      y la próxima sale con el {proxima}.
    </>
  ) : (
    <>Todavía no tiene facturas: la primera sale con el {proxima}.</>
  );
}
