import { useEffect, useState } from "react";
import {
  GraduationCap,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";

import { Boton } from "./boton";
import { mensajesApi } from "./lib/mensajes-api";
import { useRecordado } from "./lib/recordado";
import { SinRespuesta } from "./sin-respuesta";

/** Topes de la API (catalogo-chat-asistente.ts). */
const LARGO_PREGUNTA = 300;
const LARGO_RESPUESTA = 1000;

const textoDeError = (cause: unknown, fallback: string) =>
  cause instanceof Error ? cause.message : fallback;

const campo =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal shadow-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/10";

/** Una respuesta enseñada, del asistente que sea. */
export type RespuestaEnsenada = {
  id: string;
  question: string;
  answer: string;
  active: boolean;
  uses: number;
};

/** Una pregunta que no supo contestar. */
export type PreguntaPendiente = {
  id: string;
  texto: string;
  /** Quién la hizo, si se sabe (la farmacia en el chat del catálogo). */
  quien?: string;
};

type Aprendizaje = {
  respuestas: RespuestaEnsenada[];
  sinResponder: PreguntaPendiente[];
};

/**
 * De dónde lee y dónde guarda: el asistente del chat del catálogo (lo de
 * siempre) o el de la gestión (DRO-46).
 */
export type FuenteDeAprendizaje = {
  /** De cuál de los dos es, para recordar lo leído al volver (SISTEMA-194). */
  de: "catalogo" | "gestion";
  leer: () => Promise<Aprendizaje>;
  ensenar: (nueva: {
    question: string;
    answer: string;
    desdePregunta?: string;
  }) => Promise<unknown>;
  cambiar: (
    id: string,
    cambio: { question?: string; answer?: string; active?: boolean },
  ) => Promise<unknown>;
  descartar: (id: string) => Promise<unknown>;
  /** Lo que dice cuando todavía no le enseñaron nada. */
  vacio: string;
  /** La explicación debajo del título. */
  ayuda: string;
};

const fuenteDelCatalogo = (
  token: string,
  organizationId: string,
): FuenteDeAprendizaje => ({
  de: "catalogo",
  leer: async () => {
    const leido = await mensajesApi.asistente(token, organizationId);
    return {
      respuestas: leido.respuestas,
      sinResponder: leido.sinResponder.map((p) => ({
        id: p.id,
        texto: p.body,
        quien: p.customerName,
      })),
    };
  },
  ensenar: ({ desdePregunta, ...nueva }) =>
    mensajesApi.ensenar(token, organizationId, {
      ...nueva,
      ...(desdePregunta ? { fromMessageId: desdePregunta } : {}),
    }),
  cambiar: (id, cambio) =>
    mensajesApi.cambiarRespuesta(token, organizationId, id, cambio),
  descartar: (id) => mensajesApi.descartarPregunta(token, organizationId, id),
  vacio:
    "Todavía no le enseñaste nada. Igual contesta pedidos, stock, precios y horario.",
  ayuda:
    "Una pregunta de ejemplo y la respuesta. Entiende también la pregunta dicha de otra forma. Desde Mensajes también se le enseña lo que contestó alguien de tu equipo.",
});

type Borrador = {
  /** La respuesta que se cambia, o null si es nueva. */
  id: string | null;
  question: string;
  answer: string;
  /** La pregunta sin respuesta de la que sale. */
  desdePregunta?: string;
};

/**
 * Lo que aprendió el asistente del chat (DRO-39): las respuestas que le
 * enseñó el equipo y las preguntas que no supo contestar, para enseñárselas.
 * Se guarda al momento, sin el botón Guardar de la configuración.
 */
export function AprendizajeDelAsistente({
  token,
  organizationId,
  fuente: fuenteDada,
}: {
  token: string;
  organizationId: string;
  /** Sin fuente, el asistente del chat del catálogo. */
  fuente?: FuenteDeAprendizaje;
}) {
  const [fuente] = useState(
    () => fuenteDada ?? fuenteDelCatalogo(token, organizationId),
  );
  const [datos, setDatos] = useRecordado<Aprendizaje>("aprendizaje", fuente.de);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [falla, setFalla] = useState("");
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;
    fuente
      .leer()
      .then((leido) => {
        if (!vivo) return;
        setDatos(leido);
        setFalla("");
      })
      .catch((cause: unknown) => {
        if (vivo)
          setFalla(
            textoDeError(cause, "No se pudo ver lo que aprendió el asistente."),
          );
      });
    return () => {
      vivo = false;
    };
  }, [fuente, intento, setDatos]);

  const hacer = async (accion: () => Promise<unknown>, fallback: string) => {
    setOcupado(true);
    setFalla("");
    try {
      await accion();
      setDatos(await fuente.leer());
      return true;
    } catch (cause) {
      setFalla(textoDeError(cause, fallback));
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const guardar = async (b: Borrador) => {
    const question = b.question.trim();
    const answer = b.answer.trim();
    if (!question || !answer) return;
    const bien = await hacer(
      () =>
        b.id
          ? fuente.cambiar(b.id, { question, answer })
          : fuente.ensenar({
              question,
              answer,
              ...(b.desdePregunta ? { desdePregunta: b.desdePregunta } : {}),
            }),
      "No se pudo guardar la respuesta.",
    );
    if (bien) setBorrador(null);
  };

  const cambiarActiva = (respuesta: RespuestaEnsenada, active: boolean) =>
    void hacer(
      () => fuente.cambiar(respuesta.id, { active }),
      "No se pudo cambiar la respuesta.",
    );

  const descartar = (pregunta: PreguntaPendiente) =>
    void hacer(
      () => fuente.descartar(pregunta.id),
      "No se pudo sacar la pregunta.",
    );

  if (!datos)
    return falla ? (
      <SinRespuesta
        motivo={falla}
        onReintentar={() => {
          setFalla("");
          setIntento((n) => n + 1);
        }}
      />
    ) : (
      <p className="aparece-si-tarda text-sm text-slate-500">
        Cargando lo que aprendió el asistente…
      </p>
    );

  return (
    <div className="flex flex-col gap-4">
      {datos.sinResponder.length ? (
        <div>
          <p className="text-xs font-medium text-slate-600">
            No supo contestar ({datos.sinResponder.length})
          </p>
          <ul className="mt-2 flex flex-col gap-2">
            {datos.sinResponder.map((pregunta) => (
              <li
                key={pregunta.id}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2"
              >
                <span className="min-w-0 flex-1 basis-40">
                  <span className="block text-sm text-slate-800">
                    “{pregunta.texto}”
                  </span>
                  {pregunta.quien ? (
                    <span className="block text-xs text-slate-500">
                      {pregunta.quien}
                    </span>
                  ) : null}
                </span>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() =>
                    setBorrador({
                      id: null,
                      question: pregunta.texto.slice(0, LARGO_PREGUNTA),
                      answer: "",
                      desdePregunta: pregunta.id,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-teal-700 hover:bg-teal-50 disabled:opacity-50"
                >
                  <GraduationCap size={14} aria-hidden />
                  <span className="text-xs font-semibold">Enseñar</span>
                </button>
                <button
                  type="button"
                  aria-label={`Sacar la pregunta “${pregunta.texto}”`}
                  title="Sacar de la lista"
                  disabled={ocupado}
                  onClick={() => descartar(pregunta)}
                  className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
                >
                  <X size={15} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-slate-600">
            Lo que sabe contestar (
            {datos.respuestas.filter((r) => r.active).length})
          </p>
          <Boton
            variante="suave"
            icono={<Plus size={15} />}
            disabled={ocupado || borrador !== null}
            onClick={() => setBorrador({ id: null, question: "", answer: "" })}
          >
            Enseñar una respuesta
          </Boton>
        </div>
        <p className="mt-1 text-xs text-slate-500">{fuente.ayuda}</p>

        {borrador ? (
          <EditorDeRespuesta
            borrador={borrador}
            ocupado={ocupado}
            onCambiar={setBorrador}
            onGuardar={() => void guardar(borrador)}
            onCancelar={() => setBorrador(null)}
          />
        ) : null}

        {datos.respuestas.length === 0 && !borrador ? (
          <p className="mt-3 rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-sm text-slate-500">
            {fuente.vacio}
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {datos.respuestas.map((respuesta) => (
              <li
                key={respuesta.id}
                className={`flex items-start gap-2 rounded-xl border border-slate-200 px-3 py-2 ${respuesta.active ? "bg-white" : "bg-slate-50"}`}
              >
                <span
                  className={`min-w-0 flex-1 ${respuesta.active ? "" : "opacity-60"}`}
                >
                  <span className="block text-sm font-medium text-slate-800">
                    {respuesta.question}
                  </span>
                  <span className="block whitespace-pre-line text-sm text-slate-600">
                    {respuesta.answer}
                  </span>
                  <span className="block text-xs text-slate-400">
                    {respuesta.active
                      ? respuesta.uses === 1
                        ? "La usó 1 vez"
                        : `La usó ${respuesta.uses} veces`
                      : "Quitada"}
                  </span>
                </span>
                {respuesta.active ? (
                  <>
                    <button
                      type="button"
                      aria-label={`Cambiar la respuesta a “${respuesta.question}”`}
                      title="Cambiar"
                      disabled={ocupado}
                      onClick={() =>
                        setBorrador({
                          id: respuesta.id,
                          question: respuesta.question,
                          answer: respuesta.answer,
                        })
                      }
                      className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-teal-50 hover:text-teal-700 disabled:opacity-50"
                    >
                      <Pencil size={15} aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={`Quitar la respuesta a “${respuesta.question}”`}
                      title="Quitar"
                      disabled={ocupado}
                      onClick={() => cambiarActiva(respuesta, false)}
                      className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 size={15} aria-hidden />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    aria-label={`Volver a poner la respuesta a “${respuesta.question}”`}
                    title="Volver a poner"
                    disabled={ocupado}
                    onClick={() => cambiarActiva(respuesta, true)}
                    className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-teal-50 hover:text-teal-700 disabled:opacity-50"
                  >
                    <RotateCcw size={15} aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {falla ? (
        <p role="alert" className="text-sm text-rose-600">
          {falla}
        </p>
      ) : null}
    </div>
  );
}

function EditorDeRespuesta({
  borrador,
  ocupado,
  onCambiar,
  onGuardar,
  onCancelar,
}: {
  borrador: Borrador;
  ocupado: boolean;
  onCambiar: (borrador: Borrador) => void;
  onGuardar: () => void;
  onCancelar: () => void;
}) {
  const completo = borrador.question.trim() && borrador.answer.trim();
  return (
    <div className="mt-3 flex flex-col gap-3 rounded-xl border border-teal-200 bg-teal-50/40 p-3">
      <label className="text-sm font-medium text-slate-700">
        Cuando pregunten
        <input
          className={`mt-1 ${campo}`}
          value={borrador.question}
          maxLength={LARGO_PREGUNTA}
          placeholder="Por ejemplo: ¿Aceptan cheques?"
          onChange={(event) =>
            onCambiar({ ...borrador, question: event.target.value })
          }
        />
      </label>
      <label className="text-sm font-medium text-slate-700">
        Contestar
        <textarea
          className={`mt-1 min-h-20 ${campo}`}
          value={borrador.answer}
          maxLength={LARGO_RESPUESTA}
          placeholder="Por ejemplo: Sí, cheques a 30 días."
          onChange={(event) =>
            onCambiar({ ...borrador, answer: event.target.value })
          }
        />
      </label>
      <div className="flex justify-end gap-2">
        <Boton
          variante="suave"
          icono={<X size={15} />}
          onClick={onCancelar}
          disabled={ocupado}
        >
          Cancelar
        </Boton>
        <Boton
          variante="primario"
          icono={<GraduationCap size={15} />}
          onClick={onGuardar}
          disabled={ocupado || !completo}
        >
          {borrador.id ? "Guardar cambios" : "Enseñar"}
        </Boton>
      </div>
    </div>
  );
}
