import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  BadgePercent,
  Bot,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  ExternalLink,
  FileText,
  LogIn,
  MapPin,
  Paperclip,
  Package,
  Pill,
  RotateCw,
  Search,
  SendHorizontal,
  Check,
  ShoppingCart,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";

import { IconoMensaje } from "./icono-mensaje";
import { IconoWhatsapp } from "./icono-whatsapp";
import { SelectorChat, type StickerDelSelector } from "./selector-chat";
import { esSticker, insertarEmoji } from "./lib/emojis";
import { conMedicamentos } from "./lib/palabras";
import {
  ACEPTA_EL_CHAT,
  esImagenDelChat,
  pesoLegible,
  prepararArchivo,
  type AdjuntoDelChat,
} from "./lib/archivos-chat";
import {
  adjuntarEnChat,
  archivoDelChat,
  escribirEnChat,
  avisarQueEscribo,
  getChat,
  getStickers,
  imagenDeSticker,
  IngresoRequeridoError,
  type StickerDelCatalogo,
  type PortadaCatalogo,
} from "./lib/api";
import {
  BURBUJA_APARECE_MS,
  BURBUJA_DURA_MS,
  CONSULTA_ABIERTO_MS,
  CONSULTA_CERRADO_MS,
  CONSULTA_ESCRIBIENDO_MS,
  tocaAvisar,
  diaDelMensaje,
  enlaceDeWhatsapp,
  horaDelMensaje,
  rutaDelAtajo,
  ultimoMomento,
  unirMensajes,
  type Atajo,
  type RenglonDelChat,
  type MensajeChat,
  type MensajePendiente,
} from "./lib/chat";
import { bajarAlCatalogo } from "./lib/diseno";

type DatosChat = NonNullable<PortadaCatalogo["chat"]>;

/** La burbuja sale una vez por visita (pestaña). */
const CLAVE_BURBUJA = "catalogo-chat-burbuja";
const burbujaYaSalio = () => {
  try {
    return sessionStorage.getItem(CLAVE_BURBUJA) === "1";
  } catch {
    return false;
  }
};
const marcarBurbuja = () => {
  try {
    sessionStorage.setItem(CLAVE_BURBUJA, "1");
  } catch {
    // Sin almacenamiento, la burbuja puede volver al recargar: no pasa nada.
  }
};

/**
 * Chat con la droguería (DRO-39, pedido del usuario): botón redondo abajo a
 * la derecha con el color principal. La farmacia con usuario escribe ahí y la
 * droguería contesta desde Mensajes, en la gestión. Sin sesión, la ventanita
 * pide ingresar y ofrece el WhatsApp de la droguería, si lo cargó.
 *
 * Consulta cada 4 segundos con la ventanita abierta y cada 30 cerrada (para
 * el contador de no leídos); con la pestaña oculta, no consulta.
 *
 * `abajo`: clases de Tailwind con `bottom`, para no tapar la tarjeta del
 * carrito ni la barra del celular.
 */
export function ChatCatalogo({
  slug,
  datos,
  nombre,
  logo,
  conSesion,
  conCatalogo,
  abajo,
  onIngresar,
  onAgregarAlCarrito,
  sucursal = null,
  conSucursales = false,
  onElegirSucursal,
}: {
  slug: string;
  datos: DatosChat;
  nombre: string;
  logo: ReactNode;
  conSesion: boolean;
  /** El inicio tiene el catálogo con filtros; si no, está en /buscar. */
  conCatalogo: boolean;
  abajo: string;
  onIngresar: () => void;
  /** El botón del pedido por el chat (DRO-40). */
  onAgregarAlCarrito: (renglones: readonly RenglonDelChat[]) => void;
  /** Con varias sucursales (SISTEMA-173): con cuál habla. */
  sucursal?: { nombre: string } | null;
  conSucursales?: boolean;
  /** Abre la elección de sucursal (sin elegir no se puede escribir). */
  onElegirSucursal?: () => void;
}) {
  // Una conversación por sucursal: sin elegir, primero se elige.
  const faltaSucursal = conSucursales && !sucursal;
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<MensajeChat[]>([]);
  const [pendientes, setPendientes] = useState<MensajePendiente[]>([]);
  const [sinLeer, setSinLeer] = useState(0);
  const [fueraDeHorario, setFueraDeHorario] = useState<string | null>(null);
  const [escribiendo, setEscribiendo] = useState(false);
  const [equipoEscribiendo, setEquipoEscribiendo] = useState(false);
  const ultimoAviso = useRef(0);
  const [cargado, setCargado] = useState(false);
  const [falla, setFalla] = useState("");
  const [texto, setTexto] = useState("");
  const [burbuja, setBurbuja] = useState(false);
  const [stickers, setStickers] = useState<StickerDelCatalogo[] | null>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const selectorDeArchivos = useRef<HTMLInputElement>(null);
  const fondo = useRef<HTMLDivElement>(null);
  const ultimo = useRef<string | undefined>(undefined);
  const consultando = useRef(false);
  const idVentana = useId();
  const whatsapp = enlaceDeWhatsapp(datos.whatsappPhone);

  // La burbuja sale a los 2 segundos y se va sola a los 8, una vez por visita.
  useEffect(() => {
    if (!datos.bubble || burbujaYaSalio()) return;
    const aparece = window.setTimeout(() => {
      setBurbuja(true);
      marcarBurbuja();
    }, BURBUJA_APARECE_MS);
    const seVa = window.setTimeout(
      () => setBurbuja(false),
      BURBUJA_APARECE_MS + BURBUJA_DURA_MS,
    );
    return () => {
      window.clearTimeout(aparece);
      window.clearTimeout(seVa);
    };
  }, [datos.bubble]);

  const consultar = useCallback(
    async (leer: boolean) => {
      if (!conSesion || consultando.current) return;
      consultando.current = true;
      try {
        const respuesta = await getChat(slug, ultimo.current, leer);
        setMensajes((actuales) => {
          const unidos = unirMensajes(actuales, respuesta.mensajes);
          ultimo.current = ultimoMomento(unidos);
          return unidos;
        });
        setSinLeer(respuesta.sinLeer);
        setFueraDeHorario(respuesta.fueraDeHorario);
        setEscribiendo(Boolean(respuesta.asistenteEscribiendo));
        setEquipoEscribiendo(Boolean(respuesta.equipoEscribiendo));
        setCargado(true);
        setFalla("");
      } catch (cause) {
        if (!(cause instanceof IngresoRequeridoError))
          setFalla(
            cause instanceof Error ? cause.message : "No se pudo ver el chat.",
          );
      } finally {
        consultando.current = false;
      }
    },
    [conSesion, slug],
  );

  // Consulta al entrar, cada tanto y al volver a la pestaña.
  useEffect(() => {
    if (!conSesion) return;
    void consultar(abierto);
    const intervalo = window.setInterval(
      () => {
        if (document.visibilityState === "visible") void consultar(abierto);
      },
      abierto
        ? escribiendo || equipoEscribiendo
          ? CONSULTA_ESCRIBIENDO_MS
          : CONSULTA_ABIERTO_MS
        : CONSULTA_CERRADO_MS,
    );
    const alVolver = () => {
      if (document.visibilityState === "visible") void consultar(abierto);
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [abierto, conSesion, consultar, escribiendo, equipoEscribiendo]);

  // Abierta: foco en el campo, Esc cierra y se baja al último mensaje.
  useEffect(() => {
    if (!abierto) return;
    campo.current?.focus();
    const alTeclear = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAbierto(false);
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto]);
  // Al abrir (o cuando llega la conversación) arranca en el último mensaje,
  // sin recorrer desde el principio (pedido del usuario: con una charla larga
  // quedaba mal). Sólo lo que llega con la ventana abierta baja suave.
  const vistos = useRef<number | null>(null);
  const abajoDeTodo = useRef(true);
  useLayoutEffect(() => {
    if (!abierto) {
      vistos.current = null;
      abajoDeTodo.current = true;
      return;
    }
    const total = mensajes.length + pendientes.length;
    const antes = vistos.current;
    vistos.current = total;
    const suave = antes !== null && antes > 0 && total - antes <= 2;
    fondo.current?.scrollIntoView({
      block: "end",
      behavior: suave ? "smooth" : "auto",
    });
  }, [
    abierto,
    mensajes.length,
    pendientes.length,
    escribiendo,
    equipoEscribiendo,
  ]);

  // Los stickers se piden la primera vez que se abre la ventanita.
  const pidioStickers = useRef(false);
  useEffect(() => {
    if (!abierto || !conSesion || pidioStickers.current) return;
    pidioStickers.current = true;
    getStickers(slug)
      .then(setStickers)
      .catch(() => {
        pidioStickers.current = false;
        setStickers([]);
      });
  }, [abierto, conSesion, slug]);
  const versiones = useMemo(
    () => new Map((stickers ?? []).map((s) => [s.id, s.version])),
    [stickers],
  );
  const srcDeSticker = (stickerId: string) =>
    imagenDeSticker(slug, stickerId, versiones.get(stickerId));
  const paraElegir = useMemo<StickerDelSelector[] | null>(
    () =>
      stickers?.map((s) => ({
        id: s.id,
        title: s.title,
        src: imagenDeSticker(slug, s.id, s.version),
      })) ?? null,
    [slug, stickers],
  );

  const alternar = () => {
    setBurbuja(false);
    setAbierto((antes) => !antes);
  };

  const mandar = async (pendiente: MensajePendiente) => {
    setPendientes((actuales) => [
      ...actuales.filter((p) => p.requestId !== pendiente.requestId),
      { ...pendiente, fallo: false },
    ]);
    try {
      const guardado = pendiente.archivo
        ? await adjuntarEnChat(
            slug,
            pendiente.requestId,
            pendiente.archivo.nombre,
            pendiente.archivo.contenido,
          )
        : await escribirEnChat(
            slug,
            pendiente.stickerId
              ? {
                  requestId: pendiente.requestId,
                  stickerId: pendiente.stickerId,
                }
              : { requestId: pendiente.requestId, body: pendiente.body },
          );
      setMensajes((actuales) => {
        const unidos = unirMensajes(actuales, [guardado]);
        ultimo.current = ultimoMomento(unidos);
        return unidos;
      });
      setPendientes((actuales) =>
        actuales.filter((p) => p.requestId !== pendiente.requestId),
      );
      // Si el asistente lo va a contestar, que aparezcan los puntitos ya.
      void consultar(true);
    } catch (cause) {
      // Se conserva el mismo id: reintentar no lo duplica.
      setPendientes((actuales) =>
        actuales.map((p) =>
          p.requestId === pendiente.requestId ? { ...p, fallo: true } : p,
        ),
      );
      setFalla(
        cause instanceof Error
          ? cause.message
          : "No se pudo enviar el mensaje.",
      );
    }
  };

  const enviar = (cuerpo: string) => {
    const limpio = cuerpo.trim();
    if (!limpio) return;
    setTexto("");
    void mandar({
      requestId: crypto.randomUUID(),
      body: limpio,
      desde: new Date().toISOString(),
      fallo: false,
    });
  };

  /** Fotos, PDF, planillas: cada archivo va en su mensaje (hasta 5 a la vez). */
  const mandarArchivos = async (archivos: readonly File[]) => {
    for (const archivo of archivos.slice(0, 5)) {
      try {
        const listo = await prepararArchivo(archivo);
        void mandar({
          requestId: crypto.randomUUID(),
          body: listo.nombre,
          archivo: listo,
          desde: new Date().toISOString(),
          fallo: false,
        });
      } catch (cause) {
        setFalla(
          cause instanceof Error
            ? `${archivo.name}: ${cause.message}`
            : "No se pudo mandar el archivo.",
        );
      }
    }
  };

  /** El emoji va donde está el cursor y el foco vuelve al campo. */
  const ponerEmoji = (emoji: string) => {
    const el = campo.current;
    const nuevo = insertarEmoji(
      texto,
      emoji,
      el?.selectionStart ?? texto.length,
      el?.selectionEnd ?? texto.length,
    );
    setTexto(nuevo.texto);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(nuevo.cursor, nuevo.cursor);
    });
  };

  const sinConversacion = cargado && !mensajes.length && !pendientes.length;

  return (
    <div
      // En la compu la ventanita se abre a la izquierda del botón, apoyada
      // abajo (pedido del usuario: sin el hueco debajo); en el celular, arriba.
      className={`fixed right-4 z-20 flex flex-col items-end gap-3 transition-[bottom] md:right-8 md:flex-row ${abajo}`}
    >
      {abierto ? (
        <section
          id={idVentana}
          role="dialog"
          aria-label={`Chat con ${nombre}`}
          className="chat-aparece flex h-[min(34rem,calc(100dvh-11rem))] w-[23rem] max-w-[calc(100vw-2rem)] flex-col md:h-[min(36rem,calc(100dvh-11rem))] md:max-w-[calc(100vw-7rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_20px_50px_-20px_rgb(15_23_42/0.45)]"
        >
          <header className="flex items-center gap-3 bg-teal-700 px-4 py-3 text-white">
            {logo}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold leading-tight">
                {nombre}
              </p>
              <p className="text-xs text-white/80">
                {conSucursales && sucursal
                  ? `Sucursal ${sucursal.nombre}`
                  : fueraDeHorario
                    ? "Fuera de horario"
                    : "Te respondemos por acá"}
              </p>
            </div>
            <button
              type="button"
              aria-label="Cerrar el chat"
              onClick={() => setAbierto(false)}
              className="flex size-8 items-center justify-center rounded-lg text-white/90 hover:bg-white/15"
            >
              <X size={18} aria-hidden />
            </button>
          </header>

          {conSesion && fueraDeHorario ? (
            <p className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
              <Clock size={14} className="mt-0.5 shrink-0" aria-hidden />
              {fueraDeHorario} Dejanos tu mensaje igual.
            </p>
          ) : null}

          <div
            className="flex flex-1 flex-col gap-2 overflow-y-auto bg-slate-50 p-4"
            onScroll={(event) => {
              const el = event.currentTarget;
              abajoDeTodo.current =
                el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            }}
            // Una foto o un sticker que termina de cargar agranda la charla:
            // si estaba abajo de todo, sigue abajo.
            onLoadCapture={() => {
              if (abajoDeTodo.current)
                fondo.current?.scrollIntoView({ block: "end" });
            }}
          >
            <Burbuja propia={false}>{datos.greeting}</Burbuja>

            {conSesion && faltaSucursal ? (
              <div className="mt-2 flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-600">
                <p>
                  Tenemos varias sucursales. ¿Con cuál querés hablar? Te
                  sugerimos la más cercana a vos.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setAbierto(false);
                    onElegirSucursal?.();
                  }}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  <MapPin size={16} aria-hidden /> Elegir sucursal
                </button>
              </div>
            ) : null}

            {!conSesion ? (
              <div className="mt-2 flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-600">
                <p>Ingresá con tu usuario para escribirnos por acá.</p>
                <button
                  type="button"
                  onClick={() => {
                    setAbierto(false);
                    onIngresar();
                  }}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  <LogIn size={16} aria-hidden /> Ingresar
                </button>
                {whatsapp ? (
                  <p className="text-xs text-slate-500">
                    ¿No tenés usuario?{" "}
                    <a
                      href={whatsapp}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-teal-700 underline"
                    >
                      Pedilo por WhatsApp
                    </a>
                  </p>
                ) : null}
              </div>
            ) : (
              <>
                {mensajes.map((mensaje, i) => {
                  const dia = diaDelMensaje(mensaje.createdAt);
                  const anterior = mensajes[i - 1];
                  const nuevoDia =
                    !anterior || diaDelMensaje(anterior.createdAt) !== dia;
                  return (
                    <Fragment key={mensaje.id}>
                      {nuevoDia ? (
                        <p className="my-1 self-center rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-500 shadow-sm">
                          {dia}
                        </p>
                      ) : null}
                      <Burbuja
                        propia={mensaje.author === "CUSTOMER"}
                        hora={horaDelMensaje(mensaje.createdAt)}
                        autor={
                          mensaje.author === "BOT" && anterior?.author !== "BOT"
                            ? "Asistente"
                            : undefined
                        }
                        sticker={
                          Boolean(mensaje.stickerId) ||
                          esImagenDelChat(mensaje.attachment?.type) ||
                          (!mensaje.attachment && esSticker(mensaje.body))
                        }
                      >
                        {mensaje.attachment ? (
                          <Adjunto
                            adjunto={mensaje.attachment}
                            href={archivoDelChat(slug, mensaje.id)}
                            propia={mensaje.author === "CUSTOMER"}
                          />
                        ) : mensaje.stickerId ? (
                          <ImagenSticker
                            src={srcDeSticker(mensaje.stickerId)}
                            title={mensaje.body}
                          />
                        ) : (
                          <>
                            {mensaje.body}
                            {mensaje.shortcuts?.length ? (
                              <BotonesDelAsistente
                                slug={slug}
                                conCatalogo={conCatalogo}
                                atajos={mensaje.shortcuts}
                                onAgregar={onAgregarAlCarrito}
                                onAbrir={() => {
                                  // En el celular el chat tapa la hoja.
                                  if (
                                    !window.matchMedia(PANTALLA_ANCHA).matches
                                  )
                                    setAbierto(false);
                                }}
                              />
                            ) : null}
                          </>
                        )}
                      </Burbuja>
                    </Fragment>
                  );
                })}
                {pendientes.map((pendiente) => (
                  <Burbuja
                    key={pendiente.requestId}
                    propia
                    hora={
                      pendiente.fallo
                        ? undefined
                        : horaDelMensaje(pendiente.desde)
                    }
                    enviando={!pendiente.fallo}
                    sticker={vaSinGlobo(pendiente)}
                  >
                    {pendiente.stickerId ? (
                      <ImagenSticker
                        src={srcDeSticker(pendiente.stickerId)}
                        title={pendiente.body}
                      />
                    ) : pendiente.archivo ? (
                      <span className="flex items-center gap-2">
                        <Paperclip size={14} aria-hidden /> {pendiente.body}
                      </span>
                    ) : (
                      pendiente.body
                    )}
                    {pendiente.fallo ? (
                      <button
                        type="button"
                        onClick={() => void mandar(pendiente)}
                        className={`mt-1 flex items-center gap-1 text-[11px] font-semibold underline ${vaSinGlobo(pendiente) ? "text-rose-600" : "text-rose-100"}`}
                      >
                        <RotateCw size={12} aria-hidden /> No se envió.
                        Reintentar
                      </button>
                    ) : null}
                  </Burbuja>
                ))}
                {sinConversacion && datos.quickReplies.length ? (
                  <div className="mt-1 flex flex-col items-end gap-2">
                    {datos.quickReplies.map((consulta) => (
                      <button
                        key={consulta}
                        type="button"
                        onClick={() => enviar(consulta)}
                        className="max-w-[85%] rounded-2xl border border-teal-600 bg-white px-3.5 py-2 text-left text-sm font-medium text-teal-700 transition hover:bg-teal-50"
                      >
                        {consulta}
                      </button>
                    ))}
                  </div>
                ) : null}
                {escribiendo ? (
                  <PuntitosDelAsistente />
                ) : equipoEscribiendo ? (
                  <PuntitosDelAsistente persona />
                ) : null}
                {falla ? (
                  <p role="alert" className="self-center text-xs text-rose-600">
                    {falla}
                  </p>
                ) : null}
              </>
            )}
            <div ref={fondo} />
          </div>

          {conSesion && !faltaSucursal ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                enviar(texto);
              }}
              className="flex items-end gap-1.5 border-t border-slate-200 bg-white p-3"
            >
              <SelectorChat
                onEmoji={ponerEmoji}
                stickers={paraElegir}
                onSticker={(sticker) =>
                  void mandar({
                    requestId: crypto.randomUUID(),
                    body: sticker.title,
                    stickerId: sticker.id,
                    desde: new Date().toISOString(),
                    fallo: false,
                  })
                }
              />
              <input
                ref={selectorDeArchivos}
                type="file"
                multiple
                accept={ACEPTA_EL_CHAT}
                className="hidden"
                aria-label="Elegir archivos"
                onChange={(event) => {
                  void mandarArchivos(Array.from(event.target.files ?? []));
                  event.target.value = "";
                }}
              />
              <button
                type="button"
                aria-label="Mandar un archivo"
                title="Foto, PDF, Excel o Word (hasta 10 MB)"
                onClick={() => selectorDeArchivos.current?.click()}
                className="flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-teal-700"
              >
                <Paperclip size={19} aria-hidden />
              </button>
              <textarea
                ref={campo}
                rows={1}
                value={texto}
                maxLength={1000}
                aria-label="Tu mensaje"
                placeholder="Escribí tu mensaje…"
                onChange={(event) => {
                  setTexto(event.target.value);
                  // La droguería ve que está escribiendo (DRO-40).
                  const ahora = Date.now();
                  if (
                    tocaAvisar(event.target.value, ultimoAviso.current, ahora)
                  ) {
                    ultimoAviso.current = ahora;
                    void avisarQueEscribo(slug);
                  }
                }}
                onPaste={(event) => {
                  // Una captura o foto pegada se manda como archivo.
                  const archivos = Array.from(event.clipboardData.files);
                  if (!archivos.length) return;
                  event.preventDefault();
                  void mandarArchivos(archivos);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    enviar(texto);
                  }
                }}
                className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:bg-white"
              />
              <button
                type="submit"
                aria-label="Enviar"
                disabled={!texto.trim()}
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white transition hover:bg-teal-800 disabled:bg-slate-300"
              >
                <SendHorizontal size={18} aria-hidden />
              </button>
            </form>
          ) : null}
          {conSesion && whatsapp ? (
            <a
              href={whatsapp}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-1.5 bg-white pb-2.5 text-[11px] text-slate-500 hover:text-teal-700"
            >
              <IconoWhatsapp size={12} /> o escribinos por WhatsApp
            </a>
          ) : null}
        </section>
      ) : null}

      <div className="flex items-center gap-2">
        {burbuja && !abierto ? (
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white py-1 pl-3.5 pr-1 shadow-[0_8px_24px_-12px_rgb(15_23_42/0.4)] chat-aparece">
            <button
              type="button"
              onClick={alternar}
              className="py-1 text-sm font-medium text-slate-700"
            >
              {datos.bubble}
            </button>
            <button
              type="button"
              aria-label="Cerrar el aviso"
              onClick={() => setBurbuja(false)}
              className="flex size-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X size={14} aria-hidden />
            </button>
          </div>
        ) : null}
        <button
          type="button"
          onClick={alternar}
          aria-expanded={abierto}
          aria-controls={abierto ? idVentana : undefined}
          aria-label={
            abierto
              ? "Cerrar el chat"
              : sinLeer
                ? `Chat: ${sinLeer} sin leer`
                : "Abrir el chat"
          }
          // Redondo, en degradé del color principal y con borde blanco: flota
          // sobre la página y así no se confunde con un botón del mismo color
          // (como "Agregar") que quede abajo.
          className="relative flex size-15 items-center justify-center rounded-full bg-linear-to-br from-teal-600 via-teal-700 to-teal-800 text-white shadow-[0_12px_28px_-8px_rgb(15_23_42/0.5)] ring-[3px] ring-white transition hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-8px_rgb(15_23_42/0.55)] active:scale-95"
        >
          {abierto ? <X size={26} aria-hidden /> : <IconoMensaje />}
          {!abierto && sinLeer ? (
            <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] font-bold leading-5 text-white ring-2 ring-white">
              {sinLeer > 9 ? "9+" : sinLeer}
            </span>
          ) : null}
        </button>
      </div>
    </div>
  );
}

/** Una foto se ve en el chat; lo demás, como tarjeta para bajarlo. */
function Adjunto({
  adjunto,
  href,
  propia,
}: {
  adjunto: AdjuntoDelChat;
  href: string;
  propia: boolean;
}) {
  if (esImagenDelChat(adjunto.type))
    return (
      <a href={href} target="_blank" rel="noreferrer" title={adjunto.name}>
        <img
          src={href}
          alt={adjunto.name}
          loading="lazy"
          className="max-h-60 max-w-56 rounded-xl border border-slate-200 object-cover shadow-sm"
        />
      </a>
    );
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      download={adjunto.name}
      className={`flex min-w-0 items-center gap-2.5 rounded-xl px-1 py-0.5 ${propia ? "text-white" : "text-slate-800"}`}
    >
      <FileText size={26} aria-hidden className="shrink-0 opacity-80" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{adjunto.name}</span>
        <span
          className={`block text-[11px] ${propia ? "text-white/70" : "text-slate-500"}`}
        >
          {pesoLegible(adjunto.size)}
        </span>
      </span>
      <Download size={16} aria-hidden className="shrink-0 opacity-80" />
    </a>
  );
}

/** Desde acá el chat entra al costado de la hoja sin taparla (md de Tailwind). */
const PANTALLA_ANCHA = "(min-width: 768px)";

const ICONO_DEL_ATAJO: Record<Atajo["tipo"], LucideIcon> = {
  documento: FileText,
  busqueda: Search,
  producto: Pill,
  ofertas: BadgePercent,
  pedido: ClipboardList,
  pedidos: ClipboardList,
  cuenta: Wallet,
  carrito: ShoppingCart,
  agregar: ShoppingCart,
};

/**
 * Los atajos que dejó el asistente (DRO-39): llevan directo a lo que buscaba
 * la farmacia. El comprobante va grande (con "Ver, imprimir o guardar PDF");
 * los demás, uno debajo del otro.
 */
function BotonesDelAsistente({
  slug,
  conCatalogo,
  atajos,
  onAbrir,
  onAgregar,
}: {
  slug: string;
  conCatalogo: boolean;
  atajos: readonly Atajo[];
  onAbrir: () => void;
  onAgregar: (renglones: readonly RenglonDelChat[]) => void;
}) {
  return (
    <span className="mt-2 flex flex-col gap-1.5">
      {atajos.map((atajo) => {
        const Icono =
          atajo.tipo === "producto" && !conMedicamentos()
            ? Package
            : ICONO_DEL_ATAJO[atajo.tipo];
        const to = rutaDelAtajo(slug, atajo, conCatalogo);
        if (atajo.tipo === "agregar")
          return (
            <BotonAgregar
              key={`agregar-${atajo.renglones.map((r) => r.productId).join(",")}`}
              slug={slug}
              conCatalogo={conCatalogo}
              atajo={atajo}
              onAgregar={onAgregar}
              onAbrir={onAbrir}
            />
          );
        return atajo.tipo === "documento" ? (
          <Link
            key={to}
            to={to}
            onClick={onAbrir}
            className="flex min-w-0 items-center gap-2.5 whitespace-normal rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-teal-900 transition-colors hover:bg-teal-100"
          >
            <Icono size={22} aria-hidden className="shrink-0 text-teal-700" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold">
                {atajo.etiqueta}
              </span>
              <span className="block text-[11px] text-teal-800/80">
                Ver, imprimir o guardar PDF
              </span>
            </span>
            <ExternalLink
              size={15}
              aria-hidden
              className="shrink-0 text-teal-700"
            />
          </Link>
        ) : (
          <Link
            key={to}
            to={to}
            onClick={() => {
              onAbrir();
              if (atajo.tipo === "busqueda" && conCatalogo) bajarAlCatalogo();
            }}
            className="flex min-w-0 items-center gap-2 whitespace-normal rounded-xl border border-teal-200 bg-white px-3 py-1.5 text-[13px] font-medium text-teal-900 transition-colors hover:border-teal-300 hover:bg-teal-50"
          >
            <Icono size={16} aria-hidden className="shrink-0 text-teal-700" />
            <span className="min-w-0 flex-1 leading-snug">
              {atajo.etiqueta}
            </span>
            <ChevronRight
              size={15}
              aria-hidden
              className="shrink-0 text-teal-600"
            />
          </Link>
        );
      })}
    </span>
  );
}

/**
 * «Agregar al carrito» del pedido por el chat (DRO-40): la farmacia lo
 * confirma. Una vez agregado, queda el enlace al carrito para no sumarlo dos
 * veces sin querer.
 */
function BotonAgregar({
  slug,
  conCatalogo,
  atajo,
  onAgregar,
  onAbrir,
}: {
  slug: string;
  conCatalogo: boolean;
  atajo: Extract<Atajo, { tipo: "agregar" }>;
  onAgregar: (renglones: readonly RenglonDelChat[]) => void;
  onAbrir: () => void;
}) {
  const [agregado, setAgregado] = useState(false);
  if (agregado)
    return (
      <Link
        to={rutaDelAtajo(slug, atajo, conCatalogo)}
        onClick={onAbrir}
        className="flex min-w-0 items-center gap-2 whitespace-normal rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-[13px] font-medium text-teal-900 transition-colors hover:bg-teal-100"
      >
        <Check size={16} aria-hidden className="shrink-0 text-teal-700" />
        <span className="min-w-0 flex-1 leading-snug">
          Listo, está en el carrito. Ver el carrito
        </span>
        <ChevronRight
          size={15}
          aria-hidden
          className="shrink-0 text-teal-600"
        />
      </Link>
    );
  return (
    <button
      type="button"
      onClick={() => {
        onAgregar(atajo.renglones);
        setAgregado(true);
      }}
      className="flex min-w-0 items-center gap-2 whitespace-normal rounded-xl border border-teal-600 bg-teal-600 px-3 py-2 text-left text-[13px] font-semibold text-white transition-colors hover:bg-teal-700"
    >
      <ShoppingCart size={16} aria-hidden className="shrink-0" />
      <span className="min-w-0 flex-1 leading-snug">{atajo.etiqueta}</span>
    </button>
  );
}

function ImagenSticker({ src, title }: { src: string; title: string }) {
  return (
    <img
      src={src}
      alt={`Sticker: ${title}`}
      title={title}
      draggable={false}
      className="size-28 object-contain"
    />
  );
}

/**
 * Está escribiendo (DRO-40): tres puntitos que saltan. Con el ícono si es el
 * asistente; solos si es alguien de la droguería.
 */
function PuntitosDelAsistente({ persona = false }: { persona?: boolean }) {
  return (
    <div
      role="status"
      aria-label={
        persona ? "El local está escribiendo" : "El asistente está escribiendo"
      }
      className="flex items-center gap-1 self-start rounded-2xl rounded-tl-md border border-slate-200 bg-white px-3.5 py-3 shadow-sm"
    >
      {persona ? null : (
        <Bot size={14} aria-hidden className="mr-1 text-teal-700" />
      )}
      {[0, 150, 300].map((demora) => (
        <span
          key={demora}
          aria-hidden
          className="size-1.5 animate-bounce rounded-full bg-teal-600"
          style={{ animationDelay: `${demora}ms` }}
        />
      ))}
    </div>
  );
}

/** Un sticker o sólo 1 a 3 emojis: grandes y sin globo. */
const vaSinGlobo = (pendiente: MensajePendiente) =>
  Boolean(pendiente.stickerId) ||
  (!pendiente.archivo && esSticker(pendiente.body));

/** Un mensaje: los de la farmacia a la derecha con el color principal. */
function Burbuja({
  propia,
  hora,
  enviando = false,
  sticker = false,
  autor,
  children,
}: {
  propia: boolean;
  hora?: string;
  /** Todavía no lo confirmó el servidor: si tarda, aparece un reloj. */
  enviando?: boolean;
  /** Arriba del globo: "Asistente" en lo que contesta el asistente. */
  autor?: string;
  /** Sólo 1 a 3 emojis: grandes y sin globo, como un sticker. */
  sticker?: boolean;
  children: ReactNode;
}) {
  // Fuera del renglón: al confirmarse, el globo queda del mismo tamaño.
  const reloj = enviando ? (
    <Clock
      size={11}
      aria-label="Enviando"
      className="aparece-si-tarda absolute right-full top-1/2 mr-1 -translate-y-1/2"
    />
  ) : null;
  if (sticker)
    return (
      <div
        className={`flex flex-col ${propia ? "self-end items-end" : "self-start items-start"}`}
      >
        <span className="text-5xl leading-tight">{children}</span>
        {hora ? (
          <span className="relative rounded-full bg-white/80 px-1.5 text-[10px] text-slate-500">
            {reloj}
            {hora}
          </span>
        ) : null}
      </div>
    );
  return (
    <div
      className={`flex max-w-[85%] flex-col whitespace-pre-line break-words rounded-2xl px-3.5 py-2 text-sm shadow-sm ${
        propia
          ? "self-end rounded-tr-md bg-teal-700 text-white"
          : "self-start rounded-tl-md border border-slate-200 bg-white text-slate-800"
      }`}
    >
      {autor ? (
        <span className="mb-0.5 flex items-center gap-1 text-[11px] font-semibold text-teal-700">
          <Bot size={12} aria-hidden /> {autor}
        </span>
      ) : null}
      {children}
      {hora ? (
        <span
          className={`relative mt-0.5 self-end text-[10px] ${propia ? "text-white/70" : "text-slate-400"}`}
        >
          {reloj}
          {hora}
        </span>
      ) : null}
    </div>
  );
}
