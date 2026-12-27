import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  Clock3,
} from "lucide-react";
import {
  AutorizarEnArca,
  ElegirConexion,
  EsperarAprobacion,
  VerificarAutorizacion,
} from "./alta-fiscal-autorizacion";
import { CertificadoPropio } from "./alta-fiscal-certificado";
import { AvisosFiscales } from "./avisos-fiscales";
import { Boton } from "./boton";
import { FacturaDePrueba } from "./factura-de-prueba";
import { ActivarSucursales } from "./fiscal-activacion";
import { DatosFiscales } from "./fiscal-datos";
import { IvaDeProductos } from "./fiscal-iva";
import { PuntosDeVenta } from "./fiscal-puntos";
import {
  avisoDePausa,
  caminoDe,
  pasoActual,
  pasosDelAlta,
  type CaminoDeConexion,
  type ContextoFiscal,
  type PasoDeLaLista,
  type PasoDelAlta,
} from "./lib/alta-fiscal";
import { useEnPantalla } from "./lib/en-pantalla";

/** Qué se hace en cada paso, en una línea. */
const EXPLICACION: Record<PasoDelAlta, string> = {
  datos:
    "Copialos de la constancia de inscripción de ARCA: salen impresos en cada factura.",
  iva: "Tus facturas A y B dicen cuánto IVA lleva cada producto. Revisá que esté bien: se confirma una sola vez.",
  conexion:
    "Elegí cómo reconoce ARCA al sistema. Se puede cambiar más adelante.",
  autorizacion:
    "La hace el dueño con su clave fiscal, una sola vez. La clave se usa sólo en la página de ARCA: nunca te la pedimos.",
  aprobacion:
    "Revisamos que el CUIT sea de la empresa y hacemos nuestra parte en ARCA.",
  verificacion:
    "Le preguntamos a ARCA si ya reconoce la autorización. No se emite ninguna factura.",
  certificado:
    "Es el archivo con el que ARCA reconoce a la empresa. Se pide en su página con la clave fiscal, que nunca te pedimos.",
  puntos:
    "Es el número con el que empiezan las facturas, como 00003. Cada sucursal usa el suyo. Si venís de otro programa podés seguir con el mismo: la numeración continúa sola.",
  activacion:
    "El último paso: desde acá la empresa empieza a facturar de verdad.",
};
/** Cuando en ARCA no hay nada que hacer, se dice eso y no los pasos de siempre. */
function explicar(
  paso: PasoDelAlta,
  { ambiente, mismoCuitYaAutorizado }: ContextoFiscal["vinculo"],
) {
  const dePrueba = ambiente === "HOMOLOGATION";
  if (paso === "activacion" && dePrueba)
    return "El último paso: comprobar que ARCA autoriza las facturas de la empresa.";
  if (paso === "autorizacion" && dePrueba)
    return "En la ARCA de prueba no tenés que hacer nada: la conexión la armamos nosotros.";
  if (paso === "autorizacion" && mismoCuitYaAutorizado)
    return "En ARCA no hay que hacer nada más.";
  return EXPLICACION[paso];
}

/**
 * Alta de la facturación (SISTEMA-207): se puede dejar en cualquier momento y
 * retomar. En qué paso está lo dice el servidor, no lo que se fue tocando.
 */
export function AltaFiscal({
  tocada,
  ...contexto
}: ContextoFiscal & { tocada: { current: boolean } }) {
  const { vinculo, poner, tarea } = contexto;
  const [elegido, setElegido] = useEnPantalla<CaminoDeConexion | undefined>(
    "facturacion.camino",
    undefined,
  );
  const [vista, setVista] = useEnPantalla<PasoDelAlta | undefined>(
    "facturacion.paso",
    undefined,
  );
  const camino = caminoDe(vinculo, elegido);
  const pasos = pasosDelAlta(vinculo, camino);
  const actual = pasoActual(pasos);
  const paso =
    pasos.find(({ id, estado }) => id === vista && estado !== "despues") ??
    pasos.find(({ id }) => id === actual)!;
  const titulo = useRef<HTMLHeadingElement>(null);
  const abierto = useRef(paso.id);
  // Al cambiar de paso el teclado y el lector de pantalla siguen en el nuevo.
  useEffect(() => {
    if (abierto.current === paso.id) return;
    abierto.current = paso.id;
    titulo.current?.focus();
  }, [paso.id]);
  const abrir = (id: PasoDelAlta | undefined) => {
    if (tocada.current && id !== "datos") {
      tarea.setAviso({ ok: false, texto: "Guardá los datos antes de seguir." });
      return;
    }
    setVista(id);
  };
  /** Lo que falta, después de terminar o de volver a mirar un paso. */
  const seguir = () => abrir(undefined);
  const pausa = avisoDePausa(vinculo);

  const contenido: Record<PasoDelAlta, () => ReactNode> = {
    datos: () => (
      <DatosFiscales {...contexto} tocada={tocada} onSeguir={seguir} />
    ),
    iva: () => <IvaDeProductos {...contexto} />,
    conexion: () => (
      <ElegirConexion
        {...contexto}
        elegido={camino}
        onElegir={(nuevo) => {
          setElegido(nuevo);
          setVista(undefined);
        }}
      />
    ),
    autorizacion: () => (
      <AutorizarEnArca {...contexto} onVerDatos={() => abrir("datos")} />
    ),
    aprobacion: () => <EsperarAprobacion {...contexto} />,
    verificacion: () => (
      <VerificarAutorizacion
        {...contexto}
        onVerPasos={() => abrir("autorizacion")}
      />
    ),
    certificado: () => <CertificadoPropio {...contexto} />,
    puntos: () => (
      <PuntosDeVenta
        {...contexto}
        poner={(nuevo) => {
          poner(nuevo);
          // Con otras sucursales sin punto no se pasa solo al paso siguiente.
          setVista(
            nuevo.sucursales.some(({ punto }) => punto === null)
              ? "puntos"
              : undefined,
          );
        }}
      />
    ),
    activacion: () =>
      vinculo.prueba ? (
        <FacturaDePrueba {...contexto} />
      ) : (
        <ActivarSucursales {...contexto} />
      ),
  };
  return (
    <div className="@container space-y-5">
      {pausa && <AvisosFiscales avisos={[pausa]} />}
      <div className="grid items-start gap-5 @4xl:grid-cols-[280px_minmax(0,1fr)]">
        <Recorrido pasos={pasos} abierto={paso.id} onAbrir={abrir} />
        <section
          aria-labelledby="paso-de-facturacion"
          className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h3
            id="paso-de-facturacion"
            ref={titulo}
            tabIndex={-1}
            className="text-lg font-semibold text-slate-900 outline-none"
          >
            {paso.titulo}
          </h3>
          <p className="mb-5 mt-1 max-w-3xl text-sm leading-6 text-slate-600">
            {explicar(paso.id, vinculo)}
          </p>
          {contenido[paso.id]()}
          {paso.estado === "listo" && paso.id !== "datos" && (
            <footer className="mt-6 flex justify-end border-t border-slate-100 pt-5">
              <Boton
                variante="primario"
                icono={<ArrowRight size={15} />}
                onClick={seguir}
              >
                Continuar
              </Boton>
            </footer>
          )}
        </section>
      </div>
    </div>
  );
}

/** Los pasos a la izquierda; con poco lugar, una barra que se despliega. */
function Recorrido({
  pasos,
  abierto,
  onAbrir,
}: {
  pasos: PasoDeLaLista[];
  abierto: PasoDelAlta;
  onAbrir: (id: PasoDelAlta) => void;
}) {
  const [desplegado, setDesplegado] = useState(false);
  const id = useId();
  const numero = pasos.findIndex((paso) => paso.id === abierto) + 1;
  const listos = pasos.filter(({ estado }) => estado === "listo").length;
  return (
    <nav
      aria-label="Pasos para facturar"
      className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
    >
      <button
        type="button"
        aria-expanded={desplegado}
        aria-controls={id}
        onClick={() => setDesplegado((valor) => !valor)}
        className="flex w-full items-center gap-3 rounded-lg p-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 @4xl:hidden"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-slate-500">
            Paso {numero} de {pasos.length}
          </span>
          <span className="block text-base font-semibold text-slate-900">
            {pasos[numero - 1]?.titulo}
          </span>
          <span
            aria-hidden="true"
            className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-100"
          >
            <span
              className="block h-full rounded-full bg-teal-600"
              style={{ width: `${(listos / pasos.length) * 100}%` }}
            />
          </span>
        </span>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className={`shrink-0 text-slate-500 transition-transform motion-reduce:transition-none ${desplegado ? "rotate-180" : ""}`}
        />
      </button>
      <ol
        id={id}
        className={`space-y-1 @4xl:mt-0 @4xl:block ${desplegado ? "mt-3" : "hidden"}`}
      >
        {pasos.map((paso, indice) => (
          <Paso
            key={paso.id}
            paso={paso}
            numero={indice + 1}
            abierto={paso.id === abierto}
            onAbrir={() => {
              setDesplegado(false);
              onAbrir(paso.id);
            }}
          />
        ))}
      </ol>
    </nav>
  );
}

const CIRCULO: Record<PasoDeLaLista["estado"], string> = {
  listo: "bg-marca-970 text-marca-535",
  pendiente: "bg-teal-700 text-white",
  espera: "bg-sky-100 text-sky-800",
  problema: "bg-amber-100 text-amber-800",
  despues: "bg-slate-100 text-slate-500",
};

function Paso({
  paso: { titulo, estado, detalle },
  numero,
  abierto,
  onAbrir,
}: {
  paso: PasoDeLaLista;
  numero: number;
  abierto: boolean;
  onAbrir: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        disabled={estado === "despues"}
        aria-current={abierto ? "step" : undefined}
        onClick={onAbrir}
        className={`flex w-full items-start gap-3 rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-default ${abierto ? "border-marca-908 bg-marca-970/60" : "border-transparent enabled:hover:bg-slate-50"}`}
      >
        <span
          aria-hidden="true"
          className={`grid size-8 shrink-0 place-items-center rounded-full ${CIRCULO[estado]}`}
        >
          {estado === "listo" ? (
            <Check size={16} />
          ) : estado === "problema" ? (
            <AlertTriangle size={16} />
          ) : estado === "espera" ? (
            <Clock3 size={16} />
          ) : (
            <span className="text-sm font-bold">{numero}</span>
          )}
        </span>
        <span className="min-w-0 self-center">
          <span
            className={`block text-sm font-semibold ${estado === "despues" ? "text-slate-500" : "text-slate-900"}`}
          >
            {titulo}
            {estado === "listo" && <span className="sr-only"> (listo)</span>}
          </span>
          {detalle && (
            <span
              className={`mt-0.5 block break-words text-sm ${estado === "problema" ? "text-amber-800" : "text-slate-500"}`}
            >
              {detalle}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}
