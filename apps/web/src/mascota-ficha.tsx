import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Archive,
  ArrowLeft,
  Ban,
  Cake,
  CalendarClock,
  CalendarPlus,
  Check,
  ClipboardList,
  MessageCircle,
  PawPrint,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Scale,
  ShoppingCart,
  TriangleAlert,
} from "lucide-react";
import {
  TIPOS_DE_ATENCION,
  type AtencionDeMascota,
  type FichaDeMascota,
  type OtraDelDueno,
  type TipoDeAtencion,
} from "@gestion/contracts";

import { A4PreviewDialog } from "./a4-preview-dialog";
import { Boton } from "./boton";
import { Indicador } from "./ficha-cliente";
import { fechaCorta } from "./lib/ficha-cliente";
import {
  cambiarEstadoDeMascota,
  getMascota,
  marcarProxima,
} from "./lib/mascotas-api";
import {
  cuandoLeToca,
  descripcion,
  filtrarHistoria,
  type FiltroHistoria,
  edad,
  hoyEnArgentina,
  nombreDeTipo,
  pesoEnKilos,
  temperatura,
  ultimoPeso,
} from "./lib/mascotas";
import {
  hojaDeMascota,
  TITULO,
  type QueImprimir,
} from "./lib/mascotas-imprimir";
import { textoDeTurno } from "./lib/turnos";
import { ICONO_DE_TIPO, TONOS } from "./lib/mascotas-estilo";
import { useRecordado } from "./lib/recordado";
import { useUnaVez } from "./lib/una-vez";
import { useReintento } from "./lib/use-reintento";
import { whatsappLink } from "./lib/whatsapp-link";
import {
  AnularAtencion,
  AvisarDueno,
  EditorDeAtencion,
  EditorDeMascota,
} from "./mascota-dialogos";
import { EvolucionDelPeso } from "./mascota-peso";
import { SinRespuesta } from "./sin-respuesta";
import { EditorDeTurno } from "./turno-editor";

type Abierto =
  | { que: "editar" | "otra" | "turno" }
  | { que: "mandar"; atencion: AtencionDeMascota }
  | { que: "imprimir"; hoja: QueImprimir }
  | { que: "atender"; inicial?: { tipo: TipoDeAtencion; titulo: string } }
  | { que: "corregir" | "anular"; atencion: AtencionDeMascota };

/** La ficha de una mascota con toda su historia clínica (SISTEMA-202). */
export function FichaDeMascotaVista({
  token,
  organizationId,
  branchId,
  id,
  empresa,
  onCobrar,
  onVolver,
  onAbrir,
  onAviso,
}: {
  token: string;
  organizationId: string;
  branchId?: string;
  id: string;
  empresa: string;
  onCobrar?: (clienteId: string) => void;
  onVolver: () => void;
  /** Otro animal del mismo dueño. */
  onAbrir: (id: string) => void;
  onAviso: (mensaje: string) => void;
}) {
  const [leida, setFicha] = useRecordado<FichaDeMascota>("mascota", id);
  // `useRecordado` deja lo anterior al cambiar de clave: nunca otra mascota.
  const ficha = leida?.mascota.id === id ? leida : undefined;
  const { fallo, setFallo, intento, reintentar } = useReintento();
  const [abierto, setAbierto] = useState<Abierto>();
  const [filtro, setFiltro] = useState<FiltroHistoria>("TODO");
  const { enviando, unaVez } = useUnaVez();

  const leer = useCallback(
    async () => setFicha(await getMascota(token, organizationId, id)),
    [token, organizationId, id, setFicha],
  );
  useEffect(() => {
    let vigente = true;
    void getMascota(token, organizationId, id)
      .then((nueva) => vigente && setFicha(nueva))
      .catch(() => vigente && setFallo(true));
    return () => {
      vigente = false;
    };
  }, [token, organizationId, id, intento, setFicha, setFallo]);

  useEffect(() => {
    const alTeclear = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape" || document.querySelector("dialog[open]"))
        return;
      onVolver();
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [onVolver]);

  const listo = async (mensaje: string) => {
    // Ya se guardó: si la lectura falla, no es un error del formulario.
    await leer().catch(() => undefined);
    setAbierto(undefined);
    onAviso(mensaje);
  };
  const hacer = (accion: () => Promise<unknown>, mensaje: string) =>
    void unaVez(async () => {
      try {
        await accion();
        await listo(mensaje);
      } catch (causa) {
        onAviso(causa instanceof Error ? causa.message : "No se pudo guardar.");
      }
    });

  const volver = (
    <Boton icono={<ArrowLeft size={15} />} tecla="Esc" onClick={onVolver}>
      Mascotas
    </Boton>
  );
  if (!ficha)
    return (
      <div className="flex flex-1 flex-col items-start gap-4">
        {volver}
        <div className="grid w-full flex-1 place-items-center p-10">
          {fallo ? (
            <SinRespuesta onReintentar={reintentar} />
          ) : (
            <p className="aparece-si-tarda text-sm text-slate-500">
              Cargando la ficha…
            </p>
          )}
        </div>
      </div>
    );

  const { mascota: m, otras, atenciones, turnos, puedeCambiar } = ficha;
  const hoy = hoyEnArgentina();
  const peso = ultimoPeso(atenciones);
  const ultima = atenciones.find((a) => !a.anulada);
  const toca = m.proximo ? cuandoLeToca(m.proximo) : null;
  const whatsapp = whatsappLink(m.dueno.phone);
  const puedeAtender = puedeCambiar && m.active;

  return (
    <div className="flex flex-1 flex-col gap-4">
      <header className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-4 p-4">
          {volver}
          <span
            aria-hidden
            className="grid size-14 shrink-0 place-items-center rounded-2xl bg-marca-970 text-2xl font-semibold text-marca-535"
          >
            {m.name.slice(0, 1).toLocaleUpperCase("es")}
          </span>
          <div className="min-w-0 flex-1 basis-40">
            <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold text-slate-900">
              {m.name}
              {m.fallecidaOn ? (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                  Falleció el {fechaCorta(m.fallecidaOn)}
                </span>
              ) : !m.active ? (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                  Archivada
                </span>
              ) : null}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {descripcion(m, hoy)}
            </p>
            <p className="mt-0.5 text-sm text-slate-700">
              Dueño: <strong className="font-semibold">{m.dueno.name}</strong>
              {m.dueno.phone ? ` · ${m.dueno.phone}` : ""}
            </p>
          </div>
          {whatsapp ? (
            <a
              href={whatsapp}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
            >
              <MessageCircle size={15} aria-hidden />
              WhatsApp
            </a>
          ) : null}
          {puedeCambiar ? (
            <>
              <Boton
                icono={
                  m.active ? <Archive size={15} /> : <RotateCcw size={15} />
                }
                disabled={enviando}
                onClick={() =>
                  hacer(
                    () =>
                      cambiarEstadoDeMascota(
                        token,
                        organizationId,
                        m.id,
                        !m.active,
                      ),
                    m.active
                      ? "Mascota archivada. Su historia queda guardada."
                      : "Mascota restaurada.",
                  )
                }
              >
                {m.active ? "Archivar" : "Restaurar"}
              </Boton>
              <Boton
                variante="suave"
                icono={<Pencil size={15} />}
                onClick={() => setAbierto({ que: "editar" })}
              >
                Editar
              </Boton>
            </>
          ) : null}
          {puedeAtender ? (
            <Boton
              variante="primario"
              icono={<Plus size={15} />}
              onClick={() => setAbierto({ que: "atender" })}
            >
              Nueva atención
            </Boton>
          ) : null}
        </div>
        {m.alergias ? (
          <p className="mx-4 mb-4 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
            <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">Cuidado: {m.alergias}</span>
          </p>
        ) : null}
        {m.color || m.microchip || m.notas ? (
          <p className="border-t border-slate-100 px-4 py-3 text-sm whitespace-pre-wrap break-words text-slate-600">
            {[
              m.color ? `Señas: ${m.color}` : null,
              m.microchip ? `Microchip: ${m.microchip}` : null,
              m.notas,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        ) : null}
      </header>

      <div className="flex flex-wrap gap-2">
        {puedeAtender && branchId && !m.fallecidaOn ? (
          <Boton
            icono={<CalendarPlus size={15} />}
            onClick={() => setAbierto({ que: "turno" })}
          >
            Dar turno
          </Boton>
        ) : null}
        {onCobrar ? (
          <Boton
            icono={<ShoppingCart size={15} />}
            ayuda="Abre Ventas con el dueño ya elegido."
            onClick={() => onCobrar(m.dueno.id)}
          >
            Cobrar
          </Boton>
        ) : null}
        {(["libreta", "historia"] as const).map((que) => (
          <Boton
            key={que}
            icono={<Printer size={15} />}
            onClick={() => setAbierto({ que: "imprimir", hoja: { que } })}
          >
            {TITULO[que]}
          </Boton>
        ))}
      </div>

      {turnos.length ? (
        <p className="flex flex-wrap items-center gap-2 rounded-lg border border-marca-908 bg-marca-970 px-3 py-2 text-sm text-marca-535">
          <CalendarClock size={16} aria-hidden />
          {turnos.map((t) => `${textoDeTurno(t)}: ${t.motivo}`).join(" · ")}
        </p>
      ) : null}

      <OtrasDelDueno
        dueno={m.dueno.name}
        actual={m.name}
        otras={otras}
        onAbrir={onAbrir}
        {...(puedeCambiar ? { onOtra: () => setAbierto({ que: "otra" }) } : {})}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador
          tono="marca"
          titulo="Lo próximo"
          icono={<CalendarClock size={15} />}
          valor={
            m.proximo
              ? `${nombreDeTipo(m.proximo.tipo)}: ${m.proximo.titulo}`
              : "Nada pendiente"
          }
          detalle={
            m.proximo && toca ? (
              <span className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-medium ${TONOS[toca.tono]}`}
                >
                  {toca.texto}
                </span>
                {puedeAtender ? (
                  <button
                    type="button"
                    onClick={() =>
                      setAbierto({
                        que: "atender",
                        inicial: {
                          tipo: m.proximo!.tipo,
                          // El control de una consulta puede ser por otra cosa.
                          titulo:
                            m.proximo!.tipo === "VACUNA" ||
                            m.proximo!.tipo === "DESPARASITACION"
                              ? m.proximo!.titulo
                              : "",
                        },
                      })
                    }
                    className="font-medium text-teal-700 hover:underline"
                  >
                    <span className="text-xs">Cargarla</span>
                  </button>
                ) : null}
              </span>
            ) : (
              "Poné la próxima fecha al cargar una atención"
            )
          }
        />
        <Indicador
          titulo="Peso"
          icono={<Scale size={15} />}
          valor={peso?.peso ?? "Sin cargar"}
          detalle={
            peso ? (peso.cambio ?? `Del ${fechaCorta(peso.fecha)}`) : undefined
          }
        />
        <Indicador
          titulo="Edad"
          icono={<Cake size={15} />}
          valor={edad(m.nacimiento, m.fallecidaOn ?? hoy) ?? "Sin cargar"}
          detalle={
            m.nacimiento ? `Nació el ${fechaCorta(m.nacimiento)}` : undefined
          }
        />
        <Indicador
          titulo="Última atención"
          icono={<Activity size={15} />}
          valor={ultima ? fechaCorta(ultima.fecha) : "Ninguna"}
          detalle={
            ultima
              ? `${nombreDeTipo(ultima.tipo)}: ${ultima.titulo}`
              : undefined
          }
        />
      </div>

      <EvolucionDelPeso atenciones={atenciones} />

      <section className="flex flex-1 flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-800">
          <ClipboardList size={17} aria-hidden className="text-teal-600" />
          Historia clínica
          {atenciones.length ? (
            <span className="text-sm font-normal text-slate-500">
              {atenciones.length}{" "}
              {atenciones.length === 1 ? "atención" : "atenciones"}
            </span>
          ) : null}
        </h3>
        <FiltroDeHistoria
          atenciones={atenciones}
          elegido={filtro}
          onElegir={setFiltro}
        />
        {atenciones.length ? (
          <ol className="divide-y divide-slate-100">
            {filtrarHistoria(atenciones, filtro).map((a) => (
              <RenglonDeHistoria
                key={a.id}
                atencion={a}
                puedeCambiar={puedeCambiar}
                onCorregir={() => setAbierto({ que: "corregir", atencion: a })}
                onImprimir={() =>
                  setAbierto({
                    que: "imprimir",
                    hoja: { que: "indicaciones", atencion: a },
                  })
                }
                onMandar={() => setAbierto({ que: "mandar", atencion: a })}
                onAnular={() => setAbierto({ que: "anular", atencion: a })}
                onYaEsta={() =>
                  hacer(
                    () =>
                      marcarProxima(
                        token,
                        organizationId,
                        m.id,
                        a.id,
                        a.proximaFecha!,
                        "proxima-lista",
                      ),
                    "Listo: no se le avisa más por esa fecha.",
                  )
                }
              />
            ))}
          </ol>
        ) : (
          <p className="grid flex-1 place-items-center rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
            Todavía no tiene atenciones. Cargá la primera, o pasá las vacunas de
            su libreta con la fecha en que se las dieron.
          </p>
        )}
      </section>

      {abierto?.que === "editar" ? (
        <EditorDeMascota
          token={token}
          organizationId={organizationId}
          {...(branchId ? { branchId } : {})}
          mascota={m}
          onCerrar={() => setAbierto(undefined)}
          onGuardada={listo}
        />
      ) : abierto?.que === "otra" ? (
        <EditorDeMascota
          token={token}
          organizationId={organizationId}
          dueno={m.dueno}
          onCerrar={() => setAbierto(undefined)}
          onGuardada={(mensaje, nueva) => {
            setAbierto(undefined);
            onAviso(mensaje);
            onAbrir(nueva);
            return Promise.resolve();
          }}
        />
      ) : abierto?.que === "turno" && branchId ? (
        <EditorDeTurno
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          mascota={m}
          {...(m.proximo
            ? { tipo: m.proximo.tipo, motivo: m.proximo.titulo }
            : {})}
          onCerrar={() => setAbierto(undefined)}
          onGuardado={listo}
        />
      ) : abierto?.que === "mandar" ? (
        <AvisarDueno
          dueno={m.dueno}
          mensaje={`Indicaciones para ${m.name}, de ${empresa}:\n${abierto.atencion.indicaciones ?? ""}`}
          onCerrar={() => setAbierto(undefined)}
          onAbierto={() => {
            setAbierto(undefined);
            return Promise.resolve();
          }}
        />
      ) : abierto?.que === "imprimir" ? (
        <A4PreviewDialog
          title={`${TITULO[abierto.hoja.que]} de ${m.name}`}
          html={hojaDeMascota(abierto.hoja, {
            empresa,
            mascota: m,
            atenciones,
            hoy,
          })}
          onClose={() => setAbierto(undefined)}
        />
      ) : abierto?.que === "atender" ? (
        <EditorDeAtencion
          token={token}
          organizationId={organizationId}
          mascota={m}
          {...(abierto.inicial ? { inicial: abierto.inicial } : {})}
          onCerrar={() => setAbierto(undefined)}
          onGuardada={listo}
        />
      ) : abierto?.que === "corregir" ? (
        <EditorDeAtencion
          token={token}
          organizationId={organizationId}
          mascota={m}
          atencion={abierto.atencion}
          onCerrar={() => setAbierto(undefined)}
          onGuardada={listo}
        />
      ) : abierto?.que === "anular" ? (
        <AnularAtencion
          token={token}
          organizationId={organizationId}
          mascota={m}
          atencion={abierto.atencion}
          onCerrar={() => setAbierto(undefined)}
          onGuardada={listo}
        />
      ) : null}
    </div>
  );
}

/** Los animales del mismo dueño: se pasa de uno a otro sin volver al listado. */
export function OtrasDelDueno({
  dueno,
  actual,
  otras,
  onAbrir,
  onOtra,
}: {
  dueno: string;
  actual: string;
  otras: OtraDelDueno[];
  onAbrir: (id: string) => void;
  onOtra?: () => void;
}) {
  if (!otras.length && !onOtra) return null;
  return (
    <nav
      aria-label={`Mascotas de ${dueno}`}
      className="flex flex-wrap items-center gap-2"
    >
      <span className="mr-1 text-sm text-slate-500">Mascotas de {dueno}:</span>
      <span
        aria-current="page"
        className="inline-flex h-9 max-w-full items-center gap-1.5 rounded-lg border border-teal-600 bg-marca-970 px-3 text-sm font-semibold text-marca-535"
      >
        <PawPrint size={14} aria-hidden className="shrink-0" />
        <span className="truncate">{actual}</span>
      </span>
      {otras.map((otra) => {
        const toca = otra.proximo ? cuandoLeToca(otra.proximo) : null;
        return (
          <button
            key={otra.id}
            type="button"
            onClick={() => onAbrir(otra.id)}
            className="inline-flex h-9 max-w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-slate-700 hover:border-teal-600 hover:text-teal-700"
          >
            <span className="truncate text-sm font-medium">{otra.name}</span>
            {toca && toca.tono !== "verde" ? (
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-xs ${TONOS[toca.tono]}`}
              >
                {toca.texto}
              </span>
            ) : null}
          </button>
        );
      })}
      {onOtra ? (
        <button
          type="button"
          onClick={onOtra}
          className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-teal-700 hover:bg-teal-50"
        >
          <Plus size={14} aria-hidden />
          <span className="text-sm font-medium">Otra mascota</span>
        </button>
      ) : null}
    </nav>
  );
}

/** Para seguir una sola cosa: las vacunas, los controles, cómo viene el peso. */
function FiltroDeHistoria({
  atenciones,
  elegido,
  onElegir,
}: {
  atenciones: readonly AtencionDeMascota[];
  elegido: FiltroHistoria;
  onElegir: (filtro: FiltroHistoria) => void;
}) {
  const tipos = TIPOS_DE_ATENCION.filter(({ codigo }) =>
    atenciones.some((a) => a.tipo === codigo),
  );
  const conPeso = atenciones.some((a) => a.pesoGramos && !a.anulada);
  if (tipos.length + Number(conPeso) < 2) return null;
  const opciones: [FiltroHistoria, string][] = [
    ["TODO", "Todo"],
    ...tipos.map(({ codigo, nombre }): [FiltroHistoria, string] => [
      codigo,
      nombre,
    ]),
    ...(conPeso ? [["PESO", "Con peso"] as [FiltroHistoria, string]] : []),
  ];
  return (
    <div
      role="group"
      aria-label="Qué ver de la historia"
      className="mb-1 flex flex-wrap gap-1.5"
    >
      {opciones.map(([codigo, nombre]) => (
        <button
          key={codigo}
          type="button"
          aria-pressed={elegido === codigo}
          onClick={() => onElegir(codigo)}
          className={`h-8 rounded-md px-2.5 ${elegido === codigo ? "bg-teal-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
        >
          <span className="text-xs font-medium">{nombre}</span>
        </button>
      ))}
    </div>
  );
}

const accion =
  "inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-slate-500 hover:bg-slate-100 hover:text-teal-700";

export function RenglonDeHistoria({
  atencion: a,
  puedeCambiar,
  onCorregir,
  onAnular,
  onImprimir,
  onMandar,
  onYaEsta,
}: {
  atencion: AtencionDeMascota;
  puedeCambiar: boolean;
  onCorregir: () => void;
  onAnular: () => void;
  /** Las indicaciones para el dueño. */
  onImprimir: () => void;
  onMandar: () => void;
  onYaEsta: () => void;
}) {
  const Icono = ICONO_DE_TIPO[a.tipo];
  const datos = [
    a.pesoGramos ? pesoEnKilos(a.pesoGramos) : null,
    a.temperaturaDecimas ? temperatura(a.temperaturaDecimas) : null,
    a.lote ? `Marca y lote: ${a.lote}` : null,
    a.profesional ? `Atendió ${a.profesional}` : null,
  ].filter(Boolean);
  return (
    <li className="flex gap-3 py-4">
      <span
        aria-hidden
        className={`grid size-9 shrink-0 place-items-center rounded-lg ${a.anulada ? "bg-slate-100 text-slate-400" : "bg-marca-970 text-marca-535"}`}
      >
        <Icono size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
          <div className="min-w-0 flex-1 basis-40">
            <p className="text-xs text-slate-500">
              <span className="font-medium tabular-nums">
                {fechaCorta(a.fecha)}
              </span>{" "}
              · {nombreDeTipo(a.tipo)}
            </p>
            <p
              className={`text-sm font-semibold break-words ${a.anulada ? "text-slate-400 line-through" : "text-slate-900"}`}
            >
              {a.titulo}
            </p>
          </div>
          {puedeCambiar && !a.anulada ? (
            <div className="flex gap-1">
              <button
                type="button"
                aria-label={`Corregir ${a.titulo} del ${fechaCorta(a.fecha)}`}
                onClick={onCorregir}
                className={accion}
              >
                <Pencil size={14} aria-hidden />
                <span className="text-xs max-sm:hidden">Corregir</span>
              </button>
              <button
                type="button"
                aria-label={`Anular ${a.titulo} del ${fechaCorta(a.fecha)}`}
                onClick={onAnular}
                className={accion}
              >
                <Ban size={14} aria-hidden />
                <span className="text-xs max-sm:hidden">Anular</span>
              </button>
            </div>
          ) : null}
        </div>
        {a.anulada ? (
          <p className="mt-1 text-xs text-rose-700">
            Anulada: {a.anulada.motivo}
          </p>
        ) : null}
        {datos.length ? (
          <p className="mt-1 text-xs text-slate-600">{datos.join(" · ")}</p>
        ) : null}
        {a.detalle ? (
          <p className="mt-1.5 text-sm whitespace-pre-wrap break-words text-slate-700">
            {a.detalle}
          </p>
        ) : null}
        {a.indicaciones && !a.anulada ? (
          <div className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            <p className="whitespace-pre-wrap break-words">
              <strong className="font-semibold">Indicaciones:</strong>{" "}
              {a.indicaciones}
            </p>
            <p className="mt-1.5 flex flex-wrap gap-3">
              {(
                [
                  ["Imprimir", onImprimir],
                  ["Mandar por WhatsApp", onMandar],
                ] as const
              ).map(([texto, hacerlo]) => (
                <button
                  key={texto}
                  type="button"
                  onClick={hacerlo}
                  className="font-medium text-teal-700 hover:underline"
                >
                  <span className="text-xs">{texto}</span>
                </button>
              ))}
            </p>
          </div>
        ) : null}
        {a.proximaFecha && !a.anulada ? (
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <CalendarClock size={13} aria-hidden className="text-teal-600" />
            Próxima fecha: {fechaCorta(a.proximaFecha)}
            {a.proximaPendiente ? (
              <>
                {a.avisadaEn ? (
                  <span className="text-emerald-700">· avisado</span>
                ) : null}
                {puedeCambiar ? (
                  <button
                    type="button"
                    onClick={onYaEsta}
                    className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
                  >
                    <Check size={13} aria-hidden />
                    <span className="text-xs">Ya está</span>
                  </button>
                ) : null}
              </>
            ) : (
              <span className="text-emerald-700">· lista</span>
            )}
          </p>
        ) : null}
        <p className="mt-1 text-xs text-slate-400">Cargó {a.cargadaPor}</p>
      </div>
    </li>
  );
}
