import { useEffect, useState } from "react";
import {
  Check,
  FolderOpen,
  Pencil,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  LIMITES_DISENO,
  type DisenoCatalogo,
  type DisenoGuardado,
} from "@gestion/contracts";

import { Boton } from "./boton";
import {
  borrarDisenoGuardado,
  cambiarDisenoGuardado,
  getDisenosGuardados,
  guardarDisenoComo,
  usarDisenoGuardado,
} from "./lib/catalogo-online-api";
import { VentanaPopup } from "./ventana-popup";
import { SinRespuesta } from "./sin-respuesta";

const campo =
  "h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100";

const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

type Confirmar = { id: string; accion: "usar" | "reemplazar" | "borrar" };

/**
 * "Mis diseños" (SISTEMA-139, pedido del usuario): la farmacia guarda hasta 5
 * diseños con nombre (Navidad, Día de la madre...) y vuelve a cualquiera.
 * Guardar copia lo que hay en el editor; usar uno lo pone en el borrador, sin
 * publicarlo. Usar, reemplazar y borrar se confirman en la misma fila.
 */
export function MisDisenos({
  token,
  organizationId,
  version,
  onAntesDeCopiar,
  onUsado,
  onCerrar,
}: {
  token: string;
  organizationId: string;
  /** La versión del borrador que tiene el editor. */
  version: () => string | null;
  /** Guarda lo último del editor antes de copiarlo. */
  onAntesDeCopiar: () => Promise<void>;
  onUsado: (borrador: DisenoCatalogo, version: string) => void;
  onCerrar: () => void;
}) {
  const [guardados, setGuardados] = useState<DisenoGuardado[]>();
  const [nombre, setNombre] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [falla, setFalla] = useState("");
  const [sinRespuesta, setSinRespuesta] = useState(false);
  const [intento, setIntento] = useState(0);
  const [listo, setListo] = useState("");
  const [confirmar, setConfirmar] = useState<Confirmar>();
  const [renombrando, setRenombrando] = useState<{
    id: string;
    nombre: string;
  }>();

  useEffect(() => {
    void getDisenosGuardados(token, organizationId)
      .then((leidos) => {
        setGuardados(leidos);
        setSinRespuesta(false);
      })
      .catch(() => setSinRespuesta(true));
  }, [token, organizationId, intento]);

  /** Corre una acción mostrando el error o el aviso de listo. */
  const hacer = async (accion: () => Promise<string>) => {
    setOcupado(true);
    setFalla("");
    setListo("");
    try {
      setListo(await accion());
      setConfirmar(undefined);
    } catch (cause) {
      setFalla(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setOcupado(false);
    }
  };

  const lista = guardados ?? [];
  const lleno = lista.length >= LIMITES_DISENO.guardados;

  const guardar = () =>
    hacer(async () => {
      await onAntesDeCopiar();
      const nuevo = await guardarDisenoComo(token, organizationId, nombre);
      // Sin haber leído los demás, no se arma una lista con uno solo.
      if (guardados) setGuardados([nuevo, ...lista]);
      else setIntento((n) => n + 1);
      setNombre("");
      return `Guardaste “${nuevo.nombre}”.`;
    });

  const reemplazar = (g: DisenoGuardado) =>
    hacer(async () => {
      await onAntesDeCopiar();
      const nuevo = await cambiarDisenoGuardado(token, organizationId, g.id, {
        reemplazar: true,
      });
      setGuardados(lista.map((x) => (x.id === g.id ? nuevo : x)));
      return `“${g.nombre}” ahora tiene lo que estás editando.`;
    });

  const renombrar = (id: string, nuevoNombre: string) =>
    hacer(async () => {
      const nuevo = await cambiarDisenoGuardado(token, organizationId, id, {
        nombre: nuevoNombre,
      });
      setGuardados(lista.map((x) => (x.id === id ? nuevo : x)));
      setRenombrando(undefined);
      return "Nombre cambiado.";
    });

  const usar = (g: DisenoGuardado) =>
    hacer(async () => {
      // Lo pendiente se guarda antes, así la versión es la última.
      await onAntesDeCopiar();
      const usado = await usarDisenoGuardado(
        token,
        organizationId,
        g.id,
        version(),
      );
      onUsado(usado.borrador, usado.version);
      return `Estás editando “${g.nombre}”. Tus clientes lo ven cuando publiques.`;
    });

  const borrar = (g: DisenoGuardado) =>
    hacer(async () => {
      await borrarDisenoGuardado(token, organizationId, g.id);
      setGuardados(lista.filter((x) => x.id !== g.id));
      return `Borraste “${g.nombre}”.`;
    });

  return (
    <VentanaPopup
      titulo="Mis diseños"
      subtitulo={`Guardá hasta ${LIMITES_DISENO.guardados} diseños con nombre (Navidad, Día de la madre…) y volvé a cualquiera cuando quieras.`}
      icono={<FolderOpen size={20} />}
      ancho="820px"
      ocupado={ocupado}
      onCerrar={onCerrar}
      pie={
        <Boton icono={<X size={15} />} tecla="Esc" onClick={onCerrar}>
          Cerrar
        </Boton>
      }
    >
      <div className="flex flex-col gap-4">
        <section className="rounded-xl p-3 ring-1 ring-slate-200">
          <p className="text-sm font-semibold text-slate-800">
            Guardar lo que estás editando
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Se guarda todo: el inicio, la página Catálogo, el estilo, el
            encabezado y la franja. Los textos de los avisos y los banners son
            los de la Vitrina y no se guardan acá.
          </p>
          <form
            className="mt-3 flex flex-wrap gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (nombre.trim() && !lleno) void guardar();
            }}
          >
            <input
              aria-label="Nombre del diseño"
              className={`${campo} flex-1 basis-60`}
              value={nombre}
              maxLength={LIMITES_DISENO.nombreGuardado}
              placeholder={
                lleno ? "Ya tenés 5: reemplazá o borrá uno" : "Navidad 2026"
              }
              disabled={lleno || ocupado}
              onChange={(event) => setNombre(event.target.value)}
            />
            <Boton
              type="submit"
              variante="primario"
              icono={<Save size={15} />}
              tecla="Enter"
              disabled={lleno || ocupado || !nombre.trim()}
            >
              Guardar diseño
            </Boton>
          </form>
        </section>

        {falla ? (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {falla}
          </p>
        ) : null}
        {listo ? (
          <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            <Check size={15} aria-hidden /> {listo}
          </p>
        ) : null}

        <section>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Guardados
            {guardados
              ? ` · ${lista.length} de ${LIMITES_DISENO.guardados}`
              : null}
          </p>
          {!guardados && sinRespuesta ? (
            <p className="py-4 text-center">
              <SinRespuesta
                onReintentar={() => {
                  setSinRespuesta(false);
                  setIntento((n) => n + 1);
                }}
              />
            </p>
          ) : !guardados ? (
            <p className="aparece-si-tarda text-sm text-slate-500">Cargando…</p>
          ) : !lista.length ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
              Todavía no guardaste ningún diseño.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {lista.map((g) => {
                const pregunta = confirmar?.id === g.id ? confirmar : null;
                const editando = renombrando?.id === g.id ? renombrando : null;
                return (
                  <li
                    key={g.id}
                    className="flex flex-wrap items-center gap-3 rounded-xl p-3 ring-1 ring-slate-200"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535">
                      <FolderOpen size={17} aria-hidden />
                    </span>
                    {editando ? (
                      <form
                        className="flex min-w-0 flex-1 basis-60 gap-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          if (editando.nombre.trim())
                            void renombrar(g.id, editando.nombre);
                        }}
                      >
                        <input
                          aria-label={`Nuevo nombre de ${g.nombre}`}
                          className={campo}
                          autoFocus
                          value={editando.nombre}
                          maxLength={LIMITES_DISENO.nombreGuardado}
                          onChange={(event) =>
                            setRenombrando({
                              id: g.id,
                              nombre: event.target.value,
                            })
                          }
                        />
                        <Boton
                          type="submit"
                          variante="primario"
                          icono={<Check size={15} />}
                          disabled={ocupado || !editando.nombre.trim()}
                        >
                          Listo
                        </Boton>
                        <Boton
                          icono={<X size={15} />}
                          onClick={() => setRenombrando(undefined)}
                        >
                          Cancelar
                        </Boton>
                      </form>
                    ) : (
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="truncate text-sm font-semibold text-slate-800">
                          {g.nombre}
                        </p>
                        <p className="text-xs text-slate-500">
                          {g.secciones === 1
                            ? "1 sección"
                            : `${g.secciones} secciones`}{" "}
                          · guardado el {fecha(g.actualizadoEn)}
                        </p>
                      </div>
                    )}

                    {editando ? null : pregunta ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm text-slate-600">
                          {pregunta.accion === "usar"
                            ? "Reemplaza lo que estás editando. ¿Seguís?"
                            : pregunta.accion === "reemplazar"
                              ? "Le pone lo que estás editando. ¿Seguís?"
                              : "¿Lo borrás?"}
                        </span>
                        <Boton
                          icono={<X size={15} />}
                          disabled={ocupado}
                          onClick={() => setConfirmar(undefined)}
                        >
                          No
                        </Boton>
                        <Boton
                          variante={
                            pregunta.accion === "borrar"
                              ? "peligro"
                              : "primario"
                          }
                          icono={
                            pregunta.accion === "borrar" ? (
                              <Trash2 size={15} />
                            ) : (
                              <Check size={15} />
                            )
                          }
                          disabled={ocupado}
                          onClick={() =>
                            void (pregunta.accion === "usar"
                              ? usar(g)
                              : pregunta.accion === "reemplazar"
                                ? reemplazar(g)
                                : borrar(g))
                          }
                        >
                          Sí
                        </Boton>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <Boton
                          variante="suave"
                          icono={<Upload size={15} />}
                          disabled={ocupado}
                          onClick={() =>
                            setConfirmar({ id: g.id, accion: "usar" })
                          }
                        >
                          Usar
                        </Boton>
                        <Boton
                          icono={<RefreshCw size={15} />}
                          disabled={ocupado}
                          onClick={() =>
                            setConfirmar({ id: g.id, accion: "reemplazar" })
                          }
                        >
                          Reemplazar
                        </Boton>
                        <button
                          type="button"
                          aria-label={`Cambiar el nombre de ${g.nombre}`}
                          title="Cambiar el nombre"
                          disabled={ocupado}
                          onClick={() =>
                            setRenombrando({ id: g.id, nombre: g.nombre })
                          }
                          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
                        >
                          <Pencil size={16} aria-hidden />
                        </button>
                        <button
                          type="button"
                          aria-label={`Borrar ${g.nombre}`}
                          title="Borrar"
                          disabled={ocupado}
                          onClick={() =>
                            setConfirmar({ id: g.id, accion: "borrar" })
                          }
                          className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                        >
                          <Trash2 size={16} aria-hidden />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </VentanaPopup>
  );
}
