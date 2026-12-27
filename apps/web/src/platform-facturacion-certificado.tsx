import { useState, type FormEvent, type ReactNode } from "react";
import type {
  AmbienteFiscal,
  CertificadoDelProveedor,
  ProveedorFiscal,
  PruebaDeCertificado,
} from "@gestion/contracts";
import {
  BadgeCheck,
  Download,
  FileKey2,
  FileUp,
  History,
  KeyRound,
  OctagonPause,
  Pencil,
  Play,
  PlugZap,
  RefreshCw,
  Save,
  UserRoundCheck,
  X,
} from "lucide-react";
import { Boton } from "./boton";
import { CampoDeArchivo } from "./campo-de-archivo";
import { ConfirmarConResumen } from "./confirmar-con-resumen";
import { DatoParaCopiar } from "./dato-para-copiar";
import { EsperandoArca } from "./esperando-arca";
import { StatusLabel } from "./data-table";
import { ENLACE_ARCA, EnlaceExterno } from "./guia-certificado";
import { avisoCuit, cuitValido, digitosCuit, formatearCuit } from "./lib/cuit";
import { descargar, fechaDelInstante } from "./lib/finanzas";
import { PlatformApiError } from "./lib/platform-api";
import {
  activarCertificado,
  cargarCertificado,
  frenarFacturacion,
  getSolicitudDeCertificado,
  guardarProveedorFiscal,
  prepararCertificado,
  probarCertificado,
  reanudarFacturacion,
} from "./lib/platform-arca-api";
import { pasoDelCertificado } from "./lib/platform-facturacion";
import type { TareaDelPanel } from "./lib/use-tarea-del-panel";
import {
  diasHasta,
  textoDeVencimiento,
} from "./lib/vencimiento-de-certificado";
import {
  EnArca,
  PasoNumerado,
  PasosEnArca,
  PasosNumerados,
  type EstadoDePaso,
} from "./pasos-numerados";
import { PlatformPanel } from "./platform-ui";

type Props = {
  token: string;
  estado: ProveedorFiscal;
  poner: (estado: ProveedorFiscal) => void;
  tarea: TareaDelPanel;
};

const campo =
  "mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50 disabled:bg-slate-50";

/** Nombre del Computador Fiscal si nunca se generó uno. */
const ALIAS = "facturacion";

const codigoDe = (causa: unknown) =>
  causa instanceof PlatformApiError ? causa.code : undefined;

/** La identidad con la que se firma, el certificado y el freno general. */
export function MiCertificado(props: Props) {
  const { proveedor } = props.estado;
  const identidad = (
    // Con otros datos arranca de nuevo: los campos muestran lo guardado.
    <Identidad
      key={`${proveedor?.cuit}|${proveedor?.nombre}`}
      {...props}
      proveedor={proveedor}
    />
  );
  if (!proveedor) return <div className="max-w-3xl">{identidad}</div>;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Certificado {...props} cuit={proveedor.cuit} />
      <div className="space-y-5">
        {identidad}
        <Freno {...props} />
      </div>
    </div>
  );
}

/** A nombre de quién autorizan las empresas. */
function Identidad({
  token,
  poner,
  tarea,
  proveedor,
}: Props & { proveedor: ProveedorFiscal["proveedor"] }) {
  const [editando, setEditando] = useState(!proveedor);
  const [cuit, setCuit] = useState(proveedor?.cuit ?? "");
  const [nombre, setNombre] = useState(proveedor?.nombre ?? "");
  /** El CUIT anterior ya tiene empresas: qué pasa con ellas. */
  const [otroCuit, setOtroCuit] = useState("");
  const listo = cuitValido(cuit) && nombre.trim().length >= 3;
  const guardar = (evento: FormEvent) => {
    evento.preventDefault();
    if (!listo) return;
    void tarea.hacer(async () => {
      try {
        poner(await guardarProveedorFiscal(token, { cuit, nombre }));
      } catch (causa) {
        if (codigoDe(causa) !== "OTRO_CUIT") throw causa;
        setOtroCuit((causa as Error).message);
        return;
      }
      return "Guardaste a nombre de quién te autorizan las empresas.";
    });
  };
  return (
    <PlatformPanel
      icon={<UserRoundCheck size={16} />}
      title="A nombre de quién te autorizan"
      actions={
        !editando && (
          <Boton icono={<Pencil size={15} />} onClick={() => setEditando(true)}>
            Cambiar
          </Boton>
        )
      }
    >
      {!editando ? (
        <dl className="space-y-3 text-sm">
          <Dato etiqueta="CUIT">{formatearCuit(cuit)}</Dato>
          <Dato etiqueta="Nombre en ARCA">{nombre}</Dato>
        </dl>
      ) : (
        <form onSubmit={guardar} className="space-y-4">
          <p className="text-sm leading-6 text-slate-600">
            Es el CUIT que cada empresa va a autorizar en ARCA. Escribí el
            nombre como figura ahí: es el que van a ver.
          </p>
          <label className="block text-sm font-medium text-slate-700">
            CUIT
            <input
              inputMode="numeric"
              maxLength={13}
              placeholder="20-12345678-9"
              value={formatearCuit(cuit)}
              onChange={(evento) => setCuit(digitosCuit(evento.target.value))}
              className={`${campo} font-normal tabular-nums`}
            />
            {avisoCuit(cuit) && (
              <span className="mt-1 block text-sm font-normal text-amber-800">
                {avisoCuit(cuit)}
              </span>
            )}
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Nombre o razón social
            <input
              maxLength={160}
              placeholder="Como figura en ARCA"
              value={nombre}
              onChange={(evento) => setNombre(evento.target.value)}
              className={`${campo} font-normal`}
            />
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            {proveedor && (
              <Boton
                icono={<X size={15} />}
                onClick={() => {
                  setCuit(proveedor.cuit);
                  setNombre(proveedor.nombre);
                  setEditando(false);
                }}
              >
                Cancelar
              </Boton>
            )}
            <Boton
              type="submit"
              variante="primario"
              icono={<Save size={15} />}
              disabled={!listo || tarea.enviando}
            >
              Guardar
            </Boton>
          </div>
        </form>
      )}
      {otroCuit && (
        <ConfirmarConResumen
          titulo="Cambiar el CUIT"
          icono={<UserRoundCheck size={20} />}
          renglones={[
            ["CUIT anterior", formatearCuit(proveedor?.cuit ?? "")],
            ["CUIT nuevo", formatearCuit(cuit)],
          ]}
          boton="Cambiar el CUIT"
          onClose={() => setOtroCuit("")}
          onConfirm={async () =>
            poner(
              await tarea.conIngreso(
                guardarProveedorFiscal(token, {
                  cuit,
                  nombre,
                  confirmarOtroCuit: true,
                }),
              ),
            )
          }
        >
          <p>{otroCuit}</p>
        </ConfirmarConResumen>
      )}
    </PlatformPanel>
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
    <div>
      <dt className="text-slate-500">{etiqueta}</dt>
      <dd className="mt-0.5 break-words text-base font-semibold text-slate-900">
        {children}
      </dd>
    </div>
  );
}

/** Con el certificado de prueba no se factura de verdad: se dice al lado. */
function TituloConAmbiente({
  ambiente,
  children,
}: {
  ambiente: AmbienteFiscal;
  children: ReactNode;
}) {
  const real = ambiente === "PRODUCTION";
  return (
    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
      {children}
      <span
        className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${real ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}
      >
        {real ? "Real" : "De prueba"}
      </span>
    </span>
  );
}

/** El certificado en uso, el que se está sacando y los anteriores. */
function Certificado({
  token,
  estado,
  poner,
  tarea,
  cuit,
}: Props & { cuit: string }) {
  const { enUso, preparado, anteriores, ambiente } = estado;
  const [renovando, setRenovando] = useState(false);
  const [prueba, setPrueba] = useState<{
    id: string;
    resultado?: PruebaDeCertificado;
    problema?: PlatformApiError;
  }>();
  /** Certificado que se va a empezar a usar. */
  const [elegido, setElegido] = useState<CertificadoDelProveedor>();
  const [dejaAfuera, setDejaAfuera] = useState(false);
  const probar = (id: string) =>
    tarea.hacer(async () => {
      setPrueba({ id });
      try {
        const resultado = await probarCertificado(token, id);
        setPrueba({ id, resultado });
      } catch (causa) {
        // Lo que contestó ARCA queda escrito: hay que leerlo e ir a corregirlo.
        if (!codigoDe(causa)?.startsWith("ARCA_")) throw causa;
        setPrueba({ id, problema: causa as PlatformApiError });
      }
    }, "probar");
  const probado = (id: string | undefined) => {
    if (prueba?.id !== id) return null;
    if (tarea.haciendo === "probar") return <EsperandoArca />;
    if (prueba?.problema)
      return <ProblemaDePrueba problema={prueba.problema} />;
    return prueba?.resultado && <ResultadoDePrueba prueba={prueba.resultado} />;
  };
  const sacando = !enUso || Boolean(preparado) || renovando;
  return (
    <div className="min-w-0 space-y-5">
      {enUso && (
        <PlatformPanel
          icon={<BadgeCheck size={16} />}
          title={
            <TituloConAmbiente ambiente={ambiente}>
              Certificado en uso
            </TituloConAmbiente>
          }
          description="Con él se firma cada factura de las empresas que te autorizaron."
          actions={
            <>
              <Boton
                icono={<PlugZap size={15} />}
                disabled={tarea.enviando}
                onClick={() => void probar(enUso.id)}
              >
                Probar con ARCA
              </Boton>
              {!sacando && (
                <Boton
                  variante="suave"
                  icono={<RefreshCw size={15} />}
                  onClick={() => setRenovando(true)}
                >
                  Renovar
                </Boton>
              )}
            </>
          }
        >
          <dl className="grid gap-4 text-sm sm:grid-cols-3">
            <Dato etiqueta="Computador Fiscal">{enUso.alias}</Dato>
            <Dato etiqueta="Se usa desde">
              {enUso.activado ? fechaDelInstante(enUso.activado) : "—"}
            </Dato>
            <div>
              <dt className="text-slate-500">Vencimiento</dt>
              <dd className="mt-0.5 text-base font-semibold text-slate-900">
                <Vencimiento certificado={enUso} />
              </dd>
            </div>
          </dl>
          <div className="mt-4 empty:hidden">{probado(enUso.id)}</div>
        </PlatformPanel>
      )}
      {sacando && (
        <PlatformPanel
          icon={<FileKey2 size={16} />}
          title={
            <TituloConAmbiente ambiente={ambiente}>
              {enUso ? "Renovar el certificado" : "Sacar el certificado"}
            </TituloConAmbiente>
          }
          description={
            enUso
              ? "Mientras tanto se sigue facturando con el que está en uso."
              : "Es la firma con la que el sistema se presenta ante ARCA."
          }
          actions={
            enUso &&
            !preparado && (
              <Boton
                icono={<X size={15} />}
                onClick={() => setRenovando(false)}
              >
                Dejar para después
              </Boton>
            )
          }
        >
          <Tramite
            token={token}
            estado={estado}
            cuit={cuit}
            poner={poner}
            tarea={tarea}
            onProbar={(id) => void probar(id)}
            onUsar={setElegido}
            aceptado={
              prueba?.id === preparado?.id && Boolean(prueba?.resultado)
            }
            prueba={probado(preparado?.id)}
          />
        </PlatformPanel>
      )}
      {anteriores.length > 0 && (
        <PlatformPanel
          icon={<History size={16} />}
          title="Certificados anteriores"
          description="Todavía no vencieron: si el nuevo falla, se puede volver a uno de éstos."
        >
          <ul className="divide-y divide-slate-100">
            {anteriores.map((certificado) => (
              <li
                key={certificado.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1 basis-40 text-sm">
                  <p className="font-semibold text-slate-800">
                    {certificado.alias}
                  </p>
                  <p className="mt-0.5 text-slate-500">
                    {textoDeVencimiento(certificado.vence!)}
                  </p>
                </div>
                <Boton
                  icono={<History size={15} />}
                  disabled={tarea.enviando}
                  onClick={() => setElegido(certificado)}
                >
                  Volver a usarlo
                </Boton>
              </li>
            ))}
          </ul>
        </PlatformPanel>
      )}
      {elegido && (
        <ConfirmarConResumen
          titulo="Empezar a usar este certificado"
          icono={<BadgeCheck size={20} />}
          renglones={[
            ["Computador Fiscal", elegido.alias],
            [
              "Para qué sirve",
              ambiente === "PRODUCTION"
                ? "Facturas reales"
                : "Sólo pruebas, sin validez fiscal",
            ],
            ["Vencimiento", textoDeVencimiento(elegido.vence!)],
            ...(enUso
              ? ([["Reemplaza a", enUso.alias]] as [string, string][])
              : []),
          ]}
          boton={dejaAfuera ? "Usarlo igual" : "Empezar a usarlo"}
          peligro={dejaAfuera}
          onClose={() => {
            setElegido(undefined);
            setDejaAfuera(false);
          }}
          onConfirm={async () => {
            try {
              poner(
                await tarea.conIngreso(
                  activarCertificado(token, elegido.id, dejaAfuera),
                ),
              );
            } catch (causa) {
              // La ventana queda abierta con el nombre de esas empresas.
              setDejaAfuera(codigoDe(causa) === "FALTAN_EMPRESAS");
              throw causa;
            }
            setRenovando(false);
            tarea.setAviso({
              ok: true,
              texto: "Listo: el sistema ya firma con este certificado.",
            });
          }}
        >
          <p>
            Antes se le pregunta a{" "}
            {ambiente === "PRODUCTION" ? "ARCA" : "la ARCA de prueba"} si lo
            acepta. No se emite ninguna factura.
          </p>
        </ConfirmarConResumen>
      )}
    </div>
  );
}

function Vencimiento({
  certificado,
}: {
  certificado: CertificadoDelProveedor;
}) {
  const dias = diasHasta(certificado.vence!);
  return (
    <>
      {fechaDelInstante(certificado.vence!)}
      <span className="mt-1 block">
        <StatusLabel
          large
          tone={dias <= 0 ? "danger" : dias <= 30 ? "warning" : "ok"}
        >
          {dias <= 0
            ? "Vencido"
            : dias === 1
              ? "Vence mañana"
              : `Faltan ${dias.toLocaleString("es-AR")} días`}
        </StatusLabel>
      </span>
    </>
  );
}

function ResultadoDePrueba({ prueba }: { prueba: PruebaDeCertificado }) {
  const { autorizados, faltan, padron } = prueba;
  return (
    <div
      role="status"
      className={`space-y-1.5 rounded-xl border px-4 py-3 text-sm leading-6 ${faltan.length ? "border-amber-200 bg-amber-50 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}
    >
      <p className="font-semibold">
        ARCA lo aceptó
        {autorizados === null
          ? "."
          : autorizados === 1
            ? " y puede facturar por 1 CUIT."
            : ` y puede facturar por ${autorizados} CUIT.`}
      </p>
      {faltan.length > 0 && (
        <p>
          Falta autorizarlo en ARCA para: {faltan.join(", ")}. Con este
          certificado {faltan.length === 1 ? "no facturaría" : "no facturarían"}
          .
        </p>
      )}
      <p>
        {padron
          ? "También sirve para completar los datos de una empresa con su CUIT."
          : "Para completar los datos de una empresa con su CUIT, autorizale también el servicio de constancia de inscripción. Es opcional."}
      </p>
    </div>
  );
}

export function ProblemaDePrueba({ problema }: { problema: PlatformApiError }) {
  return (
    <div
      role="alert"
      className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900"
    >
      <p className="font-semibold">
        {problema.code === "ARCA_RECHAZO"
          ? "ARCA todavía no lo acepta"
          : "ARCA no contestó"}
      </p>
      <p>{problema.message}</p>
      {problema.falla && (
        <p className="break-words text-amber-800">
          Código de ARCA: {problema.falla}
        </p>
      )}
    </div>
  );
}

/** Los tres pasos para tener un certificado nuevo. */
function Tramite({
  token,
  estado,
  cuit,
  poner,
  tarea,
  onProbar,
  onUsar,
  aceptado,
  prueba,
}: Props & {
  cuit: string;
  onProbar: (id: string) => void;
  onUsar: (certificado: CertificadoDelProveedor) => void;
  /** ARCA ya lo aceptó: lo que sigue es usarlo. */
  aceptado: boolean;
  prueba: ReactNode;
}) {
  const { preparado, enUso, ambiente, puedeGuardarClaves } = estado;
  const [alias, setAlias] = useState(enUso?.alias ?? ALIAS);
  const [texto, setTexto] = useState("");
  /** Nombre del archivo del que salió el texto. */
  const [archivo, setArchivo] = useState<string>();
  const [otra, setOtra] = useState(false);
  const paso = pasoDelCertificado(preparado);
  const renueva = Boolean(enUso && enUso.alias === (preparado?.alias ?? alias));
  const orden = { SOLICITUD: 1, CARGAR: 2, PROBAR: 3 }[paso];
  const situacion = (numero: number): EstadoDePaso =>
    numero < orden ? "hecho" : numero === orden ? "ahora" : "despues";
  const bajar = async (id: string) => {
    const { csr, filename } = await getSolicitudDeCertificado(token, id);
    descargar(filename, csr, "application/pkcs10");
  };
  const generar = async (reemplazar: boolean) => {
    const nuevo = await prepararCertificado(token, { alias, reemplazar });
    poner(nuevo);
    await bajar(nuevo.preparado!.id);
  };
  return (
    <>
      <PasosNumerados etiqueta="Pasos para sacar el certificado">
        <PasoNumerado
          numero={1}
          titulo="Generar la solicitud"
          estado={situacion(1)}
        >
          {preparado ? (
            <>
              <p className="text-sm leading-6 text-slate-600">
                Generada el {fechaDelInstante(preparado.creado)} para el
                Computador Fiscal{" "}
                <strong className="font-semibold text-slate-800">
                  {preparado.alias}
                </strong>
                .
              </p>
              <div className="flex flex-wrap gap-2">
                <Boton
                  icono={<Download size={15} />}
                  disabled={tarea.enviando}
                  onClick={() => void tarea.hacer(() => bajar(preparado.id))}
                >
                  Descargar solicitud
                </Boton>
                <Boton
                  icono={<KeyRound size={15} />}
                  onClick={() => setOtra(true)}
                >
                  Generar otra
                </Boton>
              </div>
            </>
          ) : (
            <form
              onSubmit={(evento) => {
                evento.preventDefault();
                void tarea.hacer(async () => {
                  await generar(false);
                  return "Se descargó la solicitud. Ahora llevala a ARCA.";
                });
              }}
              className="space-y-4"
            >
              <p className="text-sm leading-6 text-slate-600">
                Se crea una clave secreta, que queda cifrada en el servidor, y
                un archivo para llevar a ARCA.
              </p>
              <CampoAlias alias={alias} setAlias={setAlias} />
              {enUso && (
                <p className="text-sm leading-6 text-slate-600">
                  {renueva
                    ? "Con el mismo nombre las autorizaciones siguen valiendo: las empresas no tienen que hacer nada."
                    : `Con otro nombre hay que autorizarlo de nuevo en ARCA para cada empresa. Si dejás «${enUso.alias}», no hace falta.`}
                </p>
              )}
              {!puedeGuardarClaves && (
                <p
                  role="alert"
                  className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
                >
                  Este servidor no puede guardar la clave cifrada: falta
                  configurar el custodio fiscal.
                </p>
              )}
              <Boton
                type="submit"
                variante="primario"
                icono={<KeyRound size={15} />}
                disabled={
                  tarea.enviando || !puedeGuardarClaves || !aliasValido(alias)
                }
              >
                Generar y descargar la solicitud
              </Boton>
            </form>
          )}
        </PasoNumerado>
        <PasoNumerado
          numero={2}
          titulo="Pedir el certificado en ARCA y cargarlo"
          estado={situacion(2)}
        >
          {paso === "CARGAR" && (
            <>
              <PedirEnArca
                ambiente={ambiente}
                alias={preparado!.alias}
                renueva={renueva}
              />
              <form
                onSubmit={(evento) => {
                  evento.preventDefault();
                  void tarea.hacer(async () => {
                    poner(
                      await cargarCertificado(
                        token,
                        preparado!.id,
                        texto.trim(),
                      ),
                    );
                    setTexto("");
                    setArchivo(undefined);
                    return "Certificado cargado. Falta probarlo con ARCA.";
                  });
                }}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <CampoDeArchivo
                  etiqueta="Archivo que te dio ARCA"
                  acepta=".crt,.pem,.cer,.txt"
                  elegido={archivo}
                  disabled={tarea.enviando}
                  onElegir={(nuevo) => {
                    setArchivo(nuevo.name);
                    void nuevo.text().then(setTexto);
                  }}
                />
                <label className="block text-sm font-medium text-slate-700">
                  O pegá el texto
                  <textarea
                    rows={5}
                    spellCheck={false}
                    maxLength={24_000}
                    placeholder="-----BEGIN CERTIFICATE-----"
                    value={texto}
                    onChange={(evento) => {
                      setArchivo(undefined);
                      setTexto(evento.target.value);
                    }}
                    className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50"
                  />
                </label>
                <Boton
                  type="submit"
                  variante="primario"
                  icono={<FileUp size={15} />}
                  disabled={tarea.enviando || !texto.trim()}
                >
                  Cargar certificado
                </Boton>
              </form>
            </>
          )}
        </PasoNumerado>
        <PasoNumerado
          numero={3}
          titulo="Autorizarlo, probarlo y empezar a usarlo"
          estado={situacion(3)}
        >
          {paso === "PROBAR" && (
            <>
              <p className="text-sm text-slate-600">
                {textoDeVencimiento(preparado!.vence!)}
              </p>
              <AutorizarEnArca
                ambiente={ambiente}
                alias={preparado!.alias}
                cuit={cuit}
                renueva={renueva}
              />
              {prueba}
              <div className="flex flex-wrap gap-2">
                <Boton
                  variante={aceptado ? "secundario" : "primario"}
                  icono={<PlugZap size={15} />}
                  disabled={tarea.enviando}
                  onClick={() => onProbar(preparado!.id)}
                >
                  Probar con ARCA
                </Boton>
                <Boton
                  variante={aceptado ? "primario" : "secundario"}
                  icono={<BadgeCheck size={15} />}
                  disabled={tarea.enviando}
                  onClick={() => onUsar(preparado!)}
                >
                  Empezar a usarlo
                </Boton>
              </div>
            </>
          )}
        </PasoNumerado>
      </PasosNumerados>
      {otra && (
        <ConfirmarConResumen
          titulo="Generar otra solicitud"
          icono={<KeyRound size={20} />}
          boton="Generar otra"
          peligro
          onClose={() => setOtra(false)}
          onConfirm={() => tarea.conIngreso(generar(true))}
        >
          <p>
            La solicitud del {fechaDelInstante(preparado!.creado)} deja de
            servir, y también el certificado que hayas sacado con ella.
            {enUso && " El que está en uso no se toca."}
          </p>
          <CampoAlias alias={alias} setAlias={setAlias} />
        </ConfirmarConResumen>
      )}
    </>
  );
}

const aliasValido = (alias: string) => /^[A-Za-z0-9]{3,50}$/.test(alias);

function CampoAlias({
  alias,
  setAlias,
}: {
  alias: string;
  setAlias: (alias: string) => void;
}) {
  return (
    <label className="block max-w-md text-sm font-medium text-slate-700">
      Nombre del Computador Fiscal
      <input
        value={alias}
        maxLength={50}
        spellCheck={false}
        onChange={(evento) => setAlias(evento.target.value.trim())}
        className={`${campo} font-normal`}
      />
      <span
        className={`mt-1 block font-normal ${aliasValido(alias) ? "text-slate-500" : "text-amber-800"}`}
      >
        Letras y números, sin espacios. Así lo vas a encontrar en ARCA.
      </span>
    </label>
  );
}

/** Paso 2: dónde se pide el certificado, con los nombres de la página. */
function PedirEnArca({
  ambiente,
  alias,
  renueva,
}: {
  ambiente: AmbienteFiscal;
  alias: string;
  renueva: boolean;
}) {
  const entrar = (
    <>
      Entrá a{" "}
      <EnlaceExterno href={ENLACE_ARCA}>ARCA con tu clave</EnlaceExterno>
    </>
  );
  return (
    <>
      <DatoParaCopiar etiqueta="Nombre del Computador Fiscal" valor={alias} />
      {ambiente === "HOMOLOGATION" ? (
        <PasosEnArca
          pasos={[
            <>
              {entrar} y abrí{" "}
              <EnArca>WSASS - Autogestión Certificados Homologación</EnArca>. Si
              no está en tu lista: <EnArca>Administrador de Relaciones</EnArca>,{" "}
              <EnArca>Adherir Servicio</EnArca>, ARCA,{" "}
              <EnArca>Servicios Interactivos</EnArca>. Después salí y volvé a
              entrar.
            </>,
            renueva ? (
              <>
                Tocá <EnArca>Agregar certificado a alias</EnArca>, elegí{" "}
                <strong>{alias}</strong> y pegá el contenido de la solicitud.
              </>
            ) : (
              <>
                Tocá <EnArca>Nuevo Certificado</EnArca>. En{" "}
                <EnArca>Nombre simbólico del DN</EnArca> poné{" "}
                <strong>{alias}</strong> y pegá el contenido de la solicitud.
              </>
            ),
            <>
              Tocá{" "}
              <EnArca>
                {renueva
                  ? "Crear Certificado Adicional para el DN"
                  : "Crear DN y Obtener Certificado"}
              </EnArca>
              , copiá el resultado y pegalo acá abajo.
            </>,
          ]}
        />
      ) : (
        <PasosEnArca
          pasos={[
            <>
              {entrar} y abrí{" "}
              <EnArca>Administración de Certificados Digitales</EnArca>.
            </>,
            renueva ? (
              <>
                En <strong>{alias}</strong> tocá <EnArca>Ver</EnArca> y después{" "}
                <EnArca>Agregar Certificado</EnArca>. Subí la solicitud. No
                crees un alias nuevo.
              </>
            ) : (
              <>
                Tocá <EnArca>Agregar Alias</EnArca>, poné{" "}
                <strong>{alias}</strong> y subí la solicitud.
              </>
            ),
            <>
              Tocá <EnArca>Ver</EnArca>, <EnArca>Descargar</EnArca>, y cargá ese
              archivo acá abajo.
            </>,
          ]}
        />
      )}
    </>
  );
}

/** Paso 3: que ese certificado pueda usar la factura electrónica. */
function AutorizarEnArca({
  ambiente,
  alias,
  cuit,
  renueva,
}: {
  ambiente: AmbienteFiscal;
  alias: string;
  cuit: string;
  renueva: boolean;
}) {
  if (renueva)
    return (
      <p className="text-sm leading-6 text-slate-600">
        Como usaste el mismo nombre, en ARCA no hay que autorizar nada más.
      </p>
    );
  return ambiente === "HOMOLOGATION" ? (
    <PasosEnArca
      pasos={[
        <>
          En WSASS tocá <EnArca>Crear autorización a servicio</EnArca> y elegí{" "}
          <strong>{alias}</strong>.
        </>,
        <>
          En <EnArca>CUIT representado</EnArca> poné el tuyo,{" "}
          <strong>{formatearCuit(cuit)}</strong>, y elegí el servicio{" "}
          <strong>wsfe</strong>.
        </>,
        <>
          Tocá <EnArca>Crear Autorización de Acceso</EnArca>. Repetilo con{" "}
          <strong>ws_sr_constancia_inscripcion</strong> si querés completar los
          datos de las empresas con su CUIT.
        </>,
      ]}
    />
  ) : (
    <PasosEnArca
      pasos={[
        <>
          Abrí <EnArca>Administrador de Relaciones de Clave Fiscal</EnArca> y
          tocá <EnArca>Nueva Relación</EnArca>.
        </>,
        <>
          <EnArca>Buscar</EnArca>, ARCA, <EnArca>WebServices</EnArca>,{" "}
          <EnArca>Facturación Electrónica</EnArca>.
        </>,
        <>
          En <EnArca>Representante</EnArca> elegí el Computador Fiscal{" "}
          <strong>{alias}</strong> y confirmá. Repetilo con el servicio de
          constancia de inscripción si querés completar los datos de las
          empresas con su CUIT.
        </>,
      ]}
    />
  );
}

/** Corta la facturación de todas las que autorizaron, ante una emergencia. */
function Freno({ token, estado, poner, tarea }: Props) {
  const [abierta, setAbierta] = useState<"" | "frenar" | "reanudar">("");
  const { frenado } = estado;
  const cerrar = () => setAbierta("");
  return (
    <PlatformPanel
      icon={<OctagonPause size={16} />}
      title="Freno de emergencia"
      bodyClassName="space-y-4 p-4"
    >
      <p className="text-sm leading-6 text-slate-600">
        {frenado
          ? `Frenada desde el ${fechaDelInstante(frenado.desde)}. Al reanudar, las facturas que esperaban salen solas.`
          : "Corta la facturación de todas las empresas que te autorizaron, por ejemplo si alguien pudo haber usado tu certificado."}
      </p>
      {frenado ? (
        <Boton
          variante="primario"
          icono={<Play size={15} />}
          onClick={() => setAbierta("reanudar")}
        >
          Reanudar la facturación
        </Boton>
      ) : (
        <Boton
          variante="peligro"
          icono={<OctagonPause size={15} />}
          onClick={() => setAbierta("frenar")}
        >
          Frenar la facturación
        </Boton>
      )}
      {abierta === "reanudar" && (
        <ConfirmarConResumen
          titulo="Reanudar la facturación"
          icono={<Play size={20} />}
          iconoDelBoton={<Play size={15} />}
          boton="Reanudar"
          onClose={cerrar}
          onConfirm={async () =>
            poner(await tarea.conIngreso(reanudarFacturacion(token)))
          }
        >
          <p>
            Las empresas que te autorizaron vuelven a facturar. Las facturas que
            quedaron esperando salen solas en unos minutos.
          </p>
        </ConfirmarConResumen>
      )}
      {abierta === "frenar" && (
        <ConfirmarConResumen
          peligro
          titulo="Frenar la facturación"
          icono={<OctagonPause size={20} />}
          iconoDelBoton={<OctagonPause size={15} />}
          boton="Frenar a todas"
          motivo={{
            etiqueta: "Motivo (sólo se ve en este panel)",
            ejemplo: "Por ejemplo: hay que cambiar el certificado",
            minimo: 5,
          }}
          onClose={cerrar}
          onConfirm={async (motivo) =>
            poner(await tarea.conIngreso(frenarFacturacion(token, motivo)))
          }
        >
          <p>
            Ninguna empresa que te autorizó va a facturar hasta que la reanudes.
            Pueden seguir vendiendo: las facturas quedan esperando y salen solas
            después. Las que usan su propio certificado no se tocan.
          </p>
        </ConfirmarConResumen>
      )}
    </PlatformPanel>
  );
}
