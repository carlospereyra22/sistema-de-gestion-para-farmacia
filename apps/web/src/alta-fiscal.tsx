import { useEffect, useRef, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import {
  AutorizarEnArca,
  ElegirConexion,
  EsperarAprobacion,
  VerificarAutorizacion,
} from "./alta-fiscal-autorizacion";
import { CertificadoPropio } from "./alta-fiscal-certificado";
import { PasosDelAlta } from "./alta-fiscal-pasos";
import { AvisosFiscales } from "./avisos-fiscales";
import { Boton } from "./boton";
import { StatusLabel } from "./data-table";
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
/** El color de cómo está el paso abierto. */
const TONO = {
  listo: "ok",
  pendiente: "muted",
  espera: "muted",
  problema: "warning",
  despues: "muted",
} as const;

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
      <PasosDelAlta pasos={pasos} abierto={paso.id} onAbrir={abrir} />
      <section
        aria-labelledby="paso-de-facturacion"
        className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm @4xl:p-6"
      >
        <header className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1 basis-72">
            <h3
              id="paso-de-facturacion"
              ref={titulo}
              tabIndex={-1}
              className="text-lg font-semibold text-slate-900 outline-none"
            >
              {paso.titulo}
            </h3>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
              {explicar(paso.id, vinculo)}
            </p>
          </div>
          <StatusLabel large tone={TONO[paso.estado]}>
            {paso.detalle}
          </StatusLabel>
        </header>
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
  );
}
