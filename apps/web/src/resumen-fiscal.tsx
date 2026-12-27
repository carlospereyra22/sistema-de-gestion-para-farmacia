import { useState, type ReactNode } from "react";
import type { SucursalFiscal } from "@gestion/contracts";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CircleAlert,
  FlaskConical,
  Hash,
  History,
  PlugZap,
} from "lucide-react";
import { AvisosFiscales } from "./avisos-fiscales";
import { Boton } from "./boton";
import { StatusLabel } from "./data-table";
import { FacturaDePrueba } from "./factura-de-prueba";
import { Pestanas } from "./finanzas/piezas";
import { ActivacionPendiente, ActivarSucursal } from "./fiscal-activacion";
import { ComprobanteHabitual } from "./fiscal-comprobante-habitual";
import { ConexionConArca } from "./fiscal-conexion";
import { DatosFiscales } from "./fiscal-datos";
import { HistorialFiscal } from "./fiscal-historial";
import { IvaDeProductos } from "./fiscal-iva";
import { PuntosDeVenta } from "./fiscal-puntos";
import {
  avisosDeFacturacion,
  type ContextoFiscal,
  type SeccionFiscal,
} from "./lib/alta-fiscal";
import { formatearCuit } from "./lib/cuit";
import { NOMBRE_DE_CONDICION } from "./lib/datos-fiscales";
import { useEnPantalla } from "./lib/en-pantalla";
import { fechaDelInstante } from "./lib/finanzas";

/** La facturación de una empresa que ya terminó el alta (SISTEMA-207). */
export function ResumenFiscal({
  tocada,
  ...contexto
}: ContextoFiscal & { tocada: { current: boolean } }) {
  const { vinculo, tarea } = contexto;
  const [elegida, setElegida] = useEnPantalla<SeccionFiscal>(
    "facturacion.seccion",
    "puntos",
  );
  const [activando, setActivando] = useState<SucursalFiscal>();
  const avisos = avisosDeFacturacion(vinculo);
  // «Factura de prueba» sólo está con la ARCA de prueba.
  const seccion = elegida === "prueba" && !vinculo.prueba ? "puntos" : elegida;
  const ir = (nueva: SeccionFiscal) => {
    if (tocada.current && nueva !== "datos")
      tarea.setAviso({ ok: false, texto: "Guardá los datos antes de seguir." });
    else setElegida(nueva);
  };
  const faltaActivar =
    !vinculo.prueba &&
    vinculo.sucursales.some(({ punto, activa }) => punto !== null && !activa);
  const secciones: Record<SeccionFiscal, () => ReactNode> = {
    puntos: () => (
      <div className="space-y-5">
        {faltaActivar && !vinculo.activacionDisponible && (
          <ActivacionPendiente />
        )}
        <PuntosDeVenta
          {...contexto}
          alCostado={
            vinculo.prueba
              ? undefined
              : (sucursal) => (
                  <>
                    <div className="min-w-52">
                      <EstadoDeSucursal sucursal={sucursal} />
                    </div>
                    {sucursal.punto !== null &&
                      !sucursal.activa &&
                      vinculo.activacionDisponible && (
                        <Boton
                          variante="primario"
                          icono={<BadgeCheck size={15} />}
                          onClick={() => setActivando(sucursal)}
                        >
                          Activar
                        </Boton>
                      )}
                  </>
                )
          }
        />
        <ComprobanteHabitual {...contexto} />
        {activando && (
          <ActivarSucursal
            {...contexto}
            sucursal={activando}
            onClose={() => setActivando(undefined)}
          />
        )}
      </div>
    ),
    datos: () => (
      <div className="space-y-6">
        <DatosFiscales {...contexto} tocada={tocada} />
        {vinculo.iva && (
          <section
            aria-labelledby="iva-de-los-productos"
            className="border-t border-slate-100 pt-6"
          >
            <h4
              id="iva-de-los-productos"
              className="mb-4 text-base font-semibold text-slate-900"
            >
              IVA de tus productos
            </h4>
            <IvaDeProductos {...contexto} />
          </section>
        )}
      </div>
    ),
    conexion: () => <ConexionConArca {...contexto} />,
    prueba: () => <FacturaDePrueba {...contexto} />,
    historial: () => <HistorialFiscal {...contexto} />,
  };
  return (
    <div className="@container space-y-5">
      <Estado
        vinculo={vinculo}
        frenada={avisos.some(({ tono }) => tono === "rose")}
      />
      <AvisosFiscales avisos={avisos} abierta={seccion} onIr={ir} />
      <Pestanas<SeccionFiscal>
        etiqueta="Facturación electrónica"
        valor={seccion}
        onChange={ir}
        opciones={[
          { id: "puntos", label: "Puntos de venta", icono: <Hash size={16} /> },
          {
            id: "datos",
            label: "Datos fiscales",
            icono: <Building2 size={16} />,
          },
          {
            id: "conexion",
            label: "Conexión con ARCA",
            icono: <PlugZap size={16} />,
          },
          ...(vinculo.prueba
            ? [
                {
                  id: "prueba" as const,
                  label: "Factura de prueba",
                  icono: <FlaskConical size={16} />,
                },
              ]
            : []),
          { id: "historial", label: "Historial", icono: <History size={16} /> },
        ]}
      />
      {seccion === "conexion" || seccion === "historial" ? (
        secciones[seccion]()
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          {secciones[seccion]()}
        </section>
      )}
    </div>
  );
}

function EstadoDeSucursal({ sucursal }: { sucursal: SucursalFiscal }) {
  if (sucursal.activa)
    return (
      <StatusLabel large tone="ok">
        Factura desde el {fechaDelInstante(sucursal.activa)}
      </StatusLabel>
    );
  return (
    <StatusLabel large tone={sucursal.punto === null ? "muted" : "warning"}>
      {sucursal.punto === null ? "No factura" : "Falta activarla"}
    </StatusLabel>
  );
}

/** En una mirada: si factura, con qué CUIT y si quedó algo sin salir. */
function Estado({
  vinculo: { autorizacion, modalidad, perfil, prueba, sinResolver, sucursales },
  frenada,
}: Pick<ContextoFiscal, "vinculo"> & { frenada: boolean }) {
  const navegar = useNavigate();
  const listas = sucursales.filter(({ activa, punto }) =>
    prueba ? punto !== null : activa,
  ).length;
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-4">
        <span
          aria-hidden="true"
          className={`grid size-12 shrink-0 place-items-center rounded-xl ${frenada ? "bg-rose-50 text-rose-600" : "bg-marca-970 text-marca-535"}`}
        >
          {frenada ? <CircleAlert size={24} /> : <BadgeCheck size={24} />}
        </span>
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="text-lg font-semibold text-slate-900">
            {frenada
              ? "No se puede facturar"
              : prueba
                ? "Lista para vender en modo prueba"
                : "Facturando"}
          </h3>
          <p className="mt-0.5 break-words text-sm text-slate-600">
            {perfil.razonSocial && `${perfil.razonSocial} · `}
            <span className="whitespace-nowrap">
              {`CUIT ${formatearCuit(perfil.cuit) || "sin cargar"}`}
            </span>
            {NOMBRE_DE_CONDICION[perfil.condicionIva] &&
              ` · ${NOMBRE_DE_CONDICION[perfil.condicionIva]}`}
          </p>
        </div>
        {!frenada && (
          <Boton
            icono={<ArrowRight size={15} />}
            ayuda="Al cobrar, elegí «Factura» en lugar de «Comprobante interno»."
            onClick={() => void navegar("/?pagina=ventas")}
          >
            Ir a Ventas
          </Boton>
        )}
      </div>
      <dl className="mt-5 grid gap-4 border-t border-slate-100 pt-5 text-sm @2xl:grid-cols-3">
        <Dato etiqueta="Conexión con ARCA">
          {modalidad === "DELEGATED"
            ? autorizacion?.aprobada
              ? "Con la autorización"
              : "Sin terminar"
            : "Con tu certificado"}
        </Dato>
        <Dato etiqueta={prueba ? "Con punto de venta" : "Facturando"}>
          {listas} de {sucursales.length}{" "}
          {sucursales.length === 1 ? "sucursal" : "sucursales"}
        </Dato>
        <Dato etiqueta="Facturas sin terminar">
          {sinResolver === 0 ? "Ninguna" : `${sinResolver} en proceso`}
        </Dato>
      </dl>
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
    <div className="min-w-0">
      <dt className="text-slate-500">{etiqueta}</dt>
      <dd className="mt-0.5 break-words text-base font-semibold text-slate-900">
        {children}
      </dd>
    </div>
  );
}
