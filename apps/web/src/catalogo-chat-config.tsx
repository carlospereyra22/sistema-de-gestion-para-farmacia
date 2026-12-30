import { useState, type ReactNode } from "react";
import { ChevronDown, CopyCheck, MessageCircle, Plus, X } from "lucide-react";
import { ProductFilterSelect } from "./product-filter-select";

import type {
  ConfiguracionCatalogo,
  FranjaHorario,
  ModoAsistente,
} from "./lib/catalogo-online-api";
import { FeriadosDelChat } from "./catalogo-chat-feriados";
import { FranjasDelDia } from "./catalogo-chat-franjas";
import { DIAS_SEMANA } from "./lib/mensajes";
import { PhoneInput } from "./phone-input";
import { useEnPantalla } from "./lib/en-pantalla";

/** Topes de la API (catalogo-chat-reglas.ts). */
const MAX_CONSULTAS = 4;
const LARGO_CONSULTA = 60;
/** Franja que se propone al prender un día. */
const FRANJA_INICIAL = { from: "08:00", to: "17:00" };

const campo =
  "mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal shadow-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/10";

export type CamposChat = Pick<
  ConfiguracionCatalogo,
  | "chatEnabled"
  | "chatBubble"
  | "chatGreeting"
  | "chatQuickReplies"
  | "chatHours"
  | "chatHolidays"
  | "chatBotEnabled"
  | "chatBotMode"
  | "chatBotStaffSilenceMinutes"
  | "chatRetentionDays"
  | "chatBotAi"
  | "chatBotHabilitado"
  | "whatsappPhone"
>;

/** Cada cuánto se borran los mensajes del chat (SISTEMA-137). */
const PLAZOS_DE_MENSAJES = [
  { value: "", label: "Nunca" },
  { value: "7", label: "De más de 7 días" },
  { value: "15", label: "De más de 15 días" },
  { value: "30", label: "De más de 30 días" },
  { value: "90", label: "De más de 90 días" },
];

const MODOS: { modo: ModoAsistente; nombre: string; ayuda: string }[] = [
  {
    modo: "FUERA_DE_HORARIO",
    nombre: "Fuera de horario",
    ayuda: "Contesta cuando no atendés, según el horario de arriba.",
  },
  {
    modo: "SIEMPRE",
    nombre: "Siempre",
    ayuda:
      "Contesta al toque. Si alguien de tu equipo escribió hace poco en esa conversación, se queda callado.",
  },
];

/**
 * Chat del catálogo (DRO-39). La farmacia con usuario escribe desde una
 * ventanita del catálogo y la droguería contesta desde Catálogo online >
 * Mensajes. Se configura la ventanita, las consultas rápidas, el horario de
 * atención y un WhatsApp secundario. Prendido o no, la configuración se
 * despliega y se cierra desde el encabezado (pedido del usuario).
 */
export function CatalogoChatConfig({
  datos,
  onCambiar,
  stickers,
  aprendizaje,
  abiertoAlInicio = false,
  fijo = false,
}: {
  datos: CamposChat;
  onCambiar: (cambios: Partial<CamposChat>) => void;
  /** La sección de stickers (se guarda sola, aparte de esta configuración). */
  stickers?: ReactNode;
  /** Lo que aprendió el asistente (también se guarda solo). */
  aprendizaje?: ReactNode;
  abiertoAlInicio?: boolean;
  /**
   * Solo en su pestaña (SISTEMA-179): prendido se ve siempre abierto, sin
   * «Ocultar» ni «Configurar».
   */
  fijo?: boolean;
}) {
  const [abierto, setAbierto] = useState(abiertoAlInicio);
  const desplegado = datos.chatEnabled && (fijo || abierto);
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center gap-3 p-4">
        <button
          type="button"
          aria-expanded={desplegado}
          disabled={!datos.chatEnabled || fijo}
          onClick={() => setAbierto((antes) => !antes)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535">
            <MessageCircle size={16} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-medium text-slate-800">
              Chat con los clientes
            </span>
            <span className="block text-xs text-slate-500">
              Un botón abajo a la derecha de la tienda, con tu color principal.
              El cliente que entró con su usuario te escribe ahí y vos contestás
              desde la pestaña Mensajes.
            </span>
          </span>
          {datos.chatEnabled && !fijo ? (
            <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-teal-700 hover:bg-teal-50">
              <span className="text-xs font-semibold">
                {desplegado ? "Ocultar" : "Configurar"}
              </span>
              <ChevronDown
                size={15}
                aria-hidden
                className={`transition-transform ${desplegado ? "rotate-180" : ""}`}
              />
            </span>
          ) : null}
        </button>
        <Switch
          etiqueta="Chat con los clientes"
          activo={datos.chatEnabled}
          onCambiar={(chatEnabled) => {
            onCambiar({ chatEnabled });
            setAbierto(chatEnabled);
          }}
        />
      </div>
      {desplegado ? (
        <div className="grid gap-6 border-t border-slate-100 p-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="flex min-w-0 flex-col gap-6">
            <Bloque titulo="La ventanita">
              <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                <label className="text-sm font-medium text-slate-700">
                  Texto de la burbuja
                  <input
                    className={campo}
                    value={datos.chatBubble}
                    maxLength={40}
                    placeholder="Chateá con nosotros"
                    onChange={(event) =>
                      onCambiar({ chatBubble: event.target.value })
                    }
                  />
                  <span className="mt-1 block text-xs font-normal text-slate-500">
                    Sale unos segundos al lado del botón. Vacío, no sale.
                  </span>
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Saludo
                  <input
                    className={campo}
                    value={datos.chatGreeting}
                    maxLength={200}
                    required
                    onChange={(event) =>
                      onCambiar({ chatGreeting: event.target.value })
                    }
                  />
                  <span className="mt-1 block text-xs font-normal text-slate-500">
                    El primer mensaje que ve el cliente.
                  </span>
                </label>
              </div>
              <ConsultasRapidas
                consultas={datos.chatQuickReplies}
                onCambiar={(chatQuickReplies) =>
                  onCambiar({ chatQuickReplies })
                }
              />
            </Bloque>

            <Bloque
              titulo="Horario de atención"
              ayuda='Fuera de horario, el cliente ve "Te respondemos mañana a las 8:00" y puede dejarte el mensaje igual. Sin ningún día, no se avisa nada.'
            >
              <Horario
                horario={datos.chatHours}
                onCambiar={(chatHours) => onCambiar({ chatHours })}
              />
            </Bloque>

            {datos.chatHours.length ? (
              <Bloque
                titulo="Días especiales"
                ayuda="Un día que atendés con otro horario o no atendés (un feriado, inventario). El resto de los días, el horario de arriba."
              >
                <FeriadosDelChat
                  guardados={datos.chatHolidays}
                  onCambiar={(chatHolidays) => onCambiar({ chatHolidays })}
                />
              </Bloque>
            ) : null}

            <Bloque
              titulo="Asistente automático"
              ayuda="Contesta solo lo básico con los datos reales del sistema: cómo va el pedido, si hay stock y a qué precio, el horario y lo que tu equipo le enseñe. Si el cliente pide hablar con una persona, se calla hasta que alguien de tu equipo conteste."
            >
              <Asistente datos={datos} onCambiar={onCambiar} />
              {datos.chatBotEnabled && aprendizaje ? aprendizaje : null}
            </Bloque>

            <Bloque
              titulo="WhatsApp (opcional)"
              ayuda='Abajo de la ventanita aparece "o escribinos por WhatsApp", y a quien no tiene usuario se le ofrece para pedirlo.'
            >
              <div className="max-w-xl">
                <PhoneInput
                  label="Número de WhatsApp"
                  value={datos.whatsappPhone}
                  onChange={(telefono) =>
                    onCambiar({ whatsappPhone: telefono || null })
                  }
                />
              </div>
            </Bloque>

            <Bloque
              titulo="Mensajes viejos"
              ayuda="Para que no se acumulen: los mensajes más viejos que el plazo se borran solos, con sus archivos, de las dos puntas. Los pedidos que salieron del chat no se tocan."
            >
              <div className="max-w-xs text-sm text-slate-500">
                <p className="mb-1">Borrar los mensajes</p>
                <ProductFilterSelect
                  compact
                  label="Borrar los mensajes"
                  icon={null}
                  value={String(datos.chatRetentionDays ?? "")}
                  options={PLAZOS_DE_MENSAJES}
                  onChange={(valor) =>
                    onCambiar({
                      chatRetentionDays: valor ? Number(valor) : null,
                    })
                  }
                />
              </div>
            </Bloque>

            {stickers ? (
              <Bloque
                titulo="Stickers"
                ayuda="Los mandan los clientes y tu equipo desde el botón 😊 del chat. Los cambios de esta parte se guardan al momento."
              >
                {stickers}
              </Bloque>
            ) : null}
          </div>
          <VistaPrevia datos={datos} />
        </div>
      ) : null}
    </section>
  );
}

function Switch({
  etiqueta,
  activo,
  onCambiar,
}: {
  etiqueta: string;
  activo: boolean;
  onCambiar: (activo: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      onClick={() => onCambiar(!activo)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${activo ? "bg-teal-600" : "bg-slate-300"}`}
    >
      <span
        className={`absolute top-0.5 size-5 rounded-full bg-blanco shadow transition-all ${activo ? "left-[22px]" : "left-0.5"}`}
      />
    </button>
  );
}

/** Prender el asistente y elegir cuándo contesta. */
function Asistente({
  datos,
  onCambiar,
}: {
  datos: CamposChat;
  onCambiar: (cambios: Partial<CamposChat>) => void;
}) {
  // El superadmin no habilitó la IA del catálogo (DRO-46): no contesta.
  if (datos.chatBotHabilitado === false)
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
        El asistente automático no está habilitado para esta empresa. Pedí que
        te lo habiliten para que conteste a los clientes.
      </p>
    );
  const sinHorario =
    datos.chatBotEnabled &&
    datos.chatBotMode === "FUERA_DE_HORARIO" &&
    datos.chatHours.length === 0;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Switch
          etiqueta="Asistente automático"
          activo={datos.chatBotEnabled}
          onCambiar={(chatBotEnabled) => onCambiar({ chatBotEnabled })}
        />
        <span className="text-sm text-slate-700">
          {datos.chatBotEnabled ? "Prendido" : "Apagado"}
        </span>
        <span
          data-signo="bien"
          className={`ml-auto rounded-full px-2 py-0.5 text-xs font-medium ${datos.chatBotAi ? "bg-teal-50 text-teal-700" : "bg-slate-100 text-slate-600"}`}
          title={
            datos.chatBotAi
              ? "El servidor tiene una IA para entender mejor las preguntas. Las respuestas salen igual de los datos del sistema."
              : "Entiende las preguntas por palabras clave. Para que entienda mejor, se le puede conectar una IA gratuita (ver la documentación)."
          }
        >
          {datos.chatBotAi ? "Con IA" : "Sin IA: palabras clave"}
        </span>
      </div>
      {datos.chatBotEnabled ? (
        <div
          role="radiogroup"
          aria-label="Cuándo contesta el asistente"
          className="grid gap-2 sm:grid-cols-2"
        >
          {MODOS.map(({ modo, nombre, ayuda }) => {
            const elegido = datos.chatBotMode === modo;
            return (
              <button
                key={modo}
                type="button"
                role="radio"
                aria-checked={elegido}
                onClick={() => onCambiar({ chatBotMode: modo })}
                className={`rounded-xl border px-3 py-2 text-left transition-colors ${elegido ? "border-teal-600 bg-teal-50/60" : "border-slate-200 bg-white hover:border-teal-300"}`}
              >
                <span className="block text-sm font-semibold text-slate-800">
                  {nombre}
                </span>
                <span className="block text-xs text-slate-500">{ayuda}</span>
              </button>
            );
          })}
        </div>
      ) : null}
      {datos.chatBotEnabled ? (
        <SilencioPorElEquipo datos={datos} onCambiar={onCambiar} />
      ) : null}
      {sinHorario ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Sin horario de atención cargado, el asistente nunca está fuera de
          horario y no va a contestar. Cargá el horario o elegí "Siempre".
        </p>
      ) : null}
    </div>
  );
}

/**
 * Si alguien del equipo escribe, el asistente se calla unos minutos para no
 * pisarlo, en los dos modos (DRO-40, antes fijo en 15 y sólo con "siempre").
 */
function SilencioPorElEquipo({
  datos,
  onCambiar,
}: {
  datos: CamposChat;
  onCambiar: (cambios: Partial<CamposChat>) => void;
}) {
  const minutos = datos.chatBotStaffSilenceMinutes;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 px-3 py-2">
      <Switch
        etiqueta="Se calla cuando contesta alguien del equipo"
        activo={minutos > 0}
        onCambiar={(activo) =>
          onCambiar({ chatBotStaffSilenceMinutes: activo ? 15 : 0 })
        }
      />
      <span className="min-w-0 flex-1 basis-40 text-sm text-slate-700">
        {minutos > 0
          ? "Si alguien del equipo contesta, el asistente deja de contestar en esa conversación durante"
          : "El asistente sigue contestando aunque conteste alguien del equipo."}
      </span>
      {minutos > 0 ? (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="number"
            min={1}
            max={1440}
            inputMode="numeric"
            aria-label="Minutos que se calla el asistente"
            value={minutos}
            onChange={(event) => {
              const valor = Math.trunc(Number(event.target.value));
              onCambiar({
                chatBotStaffSilenceMinutes: Number.isFinite(valor)
                  ? Math.min(1440, Math.max(1, valor))
                  : 15,
              });
            }}
            className="h-9 w-20 rounded-lg border border-slate-200 px-2 text-right"
          />
          minutos
        </label>
      ) : null}
    </div>
  );
}

function Bloque({
  titulo,
  ayuda,
  children,
}: {
  titulo: string;
  ayuda?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 first:border-t-0 first:pt-0">
      <div>
        <h3 className="text-sm font-semibold text-slate-800">{titulo}</h3>
        {ayuda ? <p className="text-xs text-slate-500">{ayuda}</p> : null}
      </div>
      {children}
    </div>
  );
}

/** Consultas rápidas como etiquetas: se agregan con Enter y se quitan con ✕. */
function ConsultasRapidas({
  consultas,
  onCambiar,
}: {
  consultas: string[];
  onCambiar: (consultas: string[]) => void;
}) {
  const [nueva, setNueva] = useEnPantalla("chat-config.consulta", "");
  const llenas = consultas.length >= MAX_CONSULTAS;
  const agregar = () => {
    const texto = nueva.trim().replace(/\s+/g, " ");
    if (!texto || llenas) return;
    if (!consultas.includes(texto)) onCambiar([...consultas, texto]);
    setNueva("");
  };
  return (
    <div className="text-sm font-medium text-slate-700">
      Consultas rápidas
      <span className="block text-xs font-normal text-slate-500">
        Botones para escribirte sin tipear, en una conversación nueva. Hasta{" "}
        {MAX_CONSULTAS}.
      </span>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {consultas.map((consulta, indice) => (
          <span
            key={consulta}
            className="inline-flex max-w-full items-center gap-1 rounded-full border border-teal-600 bg-white py-1 pl-3 pr-1 text-sm font-medium text-teal-700"
          >
            <span className="truncate">{consulta}</span>
            <button
              type="button"
              aria-label={`Quitar la consulta rápida ${indice + 1}`}
              onClick={() =>
                onCambiar(consultas.filter((_, i) => i !== indice))
              }
              className="grid size-6 shrink-0 place-items-center rounded-full text-teal-600 hover:bg-teal-50"
            >
              <X size={14} aria-hidden />
            </button>
          </span>
        ))}
        {!llenas ? (
          <span className="inline-flex min-w-[16rem] flex-1 items-center gap-1 rounded-full border border-dashed border-slate-300 bg-white py-1 pl-3 pr-1 focus-within:border-teal-500">
            <input
              value={nueva}
              maxLength={LARGO_CONSULTA}
              aria-label="Nueva consulta rápida"
              placeholder="Por ejemplo: ¿Cómo va mi pedido?"
              onChange={(event) => setNueva(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  agregar();
                }
              }}
              className="min-w-0 flex-1 bg-transparent text-sm font-normal outline-none"
            />
            <button
              type="button"
              onClick={agregar}
              disabled={!nueva.trim()}
              className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-teal-700 hover:bg-teal-50 disabled:text-slate-400 disabled:hover:bg-transparent"
            >
              <Plus size={13} aria-hidden />
              <span className="text-xs font-semibold">Agregar</span>
            </button>
          </span>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Horario de atención, compacto: arriba los días que se atienden (se prenden
 * y apagan con un clic) y abajo sólo esos días, con una o dos franjas.
 */
function Horario({
  horario,
  onCambiar,
}: {
  horario: FranjaHorario[];
  onCambiar: (horario: FranjaHorario[]) => void;
}) {
  const delDia = (day: number) => horario.filter((f) => f.day === day);
  const reemplazarDia = (day: number, franjas: Omit<FranjaHorario, "day">[]) =>
    onCambiar([
      ...horario.filter((f) => f.day !== day),
      ...franjas.map((f) => ({ ...f, day })),
    ]);
  const activos = DIAS_SEMANA.filter(({ day }) => delDia(day).length > 0);
  const primero = activos[0];
  const distintos =
    primero &&
    activos.some(
      ({ day }) =>
        JSON.stringify(delDia(day).map(({ from, to }) => [from, to])) !==
        JSON.stringify(delDia(primero.day).map(({ from, to }) => [from, to])),
    );
  return (
    <div className="flex flex-col gap-3">
      <div
        role="group"
        aria-label="Días que atendés"
        className="flex flex-wrap gap-1.5"
      >
        {DIAS_SEMANA.map(({ day, nombre }) => {
          const atiende = delDia(day).length > 0;
          return (
            <button
              key={day}
              type="button"
              aria-pressed={atiende}
              aria-label={`Atiende el ${nombre.toLowerCase()}`}
              onClick={() =>
                reemplazarDia(
                  day,
                  atiende
                    ? []
                    : primero
                      ? delDia(primero.day)
                      : [FRANJA_INICIAL],
                )
              }
              className={`h-9 w-12 rounded-lg border transition-colors ${atiende ? "border-teal-600 bg-teal-600 text-white hover:bg-teal-700" : "border-slate-200 bg-white text-slate-500 hover:border-teal-300 hover:bg-teal-50/40"}`}
            >
              <span className="text-xs font-semibold">
                {nombre.slice(0, 3)}
              </span>
            </button>
          );
        })}
      </div>
      {activos.length ? (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {activos.map(({ day, nombre }) => (
            <li
              key={day}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2"
            >
              <span className="w-24 shrink-0 text-sm font-medium text-slate-800">
                {nombre}
              </span>
              <FranjasDelDia
                nombre={nombre}
                franjas={delDia(day)}
                onCambiar={(franjas) => reemplazarDia(day, franjas)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-slate-500">Elegí los días que atendés.</p>
      )}
      {primero && distintos ? (
        <button
          type="button"
          onClick={() =>
            onCambiar(
              activos.flatMap(({ day }) =>
                delDia(primero.day).map(({ from, to }) => ({ day, from, to })),
              ),
            )
          }
          className="inline-flex items-center gap-1.5 self-start rounded-lg px-2 py-1.5 text-teal-700 hover:bg-teal-50"
        >
          <CopyCheck size={14} aria-hidden />
          <span className="text-xs font-semibold">
            Usar el horario del {primero.nombre.toLowerCase()} en todos los días
          </span>
        </button>
      ) : null}
    </div>
  );
}

/** Cómo lo ve el cliente, con el color principal de la farmacia. */
function VistaPrevia({ datos }: { datos: CamposChat }) {
  const consultas = datos.chatQuickReplies.filter((c) => c.trim());
  return (
    <div aria-hidden className="text-sm font-medium text-slate-700">
      <div className="flex flex-col gap-2 lg:sticky lg:top-4">
        Así lo ve el cliente
        <div className="flex flex-col items-end gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3">
          <div className="w-full overflow-hidden rounded-xl border border-slate-200 bg-white text-xs font-normal shadow-sm">
            <p className="bg-teal-700 px-3 py-2 font-semibold text-white">
              Te respondemos por acá
            </p>
            <div className="flex flex-col gap-2 p-3">
              <p className="max-w-[90%] self-start rounded-xl rounded-tl-sm border border-slate-200 px-2.5 py-1.5 text-slate-700">
                {datos.chatGreeting.trim() || "…"}
              </p>
              {consultas.map((consulta) => (
                <p
                  key={consulta}
                  className="max-w-[90%] self-end rounded-xl border border-teal-600 px-2.5 py-1 font-medium text-teal-700"
                >
                  {consulta}
                </p>
              ))}
            </div>
            <p className="border-t border-slate-100 px-3 py-2 text-slate-400">
              Escribí tu mensaje…
            </p>
          </div>
          <div className="flex items-center gap-2">
            {datos.chatBubble.trim() ? (
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-normal text-slate-700 shadow-sm">
                {datos.chatBubble}
              </span>
            ) : null}
            <span className="flex size-11 items-center justify-center rounded-full bg-teal-700 text-white shadow">
              <MessageCircle size={22} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
