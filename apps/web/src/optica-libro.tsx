import { useEffect, useState } from "react";
import { BookOpenText, Printer, Save, UserRoundCheck, X } from "lucide-react";
import type { AjustesDeOptica, LibroRecetario } from "@gestion/contracts";

import { A4PreviewDialog } from "./a4-preview-dialog";
import { Boton } from "./boton";
import { useEnPantalla } from "./lib/en-pantalla";
import { fechaCorta, hoyArgentina } from "./lib/finanzas";
import { mensajeDe } from "./lib/mascotas";
import { nombreDeUso, ojoEnTexto } from "./lib/optica";
import { getLibro, guardarAjustes } from "./lib/optica-api";
import { hojaDelLibro } from "./lib/optica-imprimir";
import { useRecordado } from "./lib/recordado";
import { useUnaVez } from "./lib/una-vez";
import { useReintento } from "./lib/use-reintento";
import { Campo, Pie } from "./mascota-dialogos";
import { SinActualizar, Vacio } from "./mascotas-workspace";
import { SelectorFecha } from "./selector-fecha";
import { SinRespuesta } from "./sin-respuesta";
import { PayableDialog, field } from "./supplier-payables/dialog";
import type { SesionDeOptica } from "./trabajos-workspace";

/** Los trabajos hechos con receta, en orden, para imprimir y firmar. */
export function LibroRecetarioVista({
  token,
  organizationId,
  branchId,
  empresa,
  sucursal,
  administra,
  onAviso,
}: SesionDeOptica & { sucursal: string; administra: boolean }) {
  const hoy = hoyArgentina();
  const [desde, setDesde] = useEnPantalla(
    "optica.libro.desde",
    `${hoy.slice(0, 8)}01`,
  );
  const [hasta, setHasta] = useEnPantalla("optica.libro.hasta", hoy);
  const [leido, setLeido] = useRecordado<LibroRecetario>("optica.libro");
  const { fallo, setFallo, intento, reintentar } = useReintento();
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [abierto, setAbierto] = useState<"hoja" | "tecnico">();
  useEffect(() => {
    let vigente = true;
    void getLibro(token, organizationId, branchId, desde, hasta)
      .then((nuevo) => {
        if (!vigente) return;
        setFallo(false);
        setError("");
        setLeido(nuevo);
      })
      .catch((causa) => {
        if (!vigente) return;
        setFallo(true);
        setError(causa instanceof Error ? causa.message : "");
      });
    return () => {
      vigente = false;
    };
  }, [
    token,
    organizationId,
    branchId,
    desde,
    hasta,
    intento,
    version,
    setLeido,
    setFallo,
  ]);
  const tecnico = leido?.tecnico;
  // La hoja es de lo que se ve: con las fechas recién cambiadas, se espera.
  const alDia = leido?.desde === desde && leido.hasta === hasta;
  return (
    <section className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3">
        <div className="w-48 max-sm:w-[calc(50%-6px)]">
          <SelectorFecha
            label="Desde"
            value={desde}
            max={hasta}
            permitirVacio={false}
            onChange={setDesde}
          />
        </div>
        <div className="w-48 max-sm:w-[calc(50%-6px)]">
          <SelectorFecha
            label="Hasta"
            value={hasta}
            min={desde}
            permitirVacio={false}
            onChange={setHasta}
          />
        </div>
        <p className="min-w-0 flex-1 basis-52 text-sm text-slate-600">
          {tecnico ? (
            <>
              Óptico técnico:{" "}
              <strong className="font-semibold text-slate-800">
                {tecnico.tecnicoNombre ?? "sin cargar"}
              </strong>
              {tecnico.tecnicoMatricula
                ? ` · Mat. ${tecnico.tecnicoMatricula}`
                : ""}
            </>
          ) : null}
        </p>
        {administra && tecnico ? (
          <Boton
            alto="h-12"
            icono={<UserRoundCheck size={15} />}
            onClick={() => setAbierto("tecnico")}
          >
            Óptico técnico
          </Boton>
        ) : null}
        <Boton
          alto="h-12"
          variante="primario"
          icono={<Printer size={15} />}
          disabled={!alDia || !leido.asientos.length}
          onClick={() => setAbierto("hoja")}
        >
          Imprimir
        </Boton>
      </div>
      <p className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs text-slate-600">
        Entran los trabajos con receta de esta sucursal, también los anulados.
        El libro rubricado lo pide cada provincia: confirmá con tu Colegio de
        Ópticos si acepta estas hojas o si hay que pasarlas a mano.
      </p>
      {fallo && leido ? (
        error ? (
          <p
            role="alert"
            className="bg-amber-50 px-4 py-2 text-sm text-amber-800"
          >
            {error}
          </p>
        ) : (
          <SinActualizar onReintentar={reintentar} />
        )
      ) : null}
      {leido?.asientos.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                {[
                  "N°",
                  "Fecha",
                  "Paciente",
                  "Receta",
                  "Corrección",
                  "Entregado",
                ].map((titulo) => (
                  <th key={titulo} className="px-4 py-2 font-medium">
                    {titulo}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leido.asientos.map((a) => (
                <tr
                  key={a.numero}
                  className={`align-top ${a.anulado ? "text-slate-400" : "text-slate-700"}`}
                >
                  <td className="px-4 py-2 font-semibold">{a.numero}</td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    {fechaCorta(a.fecha)}
                  </td>
                  <td className="px-4 py-2">
                    {a.paciente}
                    <span
                      className={`block text-xs ${a.domicilio || a.anulado ? "text-slate-500" : "text-amber-700"}`}
                    >
                      {a.domicilio ?? "Sin domicilio cargado"}
                    </span>
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    {fechaCorta(a.fechaDeReceta)}
                    <span className="block text-xs text-slate-500">
                      {[a.medico, a.matricula ? `Mat. ${a.matricula}` : null]
                        .filter(Boolean)
                        .join(" · ") || "Sin médico"}
                    </span>
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap tabular-nums">
                    <span className="text-xs text-slate-500">
                      {nombreDeUso(a.uso)}
                    </span>
                    <span className="block">
                      OD {ojoEnTexto(a.graduacion.od)}
                    </span>
                    <span className="block">
                      OI {ojoEnTexto(a.graduacion.oi)}
                    </span>
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    {a.anulado
                      ? "Anulado"
                      : a.entregado
                        ? fechaCorta(a.entregado)
                        : "Pendiente"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Vacio>
          {leido ? (
            "No hay trabajos con receta en esas fechas."
          ) : fallo ? (
            <SinRespuesta onReintentar={reintentar} />
          ) : (
            <span className="aparece-si-tarda">Cargando…</span>
          )}
        </Vacio>
      )}
      {abierto === "hoja" && leido ? (
        <A4PreviewDialog
          title="Libro recetario"
          apaisada
          html={hojaDelLibro(leido, empresa, sucursal)}
          onClose={() => setAbierto(undefined)}
        />
      ) : null}
      {abierto === "tecnico" && tecnico ? (
        <EditorDelTecnico
          tecnico={tecnico}
          onCerrar={() => setAbierto(undefined)}
          onGuardar={async (nuevo) => {
            await guardarAjustes(token, organizationId, branchId, nuevo);
            setAbierto(undefined);
            setVersion((n) => n + 1);
            onAviso("Óptico técnico guardado.");
          }}
        />
      ) : null}
    </section>
  );
}

function EditorDelTecnico({
  tecnico,
  onCerrar,
  onGuardar,
}: {
  tecnico: AjustesDeOptica;
  onCerrar: () => void;
  onGuardar: (tecnico: AjustesDeOptica) => Promise<void>;
}) {
  const [nombre, setNombre] = useState(tecnico.tecnicoNombre ?? "");
  const [matricula, setMatricula] = useState(tecnico.tecnicoMatricula ?? "");
  const [error, setError] = useState("");
  const { enviando, unaVez } = useUnaVez();
  return (
    <PayableDialog
      title="Óptico técnico a cargo"
      icono={<BookOpenText size={20} />}
      onClose={onCerrar}
    >
      <form
        onSubmit={(evento) => {
          evento.preventDefault();
          void unaVez(async () => {
            setError("");
            try {
              await onGuardar({
                tecnicoNombre: nombre.trim() || null,
                tecnicoMatricula: matricula.trim() || null,
              });
            } catch (causa) {
              setError(mensajeDe(causa));
            }
          });
        }}
      >
        <p className="mb-4 text-sm text-slate-600">
          Es quien firma el libro recetario de esta sucursal. Sale impreso al
          pie del libro y de las copias de las recetas.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo titulo="Nombre y apellido">
            <input
              aria-label="Nombre del óptico técnico"
              autoFocus
              maxLength={120}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className={field}
            />
          </Campo>
          <Campo titulo="Matrícula">
            <input
              aria-label="Matrícula del óptico técnico"
              maxLength={40}
              value={matricula}
              onChange={(e) => setMatricula(e.target.value)}
              className={field}
            />
          </Campo>
        </div>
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
            Guardar
          </Boton>
        </Pie>
      </form>
    </PayableDialog>
  );
}
