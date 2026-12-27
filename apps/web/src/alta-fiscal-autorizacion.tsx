import { useId, useRef, type ReactNode } from "react";
import type { ControlDeConexion } from "@gestion/contracts";
import {
  AlertTriangle,
  ArrowRight,
  CheckCheck,
  CircleCheck,
  Clock3,
  FileKey2,
  FileUp,
  Handshake,
  Pencil,
  PlugZap,
  RefreshCw,
} from "lucide-react";
import { Boton } from "./boton";
import { ListaDeConstancias } from "./constancias-arca";
import { DatoParaCopiar } from "./dato-para-copiar";
import { EsperandoArca } from "./esperando-arca";
import { PuntosPorCrear } from "./fiscal-puntos-por-crear";
import { ENLACE_ARCA, EnlaceExterno } from "./guia-certificado";
import type { CaminoDeConexion, ContextoFiscal } from "./lib/alta-fiscal";
import { formatearCuit } from "./lib/cuit";
import { fechaDelInstante, fechaYHora } from "./lib/finanzas";
import { puntosSinLeer } from "./lib/puntos-de-venta";
import {
  avisarAutorizacion,
  elegirModalidad,
  getConstancia,
  getVinculoArca,
  subirConstancia,
  verificarAutorizacion,
} from "./lib/vinculo-arca-api";
import { EnArca, PasosEnArca } from "./pasos-numerados";

/** Con qué se conecta la empresa. Se puede cambiar después. */
export function ElegirConexion({
  token,
  organizationId,
  vinculo,
  poner,
  tarea,
  elegido,
  onElegir,
}: ContextoFiscal & {
  /** El que ya había elegido, si vuelve a mirar el paso. */
  elegido: CaminoDeConexion | null;
  onElegir: (camino: CaminoDeConexion) => void;
}) {
  const { proveedor, mismoCuitYaAutorizado } = vinculo;
  const elegir = (camino: CaminoDeConexion) =>
    void tarea.hacer(async () => {
      poner(
        await elegirModalidad(
          token,
          organizationId,
          camino === "AUTORIZACION" ? "DELEGATED" : "OWN",
        ),
      );
      onElegir(camino);
    });
  return (
    <div className="grid gap-4 @2xl:grid-cols-2">
      <Camino
        icono={<Handshake size={20} />}
        titulo="Autorizar al sistema en ARCA"
        recomendado
        elegido={elegido === "AUTORIZACION"}
        boton={
          <Boton
            variante="primario"
            icono={<ArrowRight size={15} />}
            disabled={tarea.enviando || !proveedor}
            onClick={() => elegir("AUTORIZACION")}
          >
            Elegir autorización
          </Boton>
        }
      >
        <p>
          El dueño entra a ARCA una sola vez y autoriza a facturar por la
          empresa. No hay archivos para generar ni para renovar.
        </p>
        {!proveedor ? (
          <p className="font-medium text-amber-800">
            Todavía no está disponible. Escribinos y te avisamos.
          </p>
        ) : (
          mismoCuitYaAutorizado && (
            <p className="font-medium text-teal-800">
              Este CUIT ya está autorizado
              {mismoCuitYaAutorizado.empresa &&
                ` por ${mismoCuitYaAutorizado.empresa}`}
              : en ARCA no hay que hacer nada más.
            </p>
          )
        )}
      </Camino>
      <Camino
        icono={<FileKey2 size={20} />}
        titulo="Usar un certificado propio"
        elegido={elegido === "CERTIFICADO"}
        boton={
          <Boton
            icono={<ArrowRight size={15} />}
            disabled={tarea.enviando}
            onClick={() => elegir("CERTIFICADO")}
          >
            Elegir certificado
          </Boton>
        }
      >
        <p>
          Para quien ya tiene uno o prefiere manejarlo por su cuenta. Se pide en
          ARCA, se carga acá y hay que renovarlo cuando vence.
        </p>
      </Camino>
    </div>
  );
}

function Camino({
  icono,
  titulo,
  recomendado = false,
  elegido,
  children,
  boton,
}: {
  icono: ReactNode;
  titulo: string;
  recomendado?: boolean;
  elegido: boolean;
  children: ReactNode;
  boton: ReactNode;
}) {
  return (
    <section
      className={`flex flex-col rounded-xl border p-5 ${recomendado ? "border-marca-908 bg-marca-970/50" : "border-slate-200 bg-white"}`}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={`grid size-10 shrink-0 place-items-center rounded-xl ${recomendado ? "bg-white text-marca-535" : "bg-slate-100 text-slate-600"}`}
        >
          {icono}
        </span>
        <h4 className="min-w-0 text-base font-semibold text-slate-900">
          {titulo}
          {recomendado && (
            <span className="block text-sm font-semibold text-teal-700">
              Recomendado
            </span>
          )}
        </h4>
      </div>
      <div className="mt-3 flex-1 space-y-2 text-sm leading-6 text-slate-600">
        {children}
      </div>
      <div className="mt-5 flex min-h-10 items-center">
        {elegido ? (
          <p className="flex items-center gap-2 text-sm font-semibold text-teal-800">
            <CircleCheck size={18} aria-hidden="true" />
            Es la que elegiste
          </p>
        ) : (
          boton
        )}
      </div>
    </section>
  );
}

/** Lo que hace el dueño en ARCA, con los datos para copiar. */
export function AutorizarEnArca({
  onVerDatos,
  ...contexto
}: ContextoFiscal & {
  /** Casi siempre lo que se pide corregir es el CUIT. */
  onVerDatos?: () => void;
}) {
  const { token, organizationId, vinculo, poner, tarea } = contexto;
  const { ambiente, autorizacion, mismoCuitYaAutorizado, perfil, proveedor } =
    vinculo;
  const avisada = Boolean(autorizacion?.avisada || autorizacion?.aprobada);
  const avisar = (texto: string) =>
    void tarea.hacer(async () => {
      poner(await avisarAutorizacion(token, organizationId));
      return texto;
    });
  // En la ARCA de prueba la relación la arma quien tiene el certificado.
  const nadaEnArca =
    ambiente === "HOMOLOGATION" || Boolean(mismoCuitYaAutorizado);
  return (
    <div className="space-y-5">
      {autorizacion?.nota ? (
        <Aviso
          titulo="Hay algo para corregir"
          accion={
            onVerDatos && (
              <Boton icono={<Pencil size={15} />} onClick={onVerDatos}>
                Cambiar los datos
              </Boton>
            )
          }
        >
          {autorizacion.nota}
        </Aviso>
      ) : (
        autorizacion?.cambioDeCuit && (
          <Aviso titulo="Cambió el CUIT de la empresa">
            La autorización anterior era de otro CUIT. Hay que hacerla de nuevo
            con el {formatearCuit(perfil.cuit)}.
          </Aviso>
        )
      )}
      {nadaEnArca ? (
        <>
          <p className="text-sm leading-6 text-slate-600">
            {ambiente === "HOMOLOGATION" ? (
              autorizacion?.nota ? (
                "Cuando esté corregido, pedila de nuevo y te avisamos acá mismo."
              ) : (
                "Pedila y te avisamos acá mismo cuando esté."
              )
            ) : (
              <>
                El CUIT {formatearCuit(perfil.cuit)} ya nos autorizó
                {mismoCuitYaAutorizado?.empresa &&
                  ` por ${mismoCuitYaAutorizado.empresa}`}
                . Pedí la aprobación para esta empresa.
              </>
            )}
          </p>
          {!avisada && (
            <Boton
              variante="primario"
              icono={<CheckCheck size={15} />}
              disabled={tarea.enviando}
              onClick={() =>
                avisar("Nos llegó el pedido. Lo revisamos y te avisamos acá.")
              }
            >
              {ambiente === "HOMOLOGATION"
                ? "Pedir la conexión de prueba"
                : "Pedir la aprobación"}
            </Boton>
          )}
        </>
      ) : (
        proveedor && (
          <>
            <div className="grid gap-3 @2xl:grid-cols-2">
              <DatoParaCopiar
                etiqueta="CUIT que tenés que autorizar"
                valor={formatearCuit(proveedor.cuit)}
                copia={proveedor.cuit}
              />
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                <p className="text-sm text-slate-500">
                  Nombre que vas a ver en ARCA
                </p>
                <p className="mt-0.5 break-words text-base font-semibold text-slate-900">
                  {proveedor.nombre}
                </p>
              </div>
            </div>
            <PasosEnArca
              pasos={[
                <>
                  Entrá a <EnlaceExterno href={ENLACE_ARCA}>ARCA</EnlaceExterno>{" "}
                  con la clave fiscal del dueño y abrí{" "}
                  <EnArca>Administrador de Relaciones de Clave Fiscal</EnArca>.
                  Si es una sociedad, elegila cuando te pregunte por quién vas a
                  actuar.
                </>,
                <>
                  Tocá <EnArca>Nueva Relación</EnArca>. Ojo:{" "}
                  <EnArca>Adherir Servicio</EnArca> no sirve, porque no autoriza
                  a otra persona.
                </>,
                <>
                  Al lado de «Servicio» tocá <EnArca>Buscar</EnArca> y elegí{" "}
                  <EnArca>ARCA</EnArca>, <EnArca>WebServices</EnArca>,{" "}
                  <EnArca>Facturación Electrónica</EnArca>.
                </>,
                <>
                  Al lado de «Representante» tocá <EnArca>Buscar</EnArca>, pegá
                  el CUIT de arriba y comprobá que aparezca el nombre. Tocá{" "}
                  <EnArca>Confirmar</EnArca>, y otra vez{" "}
                  <EnArca>Confirmar</EnArca>.
                </>,
                <>
                  ARCA te muestra una constancia (formulario F3283/E). Guardala
                  y subila acá abajo.
                </>,
              ]}
            />
            <SubirConstancia {...contexto} />
            {!avisada && (
              <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
                <Boton
                  variante="primario"
                  icono={<CheckCheck size={15} />}
                  disabled={tarea.enviando}
                  onClick={() =>
                    avisar(
                      "Nos llegó tu aviso. Lo revisamos y te avisamos acá.",
                    )
                  }
                >
                  {autorizacion?.nota
                    ? "Ya lo corregí"
                    : "Ya hice la autorización"}
                </Boton>
                <p className="min-w-0 flex-1 basis-56 text-sm text-slate-500">
                  Nos avisa para revisarla. Todavía no empieza a facturar.
                </p>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}

/** Optativa: con la constancia a la vista se aprueba más rápido. */
function SubirConstancia({
  token,
  organizationId,
  vinculo,
  poner,
  tarea,
}: ContextoFiscal) {
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const constancias = vinculo.autorizacion?.constancias ?? [];
  return (
    <section className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <h4 className="text-sm font-semibold text-slate-900">
            Constancia de ARCA
          </h4>
          <p className="mt-0.5 text-sm text-slate-500">
            Una foto o el PDF. No es obligatoria, pero la aprobamos más rápido.
          </p>
        </div>
        <input
          ref={campo}
          id={id}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          aria-label="Constancia de ARCA"
          className="sr-only"
          tabIndex={-1}
          onChange={(evento) => {
            const [archivo] = evento.target.files ?? [];
            // Permite volver a elegir el mismo archivo si falló.
            evento.target.value = "";
            if (!archivo) return;
            void tarea.hacer(async () => {
              poner(await subirConstancia(token, organizationId, archivo));
              return "Subiste la constancia.";
            });
          }}
        />
        <Boton
          icono={<FileUp size={15} />}
          disabled={tarea.enviando}
          onClick={() => campo.current?.click()}
        >
          {constancias.length ? "Subir otra" : "Subir constancia"}
        </Boton>
      </div>
      {constancias.length > 0 && (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <ListaDeConstancias
            constancias={constancias}
            cuit={vinculo.perfil.cuit}
            cargar={(constancia) =>
              getConstancia(token, organizationId, constancia)
            }
          />
        </div>
      )}
    </section>
  );
}

/** Depende de la plataforma: mientras tanto se puede adelantar el punto. */
export function EsperarAprobacion(contexto: ContextoFiscal) {
  const { token, organizationId, vinculo, poner, tarea } = contexto;
  const { ambiente, autorizacion } = vinculo;
  const porCrear = puntosSinLeer(vinculo);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-sky-200 bg-sky-50 p-4">
        <Clock3
          size={22}
          aria-hidden="true"
          className="shrink-0 text-sky-700"
        />
        <div className="min-w-0 flex-1 basis-56 text-sm leading-6 text-sky-950">
          <p className="font-semibold">Estamos revisando la autorización</p>
          <p>
            {autorizacion?.avisada &&
              `Nos llegó tu ${ambiente === "HOMOLOGATION" ? "pedido" : "aviso"} el ${fechaDelInstante(autorizacion.avisada)}. `}
            Cuando la aprobemos vas a poder seguir desde acá. Podés cerrar esta
            pantalla y volver más tarde.
          </p>
        </div>
        <Boton
          icono={<RefreshCw size={15} />}
          disabled={tarea.enviando}
          onClick={() =>
            void tarea.hacer(async () => {
              const estado = await getVinculoArca(token, organizationId);
              poner(estado);
              if (estado.autorizacion?.aprobada) return "Ya está aprobada.";
              // Si pedimos corregir algo, eso ya queda a la vista.
              return estado.autorizacion?.avisada
                ? "Todavía la estamos revisando."
                : undefined;
            })
          }
        >
          Actualizar
        </Boton>
      </div>
      {ambiente === "PRODUCTION" && (
        <>
          <SubirConstancia {...contexto} />
          {porCrear.length > 0 && (
            <PuntosPorCrear
              titulo="Mientras tanto, creá el punto de venta en ARCA"
              porCrear={porCrear}
              perfil={vinculo.perfil}
            />
          )}
        </>
      )}
    </div>
  );
}

/** Qué contestó ARCA la última vez, en palabras simples. */
const CONTROL: Record<
  ControlDeConexion["resultado"],
  { titulo: string; tono: "bien" | "espera" | "problema" }
> = {
  CONECTADA: { titulo: "ARCA reconoce la autorización", tono: "bien" },
  NEGADA: { titulo: "ARCA no reconoce la autorización", tono: "problema" },
  ESPERAR: { titulo: "Hay que esperar unos minutos", tono: "espera" },
  SIN_RESPUESTA: { titulo: "No pudimos comprobarlo", tono: "espera" },
  PROVEEDOR: { titulo: "Lo estamos resolviendo nosotros", tono: "espera" },
  ERROR: { titulo: "ARCA contestó con un error", tono: "problema" },
};

const TONO = {
  bien: "border-emerald-200 bg-emerald-50 text-emerald-900",
  espera: "border-sky-200 bg-sky-50 text-sky-950",
  problema: "border-amber-200 bg-amber-50 text-amber-900",
};

export function UltimoControl({ control }: { control: ControlDeConexion }) {
  const { titulo, tono } = CONTROL[control.resultado];
  const Icono =
    tono === "bien" ? CircleCheck : tono === "espera" ? Clock3 : AlertTriangle;
  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-xl border p-4 text-sm leading-6 ${TONO[tono]}`}
    >
      <Icono size={20} aria-hidden="true" className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        <p className="font-semibold">{titulo}</p>
        {control.detalle && <p className="break-words">{control.detalle}</p>}
        <p className="opacity-80">
          Último control: {fechaYHora(control.fecha)}
        </p>
      </div>
    </div>
  );
}

/** ¿ARCA ya la reconoce? Nunca emite nada para averiguarlo. */
export function VerificarAutorizacion({
  token,
  organizationId,
  vinculo,
  poner,
  tarea,
  onVerPasos,
}: ContextoFiscal & {
  /** Volver a mirar lo que se hizo en ARCA. */
  onVerPasos?: () => void;
}) {
  const { autorizacion, modalidad, ambiente } = vinculo;
  const conectada = autorizacion?.conexion === "CONNECTED";
  const control = autorizacion?.control;
  return (
    <div className="space-y-5">
      {control ? (
        <UltimoControl control={control} />
      ) : (
        <p className="text-sm leading-6 text-slate-600">
          La autorización está aprobada. Falta comprobar que ARCA la reconozca:
          puede tardar unos minutos desde que se hizo.
        </p>
      )}
      {conectada && modalidad === "OWN" && (
        <p className="text-sm leading-6 text-slate-600">
          Hoy las facturas salen con tu certificado. Podés pasarte cuando
          quieras: el punto de venta y la numeración siguen iguales.
        </p>
      )}
      {ambiente === "PRODUCTION" &&
        control?.resultado === "NEGADA" &&
        onVerPasos && (
          <p className="text-sm leading-6 text-slate-600">
            Revisá en ARCA que la relación esté hecha con «Nueva Relación», para
            la empresa correcta y con nuestro CUIT.
          </p>
        )}
      <div className="flex flex-wrap items-center gap-2">
        {conectada && modalidad === "OWN" && (
          <Boton
            variante="primario"
            icono={<CheckCheck size={15} />}
            disabled={tarea.enviando}
            onClick={() =>
              void tarea.hacer(async () => {
                poner(
                  await elegirModalidad(token, organizationId, "DELEGATED"),
                );
                return "Desde ahora las facturas salen con la autorización.";
              })
            }
          >
            Empezar a usar la autorización
          </Boton>
        )}
        <Boton
          variante={conectada ? "secundario" : "primario"}
          icono={<PlugZap size={15} />}
          disabled={tarea.enviando || Boolean(autorizacion?.pausada)}
          onClick={() =>
            void tarea.hacer(async () => {
              const estado = await verificarAutorizacion(token, organizationId);
              poner(estado);
              return estado.autorizacion?.control?.resultado === "CONECTADA"
                ? "ARCA reconoce la autorización."
                : undefined;
            }, "verificar")
          }
        >
          Verificar con ARCA
        </Boton>
        {ambiente === "PRODUCTION" && !conectada && onVerPasos && (
          <Boton icono={<Handshake size={15} />} onClick={onVerPasos}>
            Ver los pasos en ARCA
          </Boton>
        )}
        {tarea.haciendo === "verificar" && <EsperandoArca />}
      </div>
    </div>
  );
}

export function Aviso({
  titulo,
  children,
  accion,
}: {
  titulo: string;
  children: ReactNode;
  accion?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900"
    >
      <AlertTriangle
        size={20}
        aria-hidden="true"
        className="mt-0.5 shrink-0 self-start"
      />
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-semibold">{titulo}</p>
        <div className="break-words">{children}</div>
      </div>
      {accion}
    </div>
  );
}
