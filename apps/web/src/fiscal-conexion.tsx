import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ChevronDown,
  FileKey2,
  Handshake,
  Unplug,
  Undo2,
} from "lucide-react";
import {
  AutorizarEnArca,
  EsperarAprobacion,
  VerificarAutorizacion,
} from "./alta-fiscal-autorizacion";
import { CertificadoPropio } from "./alta-fiscal-certificado";
import { Boton } from "./boton";
import { ConfirmarConResumen } from "./confirmar-con-resumen";
import { ListaDeConstancias } from "./constancias-arca";
import {
  caminoDe,
  pasosDeLaAutorizacion,
  type CaminoDeConexion,
  type ContextoFiscal,
  type PasoDelAlta,
} from "./lib/alta-fiscal";
import { formatearCuit } from "./lib/cuit";
import { useEnPantalla } from "./lib/en-pantalla";
import { fechaDelInstante } from "./lib/finanzas";
import {
  desvincularArca,
  elegirModalidad,
  getConstancia,
} from "./lib/vinculo-arca-api";
import { PasoNumerado, PasosNumerados } from "./pasos-numerados";

/**
 * Cómo se conecta la empresa que ya terminó el alta, y cómo pasar de una forma
 * a la otra sin dejar de facturar: se cambia recién cuando la nueva anda.
 */
export function ConexionConArca(contexto: ContextoFiscal) {
  const { token, organizationId, vinculo, poner, tarea } = contexto;
  const { autorizacion, certificadoPropio, modalidad, proveedor } = vinculo;
  const [elegido, setElegido] = useEnPantalla<CaminoDeConexion | undefined>(
    "facturacion.cambio-de-conexion",
    undefined,
  );
  if (modalidad === "DELEGATED")
    return (
      <div className="space-y-5">
        {autorizacion?.aprobada && autorizacion.conexion === "CONNECTED" ? (
          <Autorizada {...contexto} />
        ) : (
          <Tarjeta
            icono={<Handshake size={20} />}
            titulo="Conectar la empresa con ARCA"
          >
            <Tramite {...contexto} />
          </Tarjeta>
        )}
        <Desplegable
          icono={<FileKey2 size={18} />}
          titulo="Pasar a un certificado propio"
        >
          <CertificadoPropio {...contexto} />
          {certificadoPropio?.vigente && (
            <Boton
              className="mt-4"
              variante={
                certificadoPropio.comprobado ? "primario" : "secundario"
              }
              icono={<FileKey2 size={15} />}
              disabled={tarea.enviando}
              onClick={() =>
                void tarea.hacer(async () => {
                  poner(await elegirModalidad(token, organizationId, "OWN"));
                  setElegido(undefined);
                  return "Desde ahora las facturas salen con tu certificado.";
                })
              }
            >
              Facturar con mi certificado
            </Boton>
          )}
        </Desplegable>
      </div>
    );
  const enTramite = caminoDe(vinculo, elegido) === "AUTORIZACION";
  // Va primero si se puede hacer: debajo del certificado, la guía para renovarlo
  // la tapaba y se terminaba renovando en vez de pasar a la autorización.
  const pasarALaAutorizacion = (
    <Tarjeta
      icono={<Handshake size={20} />}
      titulo="Pasar a la autorización en ARCA"
    >
      {enTramite ? (
        <>
          <p className="mb-5 text-sm leading-6 text-slate-600">
            Seguís facturando con tu certificado hasta que ARCA reconozca la
            autorización.
          </p>
          <Tramite {...contexto} />
          <Boton
            className="mt-5"
            icono={<Undo2 size={15} />}
            disabled={tarea.enviando}
            onClick={() =>
              void tarea.hacer(async () => {
                poner(await elegirModalidad(token, organizationId, "OWN"));
                setElegido(undefined);
              })
            }
          >
            Seguir con mi certificado
          </Boton>
        </>
      ) : (
        <>
          <p className="text-sm leading-6 text-slate-600">
            {proveedor
              ? "El dueño autoriza al sistema una sola vez en ARCA y no hay que renovar nada más. El punto de venta y la numeración siguen iguales."
              : "Todavía no está disponible. Escribinos y te avisamos."}
          </p>
          {proveedor && (
            <Boton
              className="mt-4"
              variante="suave"
              icono={<ArrowRight size={15} />}
              disabled={tarea.enviando}
              onClick={() =>
                void tarea.hacer(async () => {
                  poner(
                    await elegirModalidad(token, organizationId, "DELEGATED"),
                  );
                  setElegido("AUTORIZACION");
                })
              }
            >
              Ver cómo se hace
            </Boton>
          )}
        </>
      )}
    </Tarjeta>
  );
  return (
    <div className="space-y-5">
      {proveedor && pasarALaAutorizacion}
      <CertificadoPropio {...contexto} />
      {!proveedor && pasarALaAutorizacion}
    </div>
  );
}

/** Conectada: a quién autorizó, qué contestó ARCA y cómo dejarlo. */
function Autorizada(contexto: ContextoFiscal) {
  const { token, organizationId, vinculo, poner, tarea } = contexto;
  const { autorizacion, perfil, proveedor } = vinculo;
  const [desvinculando, setDesvinculando] = useState(false);
  const { aprobada, conectadaDesde, constancias } = autorizacion!;
  return (
    <Tarjeta
      icono={<Handshake size={20} />}
      titulo="Con la autorización en ARCA"
    >
      <dl className="mb-5 grid gap-x-6 gap-y-3 text-sm @2xl:grid-cols-3">
        <Dato etiqueta="Autorizaste a">
          {proveedor
            ? `${proveedor.nombre} · CUIT ${formatearCuit(proveedor.cuit)}`
            : "—"}
        </Dato>
        <Dato etiqueta="Aprobada el">{fechaDelInstante(aprobada!)}</Dato>
        <Dato etiqueta="Conectada desde el">
          {conectadaDesde ? fechaDelInstante(conectadaDesde) : "—"}
        </Dato>
      </dl>
      <VerificarAutorizacion {...contexto} />
      {constancias.length > 0 && (
        <section className="mt-5 border-t border-slate-100 pt-5">
          <h4 className="mb-3 text-sm font-semibold text-slate-900">
            Constancias que subiste
          </h4>
          <ListaDeConstancias
            constancias={constancias}
            cuit={perfil.cuit}
            cargar={(id) => getConstancia(token, organizationId, id)}
          />
        </section>
      )}
      <footer className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
        <p className="min-w-0 flex-1 basis-56 text-sm text-slate-500">
          Si ya no vas a facturar con este sistema, desvinculá la empresa y
          revocá la autorización en ARCA.
        </p>
        <Boton
          variante="peligro"
          icono={<Unplug size={15} />}
          onClick={() => setDesvinculando(true)}
        >
          Desvincular
        </Boton>
      </footer>
      {desvinculando && (
        <ConfirmarConResumen
          peligro
          titulo="Desvincular la empresa"
          icono={<Unplug size={20} />}
          iconoDelBoton={<Unplug size={15} />}
          boton="Desvincular"
          renglones={[
            ["Empresa", perfil.razonSocial],
            ["CUIT", formatearCuit(perfil.cuit)],
          ]}
          onClose={() => setDesvinculando(false)}
          onConfirm={async () => {
            poner(await desvincularArca(token, organizationId));
            tarea.setAviso({
              ok: true,
              texto:
                "La empresa quedó desvinculada. Las facturas hechas se conservan.",
            });
          }}
        >
          <p>
            Deja de salir toda factura nueva. Las hechas se conservan y podés
            seguir vendiendo con comprobante interno.
          </p>
          <p>
            Esto no cambia nada en ARCA: para quitar el permiso también allá,
            entrá al Administrador de Relaciones, buscá la relación con
            «Consultar» y tocá «Revocar».
          </p>
        </ConfirmarConResumen>
      )}
    </Tarjeta>
  );
}

/** Autorización, aprobación y verificación, sin repetir el resto del alta. */
function Tramite(contexto: ContextoFiscal) {
  // Si ARCA no la reconoce, hay que poder revisar lo que se hizo allá.
  const [repasando, setRepasando] = useState(false);
  const pasosEnArca = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Se abren más arriba que el botón: la vista va hasta ahí.
    if (repasando) pasosEnArca.current?.focus();
  }, [repasando]);
  const contenido: Partial<Record<PasoDelAlta, () => ReactNode>> = {
    autorizacion: () => <AutorizarEnArca {...contexto} />,
    aprobacion: () => <EsperarAprobacion {...contexto} />,
    verificacion: () => (
      <VerificarAutorizacion
        {...contexto}
        onVerPasos={repasando ? undefined : () => setRepasando(true)}
      />
    ),
  };
  return (
    <PasosNumerados etiqueta="Pasos de la autorización">
      {pasosDeLaAutorizacion(contexto.vinculo).map(
        ({ id, titulo, estado, detalle }, indice) => {
          const ahora = estado !== "listo" && estado !== "despues";
          return (
            <PasoNumerado
              key={id}
              numero={indice + 1}
              titulo={titulo}
              estado={
                ahora ? "ahora" : estado === "listo" ? "hecho" : "despues"
              }
            >
              {ahora ? (
                contenido[id]!()
              ) : id === "autorizacion" && repasando ? (
                <div ref={pasosEnArca} tabIndex={-1} className="outline-none">
                  {contenido[id]!()}
                </div>
              ) : (
                estado === "listo" && (
                  <p className="text-sm text-slate-500">{detalle}</p>
                )
              )}
            </PasoNumerado>
          );
        },
      )}
    </PasosNumerados>
  );
}

function Tarjeta({
  icono,
  titulo,
  children,
}: {
  icono: ReactNode;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h3 className="mb-4 flex items-center gap-3 text-base font-semibold text-slate-900">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535"
        >
          {icono}
        </span>
        {titulo}
      </h3>
      {children}
    </section>
  );
}

/** Lo que casi nadie necesita queda cerrado y no compite con lo demás. */
function Desplegable({
  icono,
  titulo,
  children,
}: {
  icono: ReactNode;
  titulo: string;
  children: ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        aria-expanded={abierto}
        onClick={() => setAbierto((valor) => !valor)}
        className="flex w-full items-center gap-3 rounded-xl p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
      >
        <span aria-hidden="true" className="text-slate-500">
          {icono}
        </span>
        <span className="min-w-0 flex-1 text-sm font-semibold text-slate-800">
          {titulo}
        </span>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className={`shrink-0 text-slate-500 transition-transform motion-reduce:transition-none ${abierto ? "rotate-180" : ""}`}
        />
      </button>
      {abierto && <div className="px-4 pb-4">{children}</div>}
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
      <dd className="mt-0.5 break-words font-semibold text-slate-800">
        {children}
      </dd>
    </div>
  );
}
