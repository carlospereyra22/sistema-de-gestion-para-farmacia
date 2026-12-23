import { useEffect, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  KeyRound,
  Languages,
  MessageCircle,
  Save,
  Send,
  Smartphone,
  X,
  Zap,
} from "lucide-react";

import { Boton } from "./boton";
import {
  getWhatsapp,
  guardarWhatsapp,
  probarWhatsapp,
  type ConfiguracionWhatsapp,
} from "./lib/fichas-api";
import { useTextosDelRubro } from "./lib/empresas";
import { armarMensaje, PLANTILLA_SUGERIDA } from "./lib/seguimientos";
import { ProductFilterSelect } from "./product-filter-select";
import {
  EditorDeMensaje,
  Interruptor,
  VistaPrevia,
} from "./seguimientos-cliente";
import { PayableDialog, field } from "./supplier-payables/dialog";
import { Espera } from "./espera";

const DIAS_ANTES = [
  [0, "El mismo día"],
  [1, "1 día antes"],
  [2, "2 días antes"],
  [3, "3 días antes"],
  [5, "5 días antes"],
  [7, "1 semana antes"],
] as const;
const HORAS = Array.from({ length: 14 }, (_, i) => i + 7).map((h) => ({
  value: String(h),
  label: `Desde las ${h} h`,
}));

/**
 * Idiomas en que se aprueba la plantilla en Meta: tiene que ser el mismo que
 * se eligió al crearla. Español (Argentina) es el de siempre.
 */
const IDIOMAS = [
  { value: "es_AR", label: "Español (Argentina)" },
  { value: "es", label: "Español" },
  { value: "es_ES", label: "Español (España)" },
  { value: "es_MX", label: "Español (México)" },
  { value: "pt_BR", label: "Portugués (Brasil)" },
  { value: "en_US", label: "Inglés (Estados Unidos)" },
];

/** Los idiomas, con el guardado aunque no esté en la lista. */
function opcionesDeIdioma(actual: string) {
  return IDIOMAS.some((i) => i.value === actual)
    ? IDIOMAS
    : [...IDIOMAS, { value: actual, label: actual }];
}

/** Para que el navegador no complete el token ni el número con claves guardadas. */
const SIN_AUTOCOMPLETAR = {
  autoComplete: "off",
  "data-1p-ignore": true,
  "data-lpignore": "true",
} as const;

function mananaEnArgentina() {
  return new Date(Date.now() + 86_400_000).toLocaleDateString("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  });
}

function Paso({
  numero,
  titulo,
  detalle,
}: {
  numero: number;
  titulo: string;
  detalle: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-teal-50 text-sm font-semibold text-teal-700">
        {numero}
      </span>
      <div>
        <h3 className="text-base font-semibold text-slate-800">{titulo}</h3>
        <p className="mt-0.5 text-sm text-slate-500">{detalle}</p>
      </div>
    </div>
  );
}

function Estado({ tono, children }: { tono: "ok" | "nada"; children: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-semibold ${tono === "ok" ? "text-emerald-700" : "text-slate-500"}`}
    >
      {tono === "ok" ? <CheckCircle2 size={13} aria-hidden /> : null}
      {children}
    </span>
  );
}

function Forma({
  icono,
  titulo,
  estado,
  children,
}: {
  icono: ReactNode;
  titulo: string;
  estado: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="h-full rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-700">
          {icono}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <p className="text-sm font-semibold text-slate-800">{titulo}</p>
            {estado}
          </div>
          <div className="mt-1 text-sm text-slate-600">{children}</div>
        </div>
      </div>
    </div>
  );
}

/**
 * WhatsApp de la farmacia para los seguimientos (SISTEMA-163): el mensaje que
 * reciben los clientes, cuándo y cómo les llega. A mano desde el celular
 * siempre; solo, si la farmacia carga su cuenta de WhatsApp Business.
 * Cambiarlo pide ORGANIZATION_MANAGE; el resto lo ve.
 */
export function ConfiguracionDeWhatsapp({
  token,
  organizationId,
  onCerrar,
  onGuardado,
}: {
  token: string;
  organizationId: string;
  onCerrar: () => void;
  onGuardado: (mensaje: string) => void;
}) {
  const t = useTextosDelRubro();
  const cuerpoDeLaPlantilla = `${t(PLANTILLA_SUGERIDA.saludo)}${PLANTILLA_SUGERIDA.resto}`;
  const [config, setConfig] = useState<ConfiguracionWhatsapp>();
  const [mensaje, setMensaje] = useState("");
  const [diasAntes, setDiasAntes] = useState(1);
  const [automatico, setAutomatico] = useState(false);
  const [hora, setHora] = useState(10);
  const [numero, setNumero] = useState("");
  const [clave, setClave] = useState("");
  const [quitarClave, setQuitarClave] = useState(false);
  const [plantilla, setPlantilla] = useState("");
  const [idioma, setIdioma] = useState("es_AR");
  const [datosAbiertos, setDatosAbiertos] = useState(false);
  const [ayuda, setAyuda] = useState(false);
  const [prueba, setPrueba] = useState("+54 9 ");
  const [aviso, setAviso] = useState<{ tono: "ok" | "error"; texto: string }>();
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let activo = true;
    void getWhatsapp(token, organizationId)
      .then((leido) => {
        if (!activo) return;
        setConfig(leido);
        setMensaje(leido.mensaje);
        setDiasAntes(leido.diasAntes);
        setAutomatico(leido.automatico);
        setHora(leido.hora);
        setNumero(leido.phoneNumberId ?? "");
        setPlantilla(leido.plantilla ?? "");
        setIdioma(leido.idioma);
      })
      .catch((causa: unknown) => {
        if (activo)
          setAviso({
            tono: "error",
            texto:
              causa instanceof Error ? causa.message : "No se pudo cargar.",
          });
      });
    return () => {
      activo = false;
    };
  }, [token, organizationId]);

  const puede = config?.puedeConfigurar ?? false;
  const cuentaCompleta = Boolean(
    numero.trim() &&
    plantilla.trim() &&
    (clave.trim() || (config?.tokenCargado && !quitarClave)),
  );

  const guardar = async () => {
    setOcupado(true);
    setAviso(undefined);
    try {
      await guardarWhatsapp(token, organizationId, {
        mensaje,
        diasAntes,
        automatico,
        hora,
        phoneNumberId: numero.trim() || null,
        plantilla: plantilla.trim() || null,
        idioma: idioma.trim() || "es_AR",
        ...(clave.trim() ? { token: clave.trim() } : {}),
        ...(quitarClave ? { quitarToken: true } : {}),
      });
      onGuardado("Configuración de WhatsApp guardada.");
    } catch (causa) {
      setAviso({
        tono: "error",
        texto: causa instanceof Error ? causa.message : "No se pudo guardar.",
      });
      setOcupado(false);
    }
  };

  const probar = async () => {
    setOcupado(true);
    setAviso(undefined);
    try {
      await probarWhatsapp(token, organizationId, prueba);
      setAviso({
        tono: "ok",
        texto: "Listo: el mensaje de prueba salió. Revisá el teléfono.",
      });
    } catch (causa) {
      setAviso({
        tono: "error",
        texto: causa instanceof Error ? causa.message : "No se pudo enviar.",
      });
    }
    setOcupado(false);
  };

  const etiqueta = "mb-1.5 block text-sm font-medium text-slate-700";
  const mostrarDatos = datosAbiertos || (puede && !config?.cuentaCompleta);

  return (
    <PayableDialog
      title="WhatsApp y mensaje"
      onClose={onCerrar}
      grande
      icono={<MessageCircle size={20} />}
    >
      {!config ? (
        <p className="py-10 text-center text-sm text-slate-500">
          {aviso?.texto ?? <Espera>Cargando…</Espera>}
        </p>
      ) : (
        <>
          {!puede ? (
            <p className="mb-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              Lo cambia quien administra la empresa (permiso de organización).
            </p>
          ) : null}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <section className="flex flex-col gap-4">
              <Paso
                numero={1}
                titulo="El mensaje"
                detalle="Lo reciben todos los clientes, salvo los que tienen uno propio en su seguimiento."
              />
              <EditorDeMensaje
                id="whatsapp-mensaje"
                valor={mensaje}
                onChange={setMensaje}
                disabled={!puede}
              />
              <VistaPrevia
                texto={armarMensaje(mensaje, {
                  cliente: "Rosa Pérez",
                  producto: "LOSARTAN 50 MG",
                  farmacia: config.farmacia,
                  fecha: mananaEnArgentina(),
                })}
              />
              <div>
                <p className={etiqueta}>Cuándo avisarle</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {DIAS_ANTES.map(([valor, texto]) => (
                    <button
                      key={valor}
                      type="button"
                      aria-pressed={diasAntes === valor}
                      disabled={!puede}
                      onClick={() => setDiasAntes(valor)}
                      className={`h-9 rounded-lg border px-2 transition disabled:opacity-60 ${diasAntes === valor ? "border-teal-700 bg-teal-700 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:text-teal-700"}`}
                    >
                      <span className="text-sm font-medium">{texto}</span>
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  Antes de la fecha en que le toca reponer. Si se le pasa, se le
                  sigue mostrando para avisar hasta un mes.
                </p>
              </div>
            </section>

            <section className="flex flex-col gap-3 lg:border-l lg:border-slate-100 lg:pl-6">
              <div className="mb-1">
                <Paso
                  numero={2}
                  titulo="Cómo le llega"
                  detalle="Elegí si lo mandás vos desde el celular o si sale solo."
                />
              </div>

              <div className="grid gap-3 xl:grid-cols-2">
                <Forma
                  icono={<Smartphone size={18} />}
                  titulo="Vos, desde tu WhatsApp"
                  estado={<Estado tono="ok">Siempre disponible</Estado>}
                >
                  En <strong className="font-medium">Para avisar</strong> tocás{" "}
                  <strong className="font-medium">Abrir WhatsApp</strong>: se
                  abre con el mensaje escrito y lo mandás desde el número de la
                  empresa. Gratis.
                </Forma>

                <Forma
                  icono={<Zap size={18} />}
                  titulo="Solo, con WhatsApp Business"
                  estado={
                    config.cuentaCompleta ? (
                      <Estado tono="ok">Cuenta cargada</Estado>
                    ) : (
                      <Estado tono="nada">Sin cuenta</Estado>
                    )
                  }
                >
                  <p>
                    Sale solo a los clientes que lo aceptaron, una vez por cada
                    reposición. Meta cobra cada mensaje.
                  </p>
                  <div className="mt-3 flex flex-col gap-3">
                    <Interruptor
                      titulo="Mandar los avisos solos"
                      detalle={
                        cuentaCompleta
                          ? `Todos los días, desde las ${hora} h hasta las 21 h.`
                          : "Primero cargá los datos de la cuenta."
                      }
                      checked={automatico}
                      disabled={!puede || (!cuentaCompleta && !automatico)}
                      onChange={setAutomatico}
                    />
                    {automatico ? (
                      <ProductFilterSelect
                        compact
                        label="Hora de envío"
                        icon={<Clock size={16} />}
                        value={String(hora)}
                        options={HORAS}
                        disabled={!puede}
                        onChange={(valor) => setHora(Number(valor))}
                      />
                    ) : null}
                  </div>
                </Forma>
              </div>

              {config.ultimoError ? (
                <p className="flex gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-800">
                  <AlertTriangle size={15} aria-hidden className="shrink-0" />
                  <span>El último envío falló: {config.ultimoError}</span>
                </p>
              ) : null}

              {puede ? (
                <div className="rounded-xl border border-slate-200">
                  <button
                    type="button"
                    aria-expanded={mostrarDatos}
                    onClick={() => setDatosAbiertos(!mostrarDatos)}
                    className="flex w-full items-center gap-2 px-4 py-3 text-left"
                  >
                    <KeyRound
                      size={16}
                      aria-hidden
                      className="shrink-0 text-teal-700"
                    />
                    <span className="flex-1 text-sm font-medium text-slate-700">
                      Datos de la cuenta de WhatsApp Business
                    </span>
                    <ChevronDown
                      size={16}
                      aria-hidden
                      className={`text-slate-400 transition ${mostrarDatos ? "rotate-180" : ""}`}
                    />
                  </button>
                  {mostrarDatos ? (
                    <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/60 px-4 py-4">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor="whatsapp-numero" className={etiqueta}>
                            Identificador del número
                          </label>
                          <input
                            id="whatsapp-numero"
                            name="whatsapp-phone-number-id"
                            inputMode="numeric"
                            placeholder="Ej.: 106540352242922"
                            value={numero}
                            onChange={(e) =>
                              setNumero(e.target.value.replace(/\D/g, ""))
                            }
                            className={field}
                            {...SIN_AUTOCOMPLETAR}
                          />
                        </div>
                        <div>
                          <label htmlFor="whatsapp-token" className={etiqueta}>
                            Token de acceso
                          </label>
                          <input
                            id="whatsapp-token"
                            name="whatsapp-token"
                            type="password"
                            placeholder={
                              config.tokenCargado && !quitarClave
                                ? "Ya está cargado. Dejalo vacío para no cambiarlo."
                                : "Pegá el token permanente"
                            }
                            value={clave}
                            onChange={(e) => {
                              setClave(e.target.value);
                              setQuitarClave(false);
                            }}
                            className={field}
                            {...SIN_AUTOCOMPLETAR}
                            autoComplete="new-password"
                          />
                          {config.tokenCargado ? (
                            <button
                              type="button"
                              onClick={() => {
                                setQuitarClave(!quitarClave);
                                setClave("");
                                if (!quitarClave) setAutomatico(false);
                              }}
                              className="mt-1 text-rose-700 hover:underline"
                            >
                              <span className="text-xs font-medium">
                                {quitarClave
                                  ? "No quitarlo"
                                  : "Quitar el token guardado"}
                              </span>
                            </button>
                          ) : null}
                        </div>
                        <div>
                          <label
                            htmlFor="whatsapp-plantilla"
                            className={etiqueta}
                          >
                            Plantilla
                          </label>
                          <input
                            id="whatsapp-plantilla"
                            name="whatsapp-plantilla"
                            placeholder={PLANTILLA_SUGERIDA.nombre}
                            value={plantilla}
                            onChange={(e) =>
                              setPlantilla(
                                e.target.value
                                  .toLowerCase()
                                  .replace(/[^a-z0-9_]/g, ""),
                              )
                            }
                            className={field}
                            {...SIN_AUTOCOMPLETAR}
                          />
                        </div>
                        <div>
                          <p className={etiqueta}>Idioma de la plantilla</p>
                          <ProductFilterSelect
                            compact
                            label="Idioma de la plantilla"
                            icon={<Languages size={16} />}
                            value={idioma}
                            options={opcionesDeIdioma(idioma)}
                            onChange={setIdioma}
                            flotante
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-expanded={ayuda}
                        onClick={() => setAyuda(!ayuda)}
                        className="self-start text-teal-700 hover:underline"
                      >
                        <span className="text-sm font-medium">
                          {ayuda
                            ? "Ocultar los pasos"
                            : "¿Dónde consigo estos datos?"}
                        </span>
                      </button>
                      {ayuda ? (
                        <ol className="list-decimal space-y-2 rounded-lg bg-white p-3 pl-7 text-xs leading-relaxed text-slate-600">
                          <li>
                            En el administrador comercial de Meta, creá la
                            cuenta de WhatsApp Business Platform con un número
                            que no use la aplicación común de WhatsApp.
                          </li>
                          <li>
                            Creá una plantilla de categoría{" "}
                            <strong>{PLANTILLA_SUGERIDA.categoria}</strong>{" "}
                            llamada <strong>{PLANTILLA_SUGERIDA.nombre}</strong>
                            , en español de Argentina, con este texto ({"{{1}}"}{" "}
                            es el mensaje del paso 1):
                            <span className="mt-1.5 flex items-start gap-2 rounded-lg bg-slate-50 p-2 whitespace-pre-line text-slate-700">
                              <span className="flex-1">
                                {cuerpoDeLaPlantilla}
                              </span>
                              <button
                                type="button"
                                aria-label="Copiar el texto de la plantilla"
                                onClick={() =>
                                  void navigator.clipboard?.writeText(
                                    cuerpoDeLaPlantilla,
                                  )
                                }
                                className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-teal-700"
                              >
                                <Copy size={14} aria-hidden />
                              </button>
                            </span>
                          </li>
                          <li>
                            Cuando Meta la apruebe, copiá el identificador del
                            número y un token permanente (de un usuario del
                            sistema) y pegalos acá.
                          </li>
                          <li>Guardá y mandate un mensaje de prueba.</li>
                        </ol>
                      ) : null}

                      {config.cuentaCompleta ? (
                        <div>
                          <label htmlFor="whatsapp-prueba" className={etiqueta}>
                            Mandar una prueba a
                          </label>
                          <div className="flex gap-2">
                            <input
                              id="whatsapp-prueba"
                              name="whatsapp-prueba"
                              value={prueba}
                              onChange={(e) => setPrueba(e.target.value)}
                              className={field}
                              {...SIN_AUTOCOMPLETAR}
                            />
                            <Boton
                              variante="suave"
                              icono={<Send size={15} />}
                              onClick={() => void probar()}
                              {...(ocupado ? { disabled: true } : {})}
                            >
                              Probar
                            </Boton>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </section>
          </div>

          {aviso ? (
            <p
              role={aviso.tono === "error" ? "alert" : "status"}
              className={`mt-4 flex gap-2 rounded-lg p-3 text-sm ${aviso.tono === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-800"}`}
            >
              {aviso.tono === "ok" ? (
                <CheckCircle2 size={16} aria-hidden className="shrink-0" />
              ) : null}
              {aviso.texto}
            </p>
          ) : null}

          <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Boton
              variante="secundario"
              icono={<X size={15} />}
              tecla="Esc"
              onClick={onCerrar}
            >
              {puede ? "Cancelar" : "Cerrar"}
            </Boton>
            {puede ? (
              <Boton
                variante="primario"
                icono={<Save size={15} />}
                onClick={() => void guardar()}
                {...(ocupado || !mensaje.trim() ? { disabled: true } : {})}
              >
                {ocupado ? "Guardando…" : "Guardar"}
              </Boton>
            ) : null}
          </div>
        </>
      )}
    </PayableDialog>
  );
}
