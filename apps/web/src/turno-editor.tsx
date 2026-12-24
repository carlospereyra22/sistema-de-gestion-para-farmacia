import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarPlus,
  Plus,
  Save,
  Search,
  X,
} from "lucide-react";
import {
  TIPOS_DE_ATENCION,
  type Mascota,
  type TipoDeAtencion,
  type TurnoDeMascota,
} from "@gestion/contracts";

import { Boton } from "./boton";
import { PAUSA_ENTRE_LETRAS_MS } from "./lib/buscar-al-escribir";
import {
  cambiarTurno,
  darTurno,
  getMascota,
  getMascotas,
  TurnoSuperpuesto,
} from "./lib/mascotas-api";
import {
  descripcion,
  hoyEnArgentina,
  mensajeDe,
  sugerencias,
} from "./lib/mascotas";
import {
  desdeQueHora,
  duracion,
  DURACIONES,
  horasDeTurno,
  primeraHoraLibre,
} from "./lib/turnos";
import { useUnaVez } from "./lib/una-vez";
import {
  Campo,
  EditorDeMascota,
  Pie,
  type AlGuardar,
} from "./mascota-dialogos";
import { ProductFilterSelect } from "./product-filter-select";
import { SelectorFecha } from "./selector-fecha";
import { PayableDialog, field } from "./supplier-payables/dialog";

export type MascotaDelTurno = Pick<Mascota, "id" | "name" | "especie"> & {
  dueno: { name: string };
};

/** Dar un turno o cambiarlo (SISTEMA-202). */
export function EditorDeTurno({
  token,
  organizationId,
  branchId,
  turno,
  mascota: inicial,
  fecha: diaInicial,
  tipo: tipoInicial,
  motivo: motivoInicial,
  delDia = [],
  profesionales = [],
  onCerrar,
  onGuardado,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  turno?: TurnoDeMascota;
  mascota?: MascotaDelTurno;
  fecha?: string;
  tipo?: TipoDeAtencion;
  motivo?: string;
  /** Los que ya hay, para proponer el primer lugar libre. */
  delDia?: TurnoDeMascota[];
  profesionales?: string[];
  onCerrar: () => void;
  onGuardado: AlGuardar;
}) {
  const hoy = hoyEnArgentina();
  const [mascota, setMascota] = useState<MascotaDelTurno | undefined>(
    turno?.mascota ?? inicial,
  );
  const [fecha, setFecha] = useState(
    turno?.fecha ?? (diaInicial && diaInicial >= hoy ? diaInicial : hoy),
  );
  const [profesional, setProfesional] = useState(
    // Con uno solo ya se sabe quién es.
    turno
      ? (turno.profesional ?? "")
      : profesionales.length === 1
        ? profesionales[0]!
        : "",
  );
  // Mientras no la elijan, la hora es el primer lugar libre de ese día.
  const [horaElegida, setHora] = useState(turno?.hora);
  const hora =
    horaElegida ??
    primeraHoraLibre(
      delDia.filter((t) => t.fecha === fecha),
      profesional.trim(),
      desdeQueHora(fecha),
    );
  const [minutos, setMinutos] = useState(turno?.minutos ?? 30);
  const [tipo, setTipo] = useState<TipoDeAtencion>(
    turno?.tipo ?? tipoInicial ?? "CONSULTA",
  );
  const [motivo, setMotivo] = useState(turno?.motivo ?? motivoInicial ?? "");
  const [notas, setNotas] = useState(turno?.notas ?? "");
  const [error, setError] = useState("");
  // Lo que se pisa, y con qué día, hora y profesional se avisó.
  const [pisa, setPisa] = useState<{ mensaje: string; clave: string }>();
  const [nueva, setNueva] = useState(false);
  const { enviando, unaVez } = useUnaVez();
  const id = useRef(crypto.randomUUID());
  const clave = [fecha, hora, minutos, profesional].join("|");
  const superpuesto = pisa?.clave === clave ? pisa.mensaje : "";

  const guardar = () =>
    unaVez(async () => {
      if (!mascota) return setError("Elegí para qué mascota es el turno.");
      if (!motivo.trim()) return setError("Escribí el motivo del turno.");
      setError("");
      const datos = {
        mascotaId: mascota.id,
        fecha,
        hora,
        minutos,
        tipo,
        motivo: motivo.trim(),
        profesional: profesional.trim() || null,
        notas: notas.trim() || null,
        ...(superpuesto ? { igual: true } : {}),
      };
      try {
        const { id: guardado } = turno
          ? await cambiarTurno(token, organizationId, turno.id, {
              ...datos,
              expectedUpdatedAt: turno.updatedAt,
            })
          : await darTurno(token, organizationId, {
              ...datos,
              id: id.current,
              branchId,
            });
        await onGuardado(turno ? "Turno cambiado." : "Turno dado.", guardado);
      } catch (causa) {
        if (causa instanceof TurnoSuperpuesto)
          setPisa({ mensaje: causa.message, clave });
        else setError(mensajeDe(causa));
      }
    });

  return (
    <>
      <PayableDialog
        title={turno ? `Turno de ${turno.mascota.name}` : "Nuevo turno"}
        icono={<CalendarPlus size={20} />}
        onClose={onCerrar}
      >
        <form
          onSubmit={(evento) => {
            evento.preventDefault();
            void guardar();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo titulo="Mascota" className="sm:col-span-2">
              {mascota ? (
                <div className="flex h-10 items-center gap-2 rounded-lg bg-slate-50 px-3">
                  <p className="min-w-0 flex-1 truncate text-slate-800">
                    <strong className="font-semibold">{mascota.name}</strong> ·{" "}
                    {mascota.dueno.name}
                  </p>
                  {inicial ? null : (
                    <button
                      type="button"
                      onClick={() => setMascota(undefined)}
                      className="font-medium text-teal-700 hover:underline"
                    >
                      <span className="text-sm">Cambiar</span>
                    </button>
                  )}
                </div>
              ) : (
                <BuscarMascota
                  token={token}
                  organizationId={organizationId}
                  onElegir={setMascota}
                  onNueva={() => setNueva(true)}
                />
              )}
            </Campo>
            <Campo titulo="Día">
              <SelectorFecha
                compact
                label="Día del turno"
                value={fecha}
                min={turno && turno.fecha < hoy ? turno.fecha : hoy}
                permitirVacio={false}
                onChange={setFecha}
              />
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo titulo="Hora">
                <ProductFilterSelect
                  compact
                  label="Hora"
                  icon={null}
                  value={hora}
                  options={horasDeTurno(hora).map((h) => ({
                    value: h,
                    label: h,
                  }))}
                  onChange={setHora}
                />
              </Campo>
              <Campo titulo="Dura">
                <ProductFilterSelect
                  compact
                  label="Duración"
                  icon={null}
                  value={String(minutos)}
                  options={[...new Set([...DURACIONES, minutos])]
                    .sort((a, b) => a - b)
                    .map((m) => ({ value: String(m), label: duracion(m) }))}
                  onChange={(valor) => setMinutos(Number(valor))}
                />
              </Campo>
            </div>
            <Campo titulo="Para qué">
              <ProductFilterSelect
                compact
                label="Para qué"
                icon={null}
                value={tipo}
                options={TIPOS_DE_ATENCION.map(({ codigo, nombre }) => ({
                  value: codigo,
                  label: nombre,
                }))}
                onChange={(valor) => {
                  if (
                    sugerencias(tipo, mascota?.especie ?? "PERRO").includes(
                      motivo,
                    )
                  )
                    setMotivo("");
                  setTipo(valor as TipoDeAtencion);
                }}
              />
            </Campo>
            <Campo titulo="Con quién (opcional)">
              <input
                aria-label="Profesional"
                maxLength={120}
                value={profesional}
                onChange={(e) => setProfesional(e.target.value)}
                className={field}
              />
              <Toques
                opciones={profesionales.filter((p) => p !== profesional)}
                onElegir={setProfesional}
              />
            </Campo>
            <Campo titulo="Motivo" className="sm:col-span-2">
              <input
                aria-label="Motivo"
                maxLength={120}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                className={field}
              />
              <Toques
                opciones={sugerencias(tipo, mascota?.especie ?? "PERRO")}
                onElegir={setMotivo}
              />
            </Campo>
            <Campo titulo="Notas (opcional)" className="sm:col-span-2">
              <input
                aria-label="Notas del turno"
                maxLength={500}
                placeholder="Ej.: viene en ayunas, hay que ir a buscarla…"
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                className={field}
              />
            </Campo>
          </div>
          {superpuesto ? (
            <p
              role="alert"
              className="mt-4 flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800"
            >
              <AlertTriangle
                size={16}
                aria-hidden
                className="mt-0.5 shrink-0"
              />
              <span>{superpuesto} Cambiá la hora o dalo igual.</span>
            </p>
          ) : null}
          <Pie error={error}>
            <Boton icono={<X size={15} />} tecla="Esc" onClick={onCerrar}>
              Cancelar
            </Boton>
            <Boton
              type="submit"
              variante="primario"
              icono={<Save size={15} />}
              disabled={enviando}
            >
              {superpuesto
                ? "Dar igual"
                : turno
                  ? "Guardar turno"
                  : "Dar turno"}
            </Boton>
          </Pie>
        </form>
      </PayableDialog>
      {nueva ? (
        <EditorDeMascota
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          onCerrar={() => setNueva(false)}
          onGuardada={async (_, guardada) => {
            const { mascota: leida } = await getMascota(
              token,
              organizationId,
              guardada,
            );
            setMascota(leida);
            setNueva(false);
          }}
        />
      ) : null}
    </>
  );
}

function Toques({
  opciones,
  onElegir,
}: {
  opciones: string[];
  onElegir: (texto: string) => void;
}) {
  return opciones.length ? (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {opciones.map((texto) => (
        <button
          key={texto}
          type="button"
          onClick={() => onElegir(texto)}
          className="rounded-md bg-teal-50 px-2 py-1 text-teal-700 hover:bg-teal-100"
        >
          <span className="text-xs font-medium">{texto}</span>
        </button>
      ))}
    </div>
  ) : null;
}

/** Busca en todas las mascotas, también por dueño o teléfono. */
function BuscarMascota({
  token,
  organizationId,
  onElegir,
  onNueva,
}: {
  token: string;
  organizationId: string;
  onElegir: (mascota: MascotaDelTurno) => void;
  onNueva: () => void;
}) {
  const [texto, setTexto] = useState("");
  const [leidas, setLeidas] = useState<{ de: string; items: Mascota[] }>();
  const [fallo, setFallo] = useState(false);
  const buscado = texto.trim();
  const hoy = hoyEnArgentina();
  useEffect(() => {
    if (!buscado) return;
    let vigente = true;
    const espera = window.setTimeout(() => {
      void getMascotas(token, organizationId, { buscar: buscado })
        .then(({ items }) => {
          if (!vigente) return;
          setFallo(false);
          setLeidas({
            de: buscado,
            items: items.filter((m) => !m.fallecidaOn),
          });
        })
        .catch(() => vigente && setFallo(true));
    }, PAUSA_ENTRE_LETRAS_MS);
    return () => {
      vigente = false;
      window.clearTimeout(espera);
    };
  }, [buscado, token, organizationId]);
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-0 flex-1 basis-60">
          <Search
            size={16}
            aria-hidden
            className="absolute top-3 left-3 text-slate-400"
          />
          <input
            autoFocus
            aria-label="Buscar la mascota"
            placeholder="Nombre de la mascota, dueño o teléfono…"
            maxLength={100}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            // Enter elige la primera, no guarda un turno a medias.
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              const primera = leidas?.de === buscado && leidas.items[0];
              if (primera) onElegir(primera);
            }}
            className={`${field} pl-9`}
          />
        </label>
        <Boton variante="suave" icono={<Plus size={15} />} onClick={onNueva}>
          Mascota nueva
        </Boton>
      </div>
      {buscado && leidas?.items.length ? (
        <ul className="mt-2 max-h-52 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
          {leidas.items.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => onElegir(m)}
                className="block w-full px-3 py-2 text-left hover:bg-marca-970"
              >
                <span className="block truncate text-sm text-slate-900">
                  <strong className="font-semibold">{m.name}</strong> ·{" "}
                  {m.dueno.name}
                </span>
                <span className="block truncate text-xs text-slate-500">
                  {descripcion(m, hoy)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : buscado && (fallo || leidas?.de === buscado) ? (
        <p className="mt-2 text-sm text-slate-500">
          {fallo
            ? "No se pudo buscar. Revisá la conexión."
            : "No hay ninguna con ese nombre. Cargala con «Mascota nueva»."}
        </p>
      ) : null}
    </div>
  );
}
