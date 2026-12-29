import {
  recordarRespuesta,
  ultimaRespuesta,
  useEnPantalla,
} from "./lib/en-pantalla";
import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { useRecordado } from "./lib/recordado";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCheck,
  Clock3,
  Download,
  FileText,
  GraduationCap,
  MessagesSquare,
  MousePointerClick,
  Paperclip,
  RotateCw,
  Search,
  SendHorizontal,
  Store,
  X,
} from "lucide-react";
import { Boton } from "./boton";
import { ProductFilterSelect } from "./product-filter-select";

import {
  cuandoEnBandeja,
  diaDelMensaje,
  horaDelMensaje,
  unirMensajes,
} from "./lib/mensajes";
import {
  ErrorDeMensajes,
  mensajesApi,
  tocaAvisar,
  type ChatEnBandeja,
  type MensajeChat,
  type StickerDeLaGestion,
} from "./lib/mensajes-api";
import { EVENTO_MENSAJES_LEIDOS } from "./use-mensajes-sin-leer";
import {
  ACEPTA_EL_CHAT,
  esImagenDelChat,
  pesoLegible,
  prepararArchivo,
  type AdjuntoDelChat,
} from "./lib/archivos-chat";
import { fotoGuardada, guardarFoto } from "./lib/fotos-del-chat";
import { SelectorChat } from "./selector-chat";
import { esSticker, insertarEmoji } from "./lib/emojis";
import { Espera } from "./espera";

/** Cada cuánto se consulta la conversación abierta y la bandeja. */
const CONVERSACION_MS = 4_000;
const BANDEJA_MS = 10_000;

type Pendiente = {
  requestId: string;
  /** Con sticker, su nombre. */
  body: string;
  stickerId?: string;
  /** Archivo listo para mandar (se guarda para poder reintentar). */
  archivo?: { contenido: Blob; nombre: string };
  /** Cuándo se mandó: muestra la hora desde el principio. */
  desde: string;
  fallo: boolean;
};

const SIN_MENSAJES: MensajeChat[] = [];
const SIN_PENDIENTES: Pendiente[] = [];

const textoDeError = (cause: unknown, fallback: string) =>
  cause instanceof Error ? cause.message : fallback;

/**
 * Mensajes (DRO-39): las conversaciones del chat del catálogo con cada
 * farmacia. A la izquierda la bandeja, la más reciente arriba y con los sin
 * leer; a la derecha la conversación abierta. En el celular, una u otra.
 */
export function MensajesWorkspace({
  token,
  organizationId,
  branches = [],
  puedeEnsenar,
  chatInicial,
  onChatInicialUsado,
}: {
  token: string;
  organizationId: string;
  /** Sus sucursales (SISTEMA-173): con más de una, se puede filtrar. */
  branches?: { id: string; name: string }[];
  /** Administra el catálogo o la preventa: le enseña al asistente. */
  puedeEnsenar: boolean;
  /** Conversación que se pidió abrir desde el aviso de mensaje nuevo. */
  chatInicial?: string;
  onChatInicialUsado: () => void;
}) {
  const memoria = useMemoriaDePantallas();
  const turno = useRef(0);
  const [falla, setFalla] = useState("");
  const [busqueda, setBusqueda] = useEnPantalla("mensajes.buscar", "");
  // Una conversación por sucursal (SISTEMA-173): la API manda sólo las de
  // sus sucursales; con varias, se elige una o todas.
  const [sucursal, setSucursal] = useEnPantalla("mensajes.sucursal", "");
  const variasSucursales = branches.length > 1;
  const [anteriores] = useState(() =>
    sucursal
      ? ultimaRespuesta<ChatEnBandeja[]>(memoria, "mensajes", sucursal)
      : memoria?.mensajes,
  );
  const [chats, setChats] = useState<ChatEnBandeja[]>(anteriores ?? []);
  const [cargada, setCargada] = useState(!!anteriores);
  const [puesto, setAbierto] = useEnPantalla<string | undefined>(
    "mensajes.abierto",
    undefined,
  );
  const abierto = chatInicial ?? puesto;
  // Todos los stickers (también los quitados, para los mensajes viejos).
  const [stickersLeidos, setStickers] =
    useRecordado<StickerDeLaGestion[]>("stickers-del-chat");
  const stickers = stickersLeidos ?? null;

  useEffect(() => {
    let vivo = true;
    mensajesApi
      .stickers(token, organizationId)
      .then((lista) => {
        if (vivo) setStickers(lista);
      })
      .catch(() => {
        if (vivo) setStickers((antes) => antes ?? []);
      });
    return () => {
      vivo = false;
    };
  }, [token, organizationId, setStickers]);

  useEffect(() => {
    if (!chatInicial) return;
    setAbierto(chatInicial);
    onChatInicialUsado();
  }, [chatInicial, onChatInicialUsado, setAbierto]);

  const cargarBandeja = useCallback(async () => {
    const solicitud = ++turno.current;
    try {
      const lista = await mensajesApi.bandeja(
        token,
        organizationId,
        sucursal || undefined,
      );
      if (turno.current !== solicitud) return;
      if (sucursal) recordarRespuesta(memoria, "mensajes", sucursal, lista);
      else if (memoria) memoria.mensajes = lista;
      setChats(lista);
      setFalla("");
    } catch (cause) {
      if (turno.current !== solicitud) return;
      setFalla(textoDeError(cause, "No se pudieron ver los mensajes."));
    } finally {
      if (turno.current === solicitud) setCargada(true);
    }
  }, [token, organizationId, sucursal, memoria]);

  useEffect(() => {
    const secuencia = turno;
    void cargarBandeja();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void cargarBandeja();
    }, BANDEJA_MS);
    return () => {
      secuencia.current++;
      window.clearInterval(timer);
    };
  }, [cargarBandeja]);

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLocaleLowerCase("es");
    return texto
      ? chats.filter((chat) =>
          chat.customerName.toLocaleLowerCase("es").includes(texto),
        )
      : chats;
  }, [busqueda, chats]);
  const elegido = chats.find((chat) => chat.id === abierto);
  // Sin la IA habilitada no se ofrece: contestaba con un error (SISTEMA-194).
  const conAsistente =
    cargada && chats.every((chat) => chat.asistente !== false);

  // Botón "Que conteste el asistente" para todas las que esperan respuesta
  // (lo último lo escribió la farmacia): sirve en horario de trabajo, cuando
  // se acumulan y el asistente está puesto sólo para fuera de horario.
  const esperan = chats.filter((chat) => chat.lastAuthor === "CUSTOMER").length;
  const [confirmar, setConfirmar] = useState(false);
  const [pidiendo, setPidiendo] = useState(false);
  const [avisoAsistente, setAvisoAsistente] = useState("");
  const pedirTodas = async () => {
    setPidiendo(true);
    try {
      const { enCola } = await mensajesApi.pedirAlAsistente(
        token,
        organizationId,
      );
      setAvisoAsistente(
        enCola
          ? `El asistente está contestando ${enCola === 1 ? "1 conversación" : `${enCola} conversaciones`}: las respuestas aparecen en unos segundos.`
          : "No hay conversaciones que el asistente pueda contestar.",
      );
    } catch (cause) {
      setAvisoAsistente(
        textoDeError(cause, "No se le pudo pedir al asistente que conteste."),
      );
    } finally {
      setPidiendo(false);
      setConfirmar(false);
    }
  };
  useEffect(() => {
    if (!avisoAsistente) return;
    const timer = window.setTimeout(() => setAvisoAsistente(""), 8_000);
    return () => window.clearTimeout(timer);
  }, [avisoAsistente]);

  return (
    // Ocupa el alto que queda hasta el borde de abajo (SISTEMA-211): el lugar lo
    // reparte la pantalla, sin un número que sólo servía para algunas.
    <div className="grid min-h-[28rem] grow basis-0 max-md:[body:has([data-asistente-flotante])_&]:mb-16 grid-rows-[minmax(0,1fr)] overflow-hidden rounded-xl border border-slate-200 bg-white md:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[24rem_minmax(0,1fr)]">
      <aside
        className={`flex min-h-0 flex-col border-slate-200 md:border-r ${abierto ? "hidden md:flex" : "flex"}`}
      >
        <div className="border-b border-slate-200 p-3">
          <label className="relative block">
            <Search
              size={16}
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
              placeholder="Buscar cliente"
              aria-label="Buscar cliente"
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </label>
          {variasSucursales ? (
            <div className="mt-2">
              <ProductFilterSelect
                compact
                label="Sucursal"
                value={sucursal}
                icon={<Store size={16} aria-hidden />}
                options={[
                  { value: "", label: "Todas" },
                  ...branches.map((b) => ({ value: b.id, label: b.name })),
                ]}
                onChange={setSucursal}
              />
            </div>
          ) : null}
          {conAsistente && (esperan > 0 || avisoAsistente) ? (
            // Un renglón chico: cuántas esperan y el botón (con confirmación
            // en el mismo lugar, porque contesta a varias farmacias).
            <div className="mt-2 flex min-h-8 items-center gap-2 text-xs">
              <Bot size={15} aria-hidden className="shrink-0 text-teal-700" />
              {confirmar ? (
                <>
                  <span className="min-w-0 flex-1 text-slate-700">
                    ¿Que conteste{" "}
                    {esperan === 1 ? "la que espera" : `las ${esperan}`}?
                  </span>
                  <button
                    type="button"
                    disabled={pidiendo}
                    onClick={() => void pedirTodas()}
                    className="h-7 shrink-0 rounded-md bg-teal-700 px-2.5 text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
                  >
                    <span className="text-xs font-semibold">Sí</span>
                  </button>
                  <button
                    type="button"
                    disabled={pidiendo}
                    onClick={() => setConfirmar(false)}
                    aria-label="Cancelar"
                    className="grid size-7 shrink-0 place-items-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 disabled:opacity-50"
                  >
                    <X size={14} aria-hidden />
                  </button>
                </>
              ) : avisoAsistente ? (
                <span
                  role="status"
                  data-signo="bien"
                  className="min-w-0 flex-1 text-teal-800"
                >
                  {avisoAsistente}
                </span>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate text-slate-600">
                    <span className="font-semibold text-slate-800">
                      {esperan}
                    </span>{" "}
                    {esperan === 1 ? "espera respuesta" : "esperan respuesta"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmar(true)}
                    className="h-7 shrink-0 rounded-md border border-teal-200 bg-white px-2.5 text-teal-800 transition-colors hover:border-teal-300 hover:bg-teal-50"
                  >
                    <span className="text-xs font-semibold">
                      Que conteste el asistente
                    </span>
                  </button>
                </>
              )}
            </div>
          ) : null}
        </div>
        <ul data-posicion="mensajes" className="min-h-0 flex-1 overflow-y-auto">
          {filtrados.map((chat) => (
            <li key={chat.id}>
              <button
                type="button"
                onClick={() => setAbierto(chat.id)}
                aria-current={chat.id === abierto ? "true" : undefined}
                className={`flex w-full items-start gap-3 border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50 ${chat.id === abierto ? "bg-marca-970" : ""}`}
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-50 text-sm font-semibold text-teal-700">
                  {chat.customerName.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span
                      className={`truncate text-sm ${chat.sinLeer ? "font-semibold text-slate-900" : "font-medium text-slate-700"}`}
                    >
                      {chat.customerName}
                      {variasSucursales && chat.branchName ? (
                        <span className="font-normal text-slate-500">
                          {" "}
                          · {chat.branchName}
                        </span>
                      ) : null}
                    </span>
                    <span
                      className={`shrink-0 text-[11px] ${chat.sinLeer ? "font-semibold text-teal-700" : "text-slate-400"}`}
                    >
                      {cuandoEnBandeja(chat.lastMessageAt)}
                    </span>
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1 text-xs text-slate-500">
                      {chat.lastAuthor !== "CUSTOMER" ? (
                        <Tildes leido={chat.leidoPorLaFarmacia} />
                      ) : null}
                      <span className="truncate">
                        {chat.lastMessagePreview}
                      </span>
                    </span>
                    {chat.sinLeer ? (
                      <span
                        aria-label={`${chat.sinLeer} sin leer`}
                        className="flex min-w-5 shrink-0 items-center justify-center rounded-full bg-teal-700 px-1.5 text-[11px] font-bold leading-5 text-white"
                      >
                        {chat.sinLeer > 99 ? "99+" : chat.sinLeer}
                      </span>
                    ) : null}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {cargada && !chats.length && !falla ? (
          <p className="m-4 rounded-lg border border-dashed border-slate-200 p-4 text-sm text-slate-500">
            Todavía no te escribió ningún cliente. Los mensajes del chat de la
            tienda llegan acá.
          </p>
        ) : null}
        {cargada && chats.length > 0 && !filtrados.length ? (
          <p className="m-4 text-sm text-slate-500">
            Ningún cliente con ese nombre.
          </p>
        ) : null}
        {falla ? (
          <p role="alert" className="m-4 text-sm text-rose-600">
            {falla}
          </p>
        ) : null}
      </aside>

      <section
        className={`min-h-0 flex-col ${abierto ? "flex" : "hidden md:flex"}`}
      >
        {abierto ? (
          <ConversacionAbierta
            key={abierto}
            token={token}
            organizationId={organizationId}
            chatId={abierto}
            nombre={elegido?.customerName}
            ultimoAutor={elegido?.lastAuthor}
            conAsistente={conAsistente}
            puedeEnsenar={puedeEnsenar}
            stickers={stickers}
            onVolver={() => setAbierto(undefined)}
            onCambio={() => void cargarBandeja()}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-slate-500">
            <MessagesSquare size={32} aria-hidden className="text-teal-600" />
            Elegí una conversación para leerla y contestar.
          </div>
        )}
      </section>
    </div>
  );
}

/** Un tilde: enviado; dos: la farmacia lo leyó. */
function Tildes({ leido }: { leido: boolean }) {
  return leido ? (
    <CheckCheck
      size={14}
      aria-label="Leído por el cliente"
      className="shrink-0 text-teal-600"
    />
  ) : (
    <Check size={14} aria-label="Enviado" className="shrink-0 text-slate-400" />
  );
}

function ConversacionAbierta({
  token,
  organizationId,
  chatId,
  nombre,
  ultimoAutor,
  conAsistente,
  puedeEnsenar,
  stickers,
  onVolver,
  onCambio,
}: {
  token: string;
  organizationId: string;
  chatId: string;
  nombre?: string;
  /** Según la bandeja, mientras llega la conversación. */
  ultimoAutor?: ChatEnBandeja["lastAuthor"];
  /** Se puede pedir que conteste el asistente. */
  conAsistente: boolean;
  puedeEnsenar: boolean;
  stickers: StickerDeLaGestion[] | null;
  onVolver: () => void;
  onCambio: () => void;
}) {
  // Cada conversación recuerda sus mensajes, lo que se estaba escribiendo y lo
  // que se está mandando: al ir a otra (o a otra pantalla) y volver, sigue como
  // se dejó en lugar de vaciarse y volver a llenarse (SISTEMA-194).
  const [leidos, setMensajes] = useRecordado<MensajeChat[]>(
    "conversacion",
    chatId,
  );
  const mensajes = leidos ?? SIN_MENSAJES;
  const [pendientes, setPendientes] = useEnPantalla(
    `mensajes.pendientes.${chatId}`,
    SIN_PENDIENTES,
  );
  const [leidoHasta, setLeidoHasta] = useRecordado<string>(
    "conversacion.leida",
    chatId,
  );
  const [farmaciaEscribiendo, setFarmaciaEscribiendo] = useState(false);
  const ultimoAviso = useRef(0);
  const [farmacia, setFarmacia] = useState(nombre ?? "");
  const [texto, setTexto] = useEnPantalla(`mensajes.texto.${chatId}`, "");
  const [falla, setFalla] = useState("");
  // Respuestas del equipo ya enseñadas al asistente: si se olvidaran, el botón
  // volvería a ofrecerse y quedarían repetidas.
  const [ensenados, setEnsenados] = useEnPantalla<
    Record<string, "enviando" | "listo" | "fallo">
  >(`mensajes.ensenados.${chatId}`, {});
  const ensenar = async (pregunta: MensajeChat, respuesta: MensajeChat) => {
    setEnsenados((antes) => ({ ...antes, [respuesta.id]: "enviando" }));
    try {
      await mensajesApi.ensenar(token, organizationId, {
        question: pregunta.body.slice(0, LARGO_PREGUNTA_ASISTENTE),
        answer: respuesta.body.slice(0, LARGO_RESPUESTA_ASISTENTE),
        fromMessageId: pregunta.id,
      });
      setEnsenados((antes) => ({ ...antes, [respuesta.id]: "listo" }));
    } catch {
      setEnsenados((antes) => ({ ...antes, [respuesta.id]: "fallo" }));
    }
  };
  // "Que conteste el asistente" en esta conversación: el último mensaje es de
  // la farmacia. Se va solo cuando llega la respuesta.
  const esperaRespuesta =
    (mensajes.at(-1)?.author ?? ultimoAutor) === "CUSTOMER";
  const [pedidoAlAsistente, setPedidoAlAsistente] = useState<
    "enviando" | "pedido" | null
  >(null);
  useEffect(() => {
    if (!esperaRespuesta) setPedidoAlAsistente(null);
  }, [esperaRespuesta]);
  const pedirAlAsistente = async () => {
    setPedidoAlAsistente("enviando");
    setFalla("");
    try {
      const { enCola } = await mensajesApi.pedirAlAsistente(
        token,
        organizationId,
        [chatId],
      );
      if (enCola) setPedidoAlAsistente("pedido");
      else {
        setPedidoAlAsistente(null);
        setFalla("El asistente no puede contestar esta conversación.");
      }
    } catch (cause) {
      setPedidoAlAsistente(null);
      setFalla(
        textoDeError(cause, "No se le pudo pedir al asistente que conteste."),
      );
    }
  };
  const ultimo = useRef(mensajes.at(-1)?.createdAt);
  const consultando = useRef(false);
  const fondo = useRef<HTMLDivElement>(null);
  // La bandeja se avisa por ref: un callback nuevo no reinicia la consulta.
  const avisarCambio = useRef(onCambio);
  useEffect(() => {
    avisarCambio.current = onCambio;
  }, [onCambio]);
  const campo = useRef<HTMLTextAreaElement>(null);
  const selectorDeArchivos = useRef<HTMLInputElement>(null);
  const imagenes = useMemo(
    () => new Map((stickers ?? []).map((s) => [s.id, s.dataUrl])),
    [stickers],
  );
  const paraElegir = useMemo(
    () =>
      stickers
        ?.filter((s) => s.active)
        .map((s) => ({ id: s.id, title: s.title, src: s.dataUrl })) ?? null,
    [stickers],
  );

  const consultar = useCallback(async () => {
    if (consultando.current) return;
    consultando.current = true;
    try {
      const respuesta = await mensajesApi.conversacion(
        token,
        organizationId,
        chatId,
        ultimo.current,
        true,
      );
      setFarmacia(respuesta.customerName);
      setLeidoHasta(respuesta.leidoPorLaFarmaciaHasta ?? undefined);
      setFarmaciaEscribiendo(Boolean(respuesta.farmaciaEscribiendo));
      if (respuesta.mensajes.length) {
        setMensajes((actuales = SIN_MENSAJES) => {
          const unidos = unirMensajes(actuales, respuesta.mensajes);
          ultimo.current = unidos.at(-1)?.createdAt;
          return unidos;
        });
        // Leído: el numerito del menú y la bandeja se ponen al día.
        window.dispatchEvent(new Event(EVENTO_MENSAJES_LEIDOS));
        avisarCambio.current();
      } else if (!ultimo.current) setMensajes(SIN_MENSAJES);
      setFalla("");
    } catch (cause) {
      setFalla(
        cause instanceof ErrorDeMensajes && cause.status === 404
          ? "No encontramos esa conversación."
          : textoDeError(cause, "No se pudo ver la conversación."),
      );
    } finally {
      consultando.current = false;
    }
  }, [token, organizationId, chatId, setMensajes, setLeidoHasta]);

  useEffect(() => {
    void consultar();
    campo.current?.focus();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void consultar();
    }, CONVERSACION_MS);
    return () => window.clearInterval(timer);
  }, [consultar]);

  // El campo crece con el texto hasta 160 px y vuelve a un renglón al enviar.
  useLayoutEffect(() => {
    const el = campo.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(Math.max(el.scrollHeight + 2, 48), 160)}px`;
  }, [texto]);

  const abajoDeTodo = useRef(true);
  // Antes de pintar: si no, al abrir una charla se ven un instante los
  // mensajes de arriba y recién después salta al último (SISTEMA-194).
  useLayoutEffect(() => {
    fondo.current?.scrollIntoView({ block: "end" });
    abajoDeTodo.current = true;
  }, [mensajes.length, pendientes.length, farmaciaEscribiendo]);

  const mandar = async (pendiente: Pendiente) => {
    setPendientes((actuales) => [
      ...actuales.filter((p) => p.requestId !== pendiente.requestId),
      { ...pendiente, fallo: false },
    ]);
    try {
      const guardado = pendiente.archivo
        ? await mensajesApi.adjuntar(
            token,
            organizationId,
            chatId,
            pendiente.requestId,
            pendiente.archivo.nombre,
            pendiente.archivo.contenido,
          )
        : await mensajesApi.responder(
            token,
            organizationId,
            chatId,
            pendiente.stickerId
              ? {
                  requestId: pendiente.requestId,
                  stickerId: pendiente.stickerId,
                }
              : { requestId: pendiente.requestId, body: pendiente.body },
          );
      setMensajes((actuales = SIN_MENSAJES) => {
        const unidos = unirMensajes(actuales, [guardado]);
        ultimo.current = unidos.at(-1)?.createdAt;
        return unidos;
      });
      setPendientes((actuales) =>
        actuales.filter((p) => p.requestId !== pendiente.requestId),
      );
      avisarCambio.current();
    } catch (cause) {
      // Se conserva el mismo id: reintentar no lo duplica.
      setPendientes((actuales) =>
        actuales.map((p) =>
          p.requestId === pendiente.requestId ? { ...p, fallo: true } : p,
        ),
      );
      setFalla(textoDeError(cause, "No se pudo enviar el mensaje."));
    }
  };

  // Lo que se estaba mandando cuando se salió se manda de nuevo: con el mismo id
  // no se duplica, y si falló queda «No se envió» en lugar de perderse.
  const mandarDeNuevo = useRef(mandar);
  useEffect(() => {
    mandarDeNuevo.current = mandar;
  });
  const [sinTerminar] = useState(() => pendientes.filter((p) => !p.fallo));
  useEffect(() => {
    for (const pendiente of sinTerminar) void mandarDeNuevo.current(pendiente);
  }, [sinTerminar]);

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
          `${archivo.name}: ${textoDeError(cause, "No se pudo mandar el archivo.")}`,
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

  const enviar = () => {
    const limpio = texto.trim();
    if (!limpio) return;
    setTexto("");
    void mandar({
      requestId: crypto.randomUUID(),
      body: limpio,
      desde: new Date().toISOString(),
      fallo: false,
    });
  };

  return (
    <>
      <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
        <button
          type="button"
          onClick={onVolver}
          aria-label="Volver a los mensajes"
          className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 md:hidden"
        >
          <ArrowLeft size={18} aria-hidden />
        </button>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-50 text-sm font-semibold text-teal-700">
          {(farmacia || "?").slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-800">
            {farmacia || <Espera>Cargando…</Espera>}
          </p>
          <p className="text-xs text-slate-500">Chat de la tienda online</p>
        </div>
        {conAsistente && esperaRespuesta ? (
          <Boton
            variante="suave"
            icono={<Bot size={15} />}
            disabled={pedidoAlAsistente !== null}
            onClick={() => void pedirAlAsistente()}
          >
            {pedidoAlAsistente === "pedido"
              ? "El asistente está contestando…"
              : "Que conteste el asistente"}
          </Boton>
        ) : null}
      </header>

      <div
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto bg-slate-50 px-4 py-4 md:px-8"
        onScroll={(event) => {
          const el = event.currentTarget;
          abajoDeTodo.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        // Una foto que termina de bajar agranda la charla: si estaba abajo de
        // todo, sigue abajo (igual que en el catálogo).
        onLoadCapture={() => {
          if (abajoDeTodo.current)
            fondo.current?.scrollIntoView({ block: "end" });
        }}
      >
        {!leidos && !falla ? (
          <p className="m-auto text-sm text-slate-500">
            <Espera>Cargando la conversación…</Espera>
          </p>
        ) : null}
        {mensajes.map((mensaje, i) => {
          const dia = diaDelMensaje(mensaje.createdAt);
          const anterior = mensajes[i - 1];
          const nuevoDia =
            !anterior || diaDelMensaje(anterior.createdAt) !== dia;
          // Lo del asistente también va de nuestro lado, con otro color.
          const delAsistente = mensaje.author === "BOT";
          const nuestro = mensaje.author !== "CUSTOMER";
          // Una respuesta de texto del equipo a una pregunta de texto de la
          // farmacia se le puede enseñar al asistente.
          const paraEnsenar =
            mensaje.author === "STAFF" &&
            !mensaje.attachment &&
            !mensaje.stickerId &&
            anterior?.author === "CUSTOMER" &&
            !anterior.attachment &&
            !anterior.stickerId
              ? anterior
              : null;
          // Un sticker o sólo 1 a 3 emojis: grandes y sin globo.
          const sticker =
            Boolean(mensaje.stickerId) ||
            esImagenDelChat(mensaje.attachment?.type) ||
            (!mensaje.attachment && esSticker(mensaje.body));
          // El nombre de quien escribió, cuando cambia.
          const otroAutor =
            !anterior || anterior.authorName !== mensaje.authorName || nuevoDia;
          return (
            <Fragment key={mensaje.id}>
              {nuevoDia ? (
                <p className="my-1 self-center rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-500 shadow-sm">
                  {dia}
                </p>
              ) : null}
              <div
                className={`flex max-w-[75%] flex-col whitespace-pre-line break-words ${
                  sticker
                    ? nuestro
                      ? "self-end items-end text-slate-700"
                      : "self-start items-start text-slate-700"
                    : `rounded-2xl px-3.5 py-2 text-sm shadow-sm ${
                        delAsistente
                          ? "self-end rounded-tr-md border border-teal-200 bg-teal-50 text-slate-800"
                          : nuestro
                            ? "self-end rounded-tr-md bg-teal-700 text-white"
                            : "self-start rounded-tl-md border border-slate-200 bg-white text-slate-800"
                      }`
                }`}
              >
                {otroAutor ? (
                  <span
                    className={`mb-0.5 flex items-center gap-1 text-[11px] font-semibold ${nuestro && !sticker && !delAsistente ? "text-white/80" : "text-teal-700"}`}
                  >
                    {delAsistente ? <Bot size={12} aria-hidden /> : null}
                    {mensaje.authorName}
                  </span>
                ) : null}
                {mensaje.attachment ? (
                  <ArchivoAdjunto
                    token={token}
                    organizationId={organizationId}
                    chatId={chatId}
                    messageId={mensaje.id}
                    adjunto={mensaje.attachment}
                    nuestro={nuestro}
                  />
                ) : mensaje.stickerId ? (
                  <ImagenSticker
                    src={imagenes.get(mensaje.stickerId)}
                    title={mensaje.body}
                  />
                ) : sticker ? (
                  <span className="text-5xl leading-tight">{mensaje.body}</span>
                ) : (
                  <>
                    {mensaje.body}
                    {mensaje.shortcuts?.length ? (
                      // La farmacia los ve como botones que la llevan
                      // directo (el comprobante, la búsqueda, la ficha...).
                      <span className="mt-2 flex flex-col gap-1 rounded-xl border border-teal-200 bg-white px-3 py-1.5 text-xs text-slate-700">
                        <span className="text-[11px] text-slate-500">
                          Le dejó{" "}
                          {mensaje.shortcuts.length === 1
                            ? "este botón"
                            : "estos botones"}
                          :
                        </span>
                        {mensaje.shortcuts.map((atajo) => (
                          <span
                            key={`${atajo.tipo}-${atajo.etiqueta}`}
                            className="flex items-center gap-1.5 font-semibold"
                          >
                            {atajo.tipo === "documento" ? (
                              <FileText
                                size={14}
                                aria-hidden
                                className="shrink-0 text-teal-700"
                              />
                            ) : (
                              <MousePointerClick
                                size={14}
                                aria-hidden
                                className="shrink-0 text-teal-700"
                              />
                            )}
                            {atajo.etiqueta}
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </>
                )}
                <span
                  className={`mt-0.5 flex items-center gap-1 self-end text-[10px] ${sticker || delAsistente ? "text-slate-400" : nuestro ? "text-white/85" : "text-slate-400"}`}
                >
                  {horaDelMensaje(mensaje.createdAt)}
                  {nuestro ? (
                    leidoHasta && leidoHasta >= mensaje.createdAt ? (
                      <CheckCheck size={13} aria-label="Leído por el cliente" />
                    ) : (
                      <Check size={13} aria-label="Enviado" />
                    )
                  ) : null}
                </span>
              </div>
              {conAsistente && puedeEnsenar && paraEnsenar ? (
                <BotonEnsenar
                  estado={ensenados[mensaje.id]}
                  onEnsenar={() => void ensenar(paraEnsenar, mensaje)}
                />
              ) : null}
            </Fragment>
          );
        })}
        {/* Igual que ya enviado (SISTEMA-194): al confirmarse no cambia de
            tamaño ni de color. El reloj aparece sólo si tarda. */}
        {pendientes.map((pendiente) => {
          const sticker =
            Boolean(pendiente.stickerId) ||
            (!pendiente.archivo && esSticker(pendiente.body));
          return (
            <div
              key={pendiente.requestId}
              className={`flex max-w-[75%] flex-col self-end whitespace-pre-line break-words ${sticker ? "items-end text-slate-700" : "rounded-2xl rounded-tr-md bg-teal-700 px-3.5 py-2 text-sm text-white shadow-sm"}`}
            >
              {pendiente.stickerId ? (
                <ImagenSticker
                  src={imagenes.get(pendiente.stickerId)}
                  title={pendiente.body}
                />
              ) : pendiente.archivo ? (
                <span className="flex items-center gap-2">
                  <Paperclip size={14} aria-hidden /> {pendiente.body}
                </span>
              ) : sticker ? (
                <span className="text-5xl leading-tight">{pendiente.body}</span>
              ) : (
                pendiente.body
              )}
              {pendiente.fallo ? (
                <button
                  type="button"
                  onClick={() => void mandar(pendiente)}
                  className={`mt-1 flex items-center gap-1 self-end text-[11px] font-semibold underline ${sticker ? "text-rose-600" : ""}`}
                >
                  <RotateCw size={12} aria-hidden /> No se envió. Reintentar
                </button>
              ) : (
                <span
                  className={`mt-0.5 flex items-center gap-1 self-end text-[10px] ${sticker ? "text-slate-400" : "text-white/85"}`}
                >
                  {horaDelMensaje(pendiente.desde)}
                  <Clock3
                    size={13}
                    aria-label="Enviando"
                    className="aparece-si-tarda"
                  />
                </span>
              )}
            </div>
          );
        })}
        {farmaciaEscribiendo ? (
          <div
            role="status"
            aria-label={`${farmacia} está escribiendo`}
            className="flex items-center gap-1 self-start rounded-2xl rounded-tl-md border border-slate-200 bg-white px-3.5 py-3 shadow-sm"
          >
            {[0, 150, 300].map((demora) => (
              <span
                key={demora}
                aria-hidden
                className="size-1.5 animate-bounce rounded-full bg-teal-600"
                style={{ animationDelay: `${demora}ms` }}
              />
            ))}
          </div>
        ) : null}
        <div ref={fondo} />
      </div>

      {falla ? (
        <p role="alert" className="px-4 pt-2 text-xs text-rose-600">
          {falla}
        </p>
      ) : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          enviar();
        }}
        // A la derecha, el lugar del botón redondo del asistente, si está.
        className="flex items-end gap-2 border-t border-slate-200 bg-white p-3 md:[body:has([data-asistente-flotante])_&]:pr-20"
      >
        <div className="flex h-12 items-center">
          <SelectorChat
            onEmoji={ponerEmoji}
            stickers={paraElegir}
            onSticker={(elegido) =>
              void mandar({
                requestId: crypto.randomUUID(),
                body: elegido.title,
                stickerId: elegido.id,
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
        </div>
        <textarea
          ref={campo}
          rows={1}
          value={texto}
          maxLength={1000}
          aria-label="Tu respuesta"
          placeholder="Escribí tu respuesta… (Enter envía, Shift+Enter cambia de renglón)"
          onChange={(event) => {
            setTexto(event.target.value);
            // La farmacia ve que alguien está escribiendo (DRO-40).
            const ahora = Date.now();
            if (tocaAvisar(event.target.value, ultimoAviso.current, ahora)) {
              ultimoAviso.current = ahora;
              void mensajesApi.escribiendo(token, organizationId, chatId);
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
              enviar();
            }
          }}
          // Un renglón a la altura del botón Enviar; crece al escribir más.
          className="h-12 max-h-40 min-h-12 flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-[13px] text-sm leading-5 focus:border-teal-600 focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={!texto.trim()}
          className="inline-flex h-12 shrink-0 items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:bg-slate-300"
        >
          <SendHorizontal size={17} aria-hidden /> Enviar
        </button>
      </form>
    </>
  );
}

/** Un sticker en la conversación; si no se cargó la imagen, su nombre. */
/** Topes de la API (catalogo-chat-asistente.ts). */
const LARGO_PREGUNTA_ASISTENTE = 300;
const LARGO_RESPUESTA_ASISTENTE = 1000;

/** Enseñarle al asistente lo que contestó el equipo (DRO-39). */
function BotonEnsenar({
  estado,
  onEnsenar,
}: {
  estado?: "enviando" | "listo" | "fallo";
  onEnsenar: () => void;
}) {
  if (estado === "listo")
    return (
      <span className="-mt-1 flex items-center gap-1 self-end text-[11px] text-teal-700">
        <Check size={12} aria-hidden /> El asistente ya lo sabe
      </span>
    );
  return (
    <button
      type="button"
      disabled={estado === "enviando"}
      onClick={onEnsenar}
      title="El asistente va a contestar esto cuando le pregunten algo parecido"
      className="-mt-1 flex items-center gap-1 self-end rounded px-1 text-[11px] text-slate-400 hover:text-teal-700 disabled:opacity-50"
    >
      <GraduationCap size={12} aria-hidden />
      <span>
        {estado === "fallo"
          ? "No se pudo enseñar. Reintentar"
          : "Enseñar al asistente"}
      </span>
    </button>
  );
}

function ImagenSticker({ src, title }: { src?: string; title: string }) {
  if (!src)
    return (
      <span className="rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-500">
        Sticker: {title}
      </span>
    );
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
 * Un archivo del chat. La foto se baja con la sesión y se muestra; lo demás
 * es una tarjeta que lo baja al tocarla.
 */
function ArchivoAdjunto({
  token,
  organizationId,
  chatId,
  messageId,
  adjunto,
  nuestro,
}: {
  token: string;
  organizationId: string;
  chatId: string;
  messageId: string;
  adjunto: AdjuntoDelChat;
  nuestro: boolean;
}) {
  const imagen = esImagenDelChat(adjunto.type);
  const memoria = useMemoriaDePantallas();
  const [url, setUrl] = useState(() => fotoGuardada(memoria, messageId));
  const [falla, setFalla] = useState("");
  const falta = imagen && !url;

  useEffect(() => {
    if (!falta) return;
    let vivo = true;
    mensajesApi
      .archivo(token, organizationId, chatId, messageId)
      .then(async (contenido) => {
        if (!vivo) return;
        const direccion = URL.createObjectURL(contenido);
        guardarFoto(memoria, messageId, direccion);
        // El recuadro queda hasta que la foto está lista para dibujarse: si
        // no, la charla se achica y se agranda de golpe.
        const foto = new Image();
        foto.src = direccion;
        await foto.decode().catch(() => undefined);
        if (vivo) setUrl(direccion);
      })
      .catch(() => {
        if (vivo) setFalla("No se pudo ver la foto.");
      });
    return () => {
      vivo = false;
    };
  }, [falta, memoria, token, organizationId, chatId, messageId]);

  const bajar = async () => {
    setFalla("");
    try {
      const contenido = await mensajesApi.archivo(
        token,
        organizationId,
        chatId,
        messageId,
      );
      const enlace = document.createElement("a");
      enlace.href = URL.createObjectURL(contenido);
      enlace.download = adjunto.name;
      enlace.click();
      window.setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
    } catch (cause) {
      setFalla(textoDeError(cause, "No se pudo bajar el archivo."));
    }
  };

  if (imagen)
    return url ? (
      <a href={url} target="_blank" rel="noreferrer" title={adjunto.name}>
        <img
          src={url}
          alt={adjunto.name}
          className="max-h-72 max-w-72 rounded-xl border border-slate-200 object-cover shadow-sm"
        />
      </a>
    ) : (
      <span className="grid h-40 w-56 place-items-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-500">
        {falla || <Espera>Cargando foto…</Espera>}
      </span>
    );
  return (
    <button
      type="button"
      onClick={() => void bajar()}
      title={`Bajar ${adjunto.name}`}
      className={`flex min-w-0 items-center gap-2.5 rounded-xl px-1 py-0.5 text-left ${nuestro ? "text-white" : "text-slate-800"}`}
    >
      <FileText size={28} aria-hidden className="shrink-0 opacity-80" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{adjunto.name}</span>
        <span
          className={`block text-[11px] ${nuestro ? "text-white/85" : "text-slate-500"}`}
        >
          {falla || pesoLegible(adjunto.size)}
        </span>
      </span>
      <Download size={16} aria-hidden className="shrink-0 opacity-80" />
    </button>
  );
}
