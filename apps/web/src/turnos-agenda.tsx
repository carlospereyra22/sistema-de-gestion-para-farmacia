import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Pencil,
  Plus,
  Stethoscope,
  TriangleAlert,
} from "lucide-react";
import {
  ESTADOS_DE_TURNO,
  type AgendaDeTurnos,
  type EstadoDeTurno,
  type TurnoDeMascota,
} from "@gestion/contracts";

import { Boton } from "./boton";
import { useEnPantalla } from "./lib/en-pantalla";
import {
  cambiarEstadoDeTurno,
  getAgenda,
  turnoAvisado,
} from "./lib/mascotas-api";
import { hoyEnArgentina, nombreDeTipo } from "./lib/mascotas";
import { useRecordado } from "./lib/recordado";
import {
  diaCorto,
  diaLargo,
  duracion,
  masMinutos,
  nombreDeEstado,
  ocupa,
  semanaDe,
  sumarDias,
} from "./lib/turnos";
import { useUnaVez } from "./lib/una-vez";
import { useReintento } from "./lib/use-reintento";
import { AvisarDueno, EditorDeAtencion } from "./mascota-dialogos";
import { ProductFilterSelect } from "./product-filter-select";
import { SelectorFecha } from "./selector-fecha";
import { SinRespuesta } from "./sin-respuesta";
import { EditorDeTurno } from "./turno-editor";

const TONO: Record<EstadoDeTurno, string> = {
  PENDIENTE: "bg-amber-50 text-amber-700",
  CONFIRMADO: "bg-emerald-50 text-emerald-700",
  ESPERA: "bg-teal-100 text-teal-800",
  ATENDIDO: "bg-slate-100 text-slate-600",
  AUSENTE: "bg-rose-50 text-rose-700",
  CANCELADO: "bg-slate-100 text-slate-500",
};

type Abierto =
  | { que: "nuevo" }
  | { que: "cambiar" | "atender" | "avisar"; turno: TurnoDeMascota };

/**
 * La agenda de una sucursal (SISTEMA-202): la semana arriba, con cuántos hay
 * cada día, y abajo los del día. Se lee la semana entera: pasar de un día a otro
 * no espera a nadie.
 */
export function AgendaDeTurnosVista({
  token,
  organizationId,
  branchId,
  onAbrir,
  onAviso,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  onAbrir: (mascota: string) => void;
  onAviso: (mensaje: string) => void;
}) {
  const hoy = hoyEnArgentina();
  const [elegido, setDia] = useEnPantalla<string | null>("turnos.dia", null);
  const dia = elegido ?? hoy;
  const semana = semanaDe(dia);
  const [quien, setQuien] = useEnPantalla("turnos.profesional", "");
  const [leida, setLeida] = useRecordado<
    AgendaDeTurnos & { desde: string; branchId: string }
  >("turnos");
  const { fallo, setFallo, intento, reintentar } = useReintento();
  const [abierto, setAbierto] = useState<Abierto>();
  const { enviando, unaVez } = useUnaVez();
  const desde = semana[0]!;
  const hasta = semana[6]!;
  // Nunca los turnos de otra semana ni de otra sucursal bajo este día.
  const agenda =
    leida?.desde === desde && leida.branchId === branchId ? leida : undefined;
  const pedido = useRef(0);

  const leer = useCallback(async () => {
    const turno = ++pedido.current;
    const nueva = await getAgenda(
      token,
      organizationId,
      branchId,
      desde,
      hasta,
    );
    if (pedido.current !== turno) return;
    setFallo(false);
    setLeida({ ...nueva, desde, branchId });
  }, [token, organizationId, branchId, desde, hasta, setLeida, setFallo]);
  useEffect(() => {
    const turno = pedido;
    let vigente = true;
    const actualizar = () => void leer().catch(() => vigente && setFallo(true));
    actualizar();
    // La recepción y el consultorio miran la misma agenda.
    const reloj = window.setInterval(() => {
      if (document.visibilityState === "visible") actualizar();
    }, 60_000);
    return () => {
      vigente = false;
      window.clearInterval(reloj);
      turno.current++;
    };
  }, [leer, intento, setFallo]);

  const listo = async (mensaje: string) => {
    await leer().catch(() => undefined);
    setAbierto(undefined);
    onAviso(mensaje);
  };
  const cambiarEstado = (turno: TurnoDeMascota, estado: EstadoDeTurno) =>
    void unaVez(async () => {
      try {
        await cambiarEstadoDeTurno(token, organizationId, turno.id, estado);
        await listo(`${turno.mascota.name}: ${nombreDeEstado(estado)}.`);
      } catch (causa) {
        onAviso(causa instanceof Error ? causa.message : "No se pudo guardar.");
      }
    });

  const suyos = (agenda?.items ?? []).filter(
    (t) => !quien || t.profesional === quien,
  );
  const delDia = suyos.filter((t) => t.fecha === dia);
  const profesionales = agenda?.profesionales ?? leida?.profesionales ?? [];
  const puedeCambiar = agenda?.puedeCambiar ?? leida?.puedeCambiar ?? false;

  return (
    <section className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        <BotonDeIcono
          texto="Semana anterior"
          icono={<ChevronLeft size={16} />}
          onClick={() => setDia(sumarDias(dia, -7))}
        />
        <Boton
          icono={<CalendarDays size={15} />}
          disabled={dia === hoy}
          onClick={() => setDia(null)}
        >
          Hoy
        </Boton>
        <BotonDeIcono
          texto="Semana siguiente"
          icono={<ChevronRight size={16} />}
          onClick={() => setDia(sumarDias(dia, 7))}
        />
        <div className="w-44">
          <SelectorFecha
            compact
            label="Ir a un día"
            value={dia}
            permitirVacio={false}
            onChange={setDia}
          />
        </div>
        {profesionales.length > 1 || quien ? (
          <div className="w-48 max-sm:w-full">
            <ProductFilterSelect
              compact
              label="Profesional"
              icon={null}
              value={quien}
              options={[
                { value: "", label: "Todos" },
                ...[
                  ...new Set([...profesionales, ...(quien ? [quien] : [])]),
                ].map((p) => ({ value: p, label: p })),
              ]}
              onChange={setQuien}
            />
          </div>
        ) : null}
        {puedeCambiar ? (
          <Boton
            className="ml-auto max-sm:ml-0"
            variante="primario"
            icono={<Plus size={15} />}
            onClick={() => setAbierto({ que: "nuevo" })}
          >
            Nuevo turno
          </Boton>
        ) : null}
      </div>
      <div
        role="tablist"
        aria-label="Días de la semana"
        className="grid grid-cols-7 border-b border-slate-100"
      >
        {semana.map((d) => {
          const cuantos = suyos.filter(
            (t) => t.fecha === d && t.estado !== "CANCELADO",
          ).length;
          return (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={d === dia}
              aria-label={`${diaLargo(d)}${agenda ? `, ${cuantos} ${cuantos === 1 ? "turno" : "turnos"}` : ""}`}
              onClick={() => setDia(d === hoy ? null : d)}
              className={`flex min-w-0 flex-col items-center gap-0.5 border-b-2 py-2 ${d === dia ? "border-teal-600 bg-marca-970" : "border-transparent hover:bg-slate-50"}`}
            >
              <span className="text-xs text-slate-500">{diaCorto(d)}</span>
              <span
                className={`grid size-8 place-items-center rounded-full text-base font-semibold ${d === hoy ? "bg-teal-600 text-white" : "text-slate-800"}`}
              >
                {Number(d.slice(8))}
              </span>
              <span className="text-xs tabular-nums text-slate-500">
                {agenda ? cuantos || "–" : "\u00a0"}
              </span>
            </button>
          );
        })}
      </div>
      <h3 className="px-4 pt-4 pb-1 text-base font-semibold text-slate-800">
        {dia === hoy
          ? `Hoy, ${diaLargo(dia).toLocaleLowerCase("es")}`
          : diaLargo(dia)}
      </h3>
      {fallo && agenda ? (
        <p
          role="alert"
          className="mx-4 my-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800"
        >
          No se pudo actualizar: esto es lo último que se leyó.{" "}
          <button
            type="button"
            onClick={reintentar}
            className="font-semibold underline"
          >
            Reintentar
          </button>
        </p>
      ) : null}
      {delDia.length ? (
        <ol className="divide-y divide-slate-100">
          {delDia.map((t) => (
            <RenglonDeTurno
              key={t.id}
              turno={t}
              puedeCambiar={puedeCambiar}
              ocupado={enviando}
              onAbrir={() => onAbrir(t.mascota.id)}
              onEstado={(estado) => cambiarEstado(t, estado)}
              onHacer={(que) => setAbierto({ que, turno: t })}
            />
          ))}
        </ol>
      ) : (
        <div className="grid flex-1 place-items-center p-10 text-center text-sm text-slate-500">
          {agenda ? (
            quien ? (
              `${quien} no tiene turnos este día.`
            ) : (
              "No hay turnos este día."
            )
          ) : fallo ? (
            <SinRespuesta onReintentar={reintentar} />
          ) : (
            <span className="aparece-si-tarda">Cargando…</span>
          )}
        </div>
      )}
      {abierto?.que === "nuevo" || abierto?.que === "cambiar" ? (
        <EditorDeTurno
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          {...(abierto.que === "cambiar" ? { turno: abierto.turno } : {})}
          fecha={dia}
          delDia={agenda?.items ?? []}
          profesionales={
            quien
              ? [quien, ...profesionales.filter((p) => p !== quien)]
              : profesionales
          }
          onCerrar={() => setAbierto(undefined)}
          onGuardado={listo}
        />
      ) : abierto?.que === "atender" ? (
        <EditorDeAtencion
          token={token}
          organizationId={organizationId}
          mascota={abierto.turno.mascota}
          turnoId={abierto.turno.id}
          inicial={{
            tipo: abierto.turno.tipo,
            titulo: abierto.turno.motivo,
            ...(abierto.turno.profesional
              ? { profesional: abierto.turno.profesional }
              : {}),
          }}
          onCerrar={() => setAbierto(undefined)}
          onGuardada={async (mensaje) => {
            const { mascota } = abierto.turno;
            await listo(mensaje);
            // Lo que sigue (imprimir, cobrar) está en su ficha.
            onAbrir(mascota.id);
          }}
        />
      ) : abierto?.que === "avisar" ? (
        <AvisarDueno
          dueno={abierto.turno.mascota.dueno}
          mensaje={abierto.turno.mensaje}
          onCerrar={() => setAbierto(undefined)}
          onAbierto={async () => {
            await turnoAvisado(token, organizationId, abierto.turno.id);
            await listo("Aviso anotado.");
          }}
        />
      ) : null}
    </section>
  );
}

export function RenglonDeTurno({
  turno: t,
  puedeCambiar,
  ocupado,
  onAbrir,
  onEstado,
  onHacer,
}: {
  turno: TurnoDeMascota;
  puedeCambiar: boolean;
  ocupado: boolean;
  onAbrir: () => void;
  onEstado: (estado: EstadoDeTurno) => void;
  onHacer: (que: "cambiar" | "atender" | "avisar") => void;
}) {
  const vigente = ocupa(t.estado);
  return (
    <li
      className={`flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 ${t.estado === "CANCELADO" ? "opacity-60" : ""}`}
    >
      <div className="w-20 shrink-0">
        <p className="text-lg font-semibold tabular-nums text-slate-900">
          {t.hora}
        </p>
        <p className="text-xs tabular-nums text-slate-500">
          a {masMinutos(t.hora, t.minutos)}
          <span className="sr-only">, dura {duracion(t.minutos)}</span>
        </p>
      </div>
      <div className="min-w-0 flex-1 basis-56">
        <button
          type="button"
          onClick={onAbrir}
          className="flex max-w-full items-center gap-1.5 text-left hover:underline"
        >
          <span className="truncate text-sm font-semibold text-slate-900">
            {t.mascota.name} · {t.mascota.dueno.name}
          </span>
          {t.mascota.alergias ? (
            <TriangleAlert
              size={14}
              aria-label={`Cuidado: ${t.mascota.alergias}`}
              className="shrink-0 text-rose-600"
            />
          ) : null}
        </button>
        <p className="truncate text-sm text-slate-600">
          {nombreDeTipo(t.tipo)}: {t.motivo}
          {t.profesional ? ` · ${t.profesional}` : ""}
        </p>
        {t.notas ? (
          <p className="break-words text-xs text-slate-500">{t.notas}</p>
        ) : null}
        {t.avisadoEn && vigente ? (
          <p className="text-xs text-emerald-700">Se le recordó al dueño</p>
        ) : null}
      </div>
      {puedeCambiar && !t.atencionId ? (
        <div className="w-40">
          <ProductFilterSelect
            compact
            label={`Estado del turno de ${t.mascota.name}`}
            icon={null}
            value={t.estado}
            options={ESTADOS_DE_TURNO.map(({ codigo, nombre }) => ({
              value: codigo,
              label: nombre,
            }))}
            onChange={(valor) => onEstado(valor as EstadoDeTurno)}
          />
        </div>
      ) : (
        <span
          className={`rounded-md px-2 py-0.5 text-xs font-medium ${TONO[t.estado]}`}
        >
          {nombreDeEstado(t.estado)}
        </span>
      )}
      {puedeCambiar && vigente ? (
        <div className="flex gap-2">
          <BotonDeIcono
            texto={`Recordarle el turno a ${t.mascota.dueno.name}`}
            icono={<MessageCircle size={15} />}
            disabled={ocupado}
            onClick={() => onHacer("avisar")}
          />
          <BotonDeIcono
            texto={`Cambiar el turno de ${t.mascota.name}`}
            icono={<Pencil size={15} />}
            disabled={ocupado}
            onClick={() => onHacer("cambiar")}
          />
          <Boton
            variante="suave"
            icono={<Stethoscope size={15} />}
            disabled={ocupado}
            onClick={() => onHacer("atender")}
          >
            Atender
          </Boton>
        </div>
      ) : null}
    </li>
  );
}

/** Sólo el ícono; el texto se ve al pasar el mouse y lo lee el lector. */
function BotonDeIcono({
  texto,
  icono,
  ...props
}: {
  texto: string;
  icono: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={texto}
      title={texto}
      {...props}
      className="grid size-10 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-teal-600 hover:text-teal-700 disabled:opacity-50"
    >
      {icono}
    </button>
  );
}
