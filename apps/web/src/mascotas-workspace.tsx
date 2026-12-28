import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArchiveRestore,
  CalendarPlus,
  Check,
  ChevronRight,
  MessageCircle,
  PawPrint,
  Plus,
  Search,
  TriangleAlert,
} from "lucide-react";
import {
  ESPECIES,
  type FiltroDeProximos,
  type Mascota,
  type PaginaDeMascotas,
  type PaginaDeProximos,
  type RenglonDeProximos,
} from "@gestion/contracts";

import { Boton } from "./boton";
import { PAUSA_ENTRE_LETRAS_MS } from "./lib/buscar-al-escribir";
import { useEnPantalla } from "./lib/en-pantalla";
import {
  getMascota,
  getMascotas,
  getProximos,
  marcarProxima,
} from "./lib/mascotas-api";
import {
  cuandoLeToca,
  descripcion,
  hoyEnArgentina,
  nombreDeTipo,
} from "./lib/mascotas";
import { ICONO_DE_TIPO, TONOS } from "./lib/mascotas-estilo";
import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { paginaALaQueIr } from "./lib/pagina-que-existe";
import { useRecordado } from "./lib/recordado";
import { textoDeTurno } from "./lib/turnos";
import { useUnaVez } from "./lib/una-vez";
import { useReintento } from "./lib/use-reintento";
import { AvisarDueno, EditorDeMascota } from "./mascota-dialogos";
import { FichaDeMascotaVista } from "./mascota-ficha";
import { Pagination } from "./pagination";
import { ProductFilterSelect } from "./product-filter-select";
import { SinRespuesta } from "./sin-respuesta";
import { AgendaDeTurnosVista } from "./turnos-agenda";
import { EditorDeTurno } from "./turno-editor";
import { StatusToast } from "./status-toast";
import { field } from "./supplier-payables/dialog";

type Sesion = { token: string; organizationId: string; branchId?: string };

/**
 * Mascotas de una veterinaria (SISTEMA-202): el listado, a quién avisarle y la
 * ficha de cada una con su historia clínica. Necesita conexión.
 */
export function MascotasWorkspace({
  token,
  organizationId,
  branchId,
  empresa,
  mascotaInicial,
  onMascotaInicialUsada,
  onCobrar,
}: Sesion & {
  /** El nombre que va en lo que se imprime. */
  empresa: string;
  /** Abre Ventas con ese cliente; sin permiso de vender no está. */
  onCobrar?: (clienteId: string) => void;
  /** Viene de la ficha del cliente: abre la de esa mascota. */
  mascotaInicial?: string;
  onMascotaInicialUsada?: () => void;
}) {
  const [guardada, setAbierta] = useEnPantalla<string | null>(
    "mascotas.abierta",
    null,
  );
  const abierta = mascotaInicial ?? guardada;
  const [pestana, setPestana] = useEnPantalla<"turnos" | "mascotas" | "avisar">(
    "mascotas.pestana",
    "turnos",
  );
  const [nota, setNota] = useState<{ id: number; mensaje: string }>();
  const numero = useRef(0);
  const avisar = useCallback(
    (mensaje: string) => setNota({ id: ++numero.current, mensaje }),
    [],
  );
  useEffect(() => {
    if (!mascotaInicial) return;
    setAbierta(mascotaInicial);
    onMascotaInicialUsada?.();
  }, [mascotaInicial, onMascotaInicialUsada, setAbierta]);
  // La ficha se lee antes de pasar: mientras tanto sigue lo que se estaba
  // viendo, en vez de una pantalla vacía. La última que se toca gana.
  const memoria = useMemoriaDePantallas();
  const pedido = useRef(0);
  const abrir = useCallback(
    async (id: string) => {
      const turno = ++pedido.current;
      const llave = JSON.stringify(["mascota", id]);
      if (memoria && !memoria.vistas?.has(llave))
        await getMascota(token, organizationId, id)
          .then((ficha) => {
            (memoria.vistas ??= new Map()).set(llave, ficha);
          })
          // Sin respuesta pasa igual: la ficha lo dice y deja reintentar.
          .catch(() => undefined);
      if (pedido.current === turno) setAbierta(id);
    },
    [memoria, token, organizationId, setAbierta],
  );
  // «Para avisar» se deja lista de fondo: al abrirla la primera vez ya está.
  useEffect(() => {
    const llave = JSON.stringify(["mascotas.proximos"]);
    if (!memoria || memoria.vistas?.has(llave)) return;
    void getProximos(token, organizationId, "SEMANA", 1)
      .then((leida) => {
        memoria.vistas ??= new Map();
        if (!memoria.vistas.has(llave))
          memoria.vistas.set(llave, { ...leida, filtro: "SEMANA" });
      })
      .catch(() => undefined);
  }, [memoria, token, organizationId]);
  const volver = useCallback(() => {
    pedido.current++;
    setAbierta(null);
  }, [setAbierta]);
  const sesion = {
    token,
    organizationId,
    ...(branchId ? { branchId } : {}),
  };

  return (
    <div className="flex min-h-[calc(100dvh-120px)] flex-col gap-4">
      {abierta ? (
        <FichaDeMascotaVista
          key={`ficha:${abierta}`}
          {...sesion}
          id={abierta}
          empresa={empresa}
          {...(onCobrar ? { onCobrar } : {})}
          onVolver={volver}
          onAbrir={(id) => void abrir(id)}
          onAviso={avisar}
        />
      ) : (
        <>
          <div
            role="tablist"
            aria-label="Turnos, mascotas y avisos"
            className="flex flex-wrap gap-4 border-b border-slate-200"
          >
            {(
              [
                ["turnos", "Turnos"],
                ["mascotas", "Mascotas"],
                ["avisar", "Para avisar"],
              ] as const
            ).map(([clave, texto]) => (
              <button
                key={clave}
                type="button"
                role="tab"
                aria-selected={pestana === clave}
                onClick={() => {
                  pedido.current++;
                  setPestana(clave);
                }}
                className={`border-b-2 px-1 pb-3 text-sm ${pestana === clave ? "border-teal-600 font-semibold text-teal-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}
              >
                {texto}
              </button>
            ))}
          </div>
          {pestana === "turnos" ? (
            branchId ? (
              <AgendaDeTurnosVista
                key={branchId}
                token={token}
                organizationId={organizationId}
                branchId={branchId}
                onAbrir={(id) => void abrir(id)}
                onAviso={avisar}
              />
            ) : (
              <p className="text-sm text-slate-500">
                Elegí una sucursal para ver su agenda.
              </p>
            )
          ) : pestana === "mascotas" ? (
            <Listado
              {...sesion}
              onAbrir={(id) => void abrir(id)}
              onAviso={avisar}
            />
          ) : (
            <ParaAvisar
              {...sesion}
              onAbrir={(id) => void abrir(id)}
              onAviso={avisar}
            />
          )}
        </>
      )}
      {nota ? (
        <StatusToast
          key={nota.id}
          message={nota.mensaje}
          onClose={() => setNota(undefined)}
        />
      ) : null}
    </div>
  );
}

type Lista = { onAbrir: (id: string) => void; onAviso: (m: string) => void };

function Listado({
  token,
  organizationId,
  branchId,
  onAbrir,
  onAviso,
}: Sesion & Lista) {
  const [buscar, setBuscar] = useEnPantalla("mascotas.buscar", "");
  const [especie, setEspecie] = useEnPantalla("mascotas.especie", "");
  const [archivadas, setArchivadas] = useEnPantalla(
    "mascotas.archivadas",
    false,
  );
  const [pagina, setPagina] = useEnPantalla("mascotas.pagina", 1);
  // La respuesta guarda con qué se pidió: el «No hay…» habla de eso.
  const [leida, setLeida] = useRecordado<
    PaginaDeMascotas & { filtrada: boolean; deArchivadas: boolean }
  >("mascotas");
  const [nueva, setNueva] = useState(false);
  const { fallo, setFallo, intento, reintentar } = useReintento();
  const primera = useRef(true);

  useEffect(() => {
    let vigente = true;
    const espera = window.setTimeout(
      () => {
        primera.current = false;
        void getMascotas(token, organizationId, {
          buscar,
          especie,
          archivadas,
          pagina,
        })
          .then((respuesta) => {
            if (!vigente) return;
            const otra = paginaALaQueIr(
              pagina,
              respuesta.total,
              respuesta.porPagina,
            );
            if (otra) return setPagina(otra);
            setFallo(false);
            setLeida({
              ...respuesta,
              filtrada: Boolean(buscar.trim() || especie),
              deArchivadas: archivadas,
            });
          })
          .catch(() => vigente && setFallo(true));
      },
      primera.current ? 0 : PAUSA_ENTRE_LETRAS_MS,
    );
    return () => {
      vigente = false;
      window.clearTimeout(espera);
    };
  }, [
    token,
    organizationId,
    buscar,
    especie,
    archivadas,
    pagina,
    intento,
    setLeida,
    setPagina,
    setFallo,
  ]);

  const hoy = hoyEnArgentina();
  const total = leida?.total ?? 0;
  return (
    <section className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3">
        <label className="relative min-w-0 flex-1 basis-60">
          <Search
            size={16}
            aria-hidden
            className="absolute top-3 left-3 text-slate-400"
          />
          <input
            aria-label="Buscar mascotas"
            placeholder="Buscá por mascota, dueño, teléfono o chip…"
            maxLength={100}
            value={buscar}
            onChange={(e) => {
              setBuscar(e.target.value);
              setPagina(1);
            }}
            className={`${field} pl-9`}
          />
        </label>
        <div className="w-40 max-sm:w-full">
          <ProductFilterSelect
            compact
            label="Especie"
            icon={null}
            value={especie}
            options={[
              { value: "", label: "Todas" },
              ...ESPECIES.map(({ codigo, nombre }) => ({
                value: codigo,
                label: nombre,
              })),
            ]}
            onChange={(valor) => {
              setEspecie(valor);
              setPagina(1);
            }}
          />
        </div>
        <Boton
          variante={archivadas ? "suave" : "secundario"}
          aria-pressed={archivadas}
          icono={<ArchiveRestore size={15} />}
          onClick={() => {
            setArchivadas(!archivadas);
            setPagina(1);
          }}
        >
          {archivadas ? "Ver activas" : "Archivadas"}
        </Boton>
        {leida?.puedeCambiar ? (
          <Boton
            variante="primario"
            icono={<Plus size={15} />}
            onClick={() => setNueva(true)}
          >
            Nueva mascota
          </Boton>
        ) : null}
      </div>
      {fallo && leida ? <SinActualizar onReintentar={reintentar} /> : null}
      {leida?.items.length ? (
        <ul className="flex-1 divide-y divide-slate-100">
          {leida.items.map((m) => (
            <RenglonDeMascota
              key={m.id}
              mascota={m}
              hoy={hoy}
              onAbrir={() => onAbrir(m.id)}
            />
          ))}
        </ul>
      ) : (
        <Vacio>
          {leida ? (
            leida.filtrada ? (
              "No hay mascotas con esa búsqueda."
            ) : leida.deArchivadas ? (
              "No hay mascotas archivadas."
            ) : leida.puedeCambiar ? (
              "Todavía no hay mascotas. Cargá la primera con «Nueva mascota»."
            ) : (
              "Todavía no hay mascotas."
            )
          ) : fallo ? (
            <SinRespuesta onReintentar={reintentar} />
          ) : (
            <span className="aparece-si-tarda">Cargando…</span>
          )}
        </Vacio>
      )}
      <Pagination
        integrated
        total={total}
        currentPage={leida?.pagina ?? 1}
        totalPages={Math.max(1, Math.ceil(total / (leida?.porPagina ?? 20)))}
        pageSize={leida?.porPagina ?? 20}
        noun={total === 1 ? "mascota" : "mascotas"}
        label="Páginas de mascotas"
        onChange={setPagina}
        sinDatos={!leida}
      />
      {nueva ? (
        <EditorDeMascota
          token={token}
          organizationId={organizationId}
          {...(branchId ? { branchId } : {})}
          onCerrar={() => setNueva(false)}
          onGuardada={(mensaje, id) => {
            // Recién cargada, lo que sigue es atenderla: abre su ficha.
            setNueva(false);
            onAviso(mensaje);
            onAbrir(id);
            return Promise.resolve();
          }}
        />
      ) : null}
    </section>
  );
}

export function RenglonDeMascota({
  mascota: m,
  hoy,
  onAbrir,
}: {
  mascota: Mascota;
  hoy: string;
  onAbrir: () => void;
}) {
  const toca = m.proximo ? cuandoLeToca(m.proximo) : null;
  return (
    <li>
      <button
        type="button"
        onClick={onAbrir}
        aria-label={`Abrir la ficha de ${m.name}, de ${m.dueno.name}`}
        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left hover:bg-marca-970 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden
            className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-50 text-teal-700"
          >
            <PawPrint size={18} />
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <span className="truncate">{m.name}</span>
              {m.alergias ? (
                <TriangleAlert
                  size={14}
                  aria-label="Tiene alergias o cuidados"
                  className="shrink-0 text-rose-600"
                />
              ) : null}
            </span>
            <span className="block truncate text-xs text-slate-500">
              {descripcion(m, hoy)}
            </span>
          </span>
        </span>
        <span className="min-w-0 max-md:order-3 max-md:col-span-2">
          <span className="block truncate text-sm text-slate-800">
            {m.dueno.name}
          </span>
          <span className="block truncate text-xs text-slate-500">
            {m.dueno.phone ?? "Sin teléfono"}
          </span>
        </span>
        <span className="min-w-0 max-md:order-4 max-md:col-span-2">
          {m.fallecidaOn ? (
            <span className="text-xs text-slate-500">Falleció</span>
          ) : m.proximo && toca ? (
            <>
              <span
                className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${TONOS[toca.tono]}`}
              >
                {toca.texto}
              </span>
              <span className="mt-0.5 block truncate text-xs text-slate-500">
                {nombreDeTipo(m.proximo.tipo)}: {m.proximo.titulo}
              </span>
            </>
          ) : (
            <span className="text-xs text-slate-400">Nada pendiente</span>
          )}
        </span>
        <ChevronRight size={16} aria-hidden className="text-slate-400" />
      </button>
    </li>
  );
}

const FILTROS = [
  ["ATRASADOS", "Se les pasó"],
  ["SEMANA", "Próximos 7 días"],
  ["MES", "Próximos 30 días"],
] as const;

function ParaAvisar({
  token,
  organizationId,
  branchId,
  onAbrir,
  onAviso,
}: Sesion & Lista) {
  const [filtro, setFiltro] = useEnPantalla<FiltroDeProximos>(
    "mascotas.filtro",
    "SEMANA",
  );
  const [pagina, setPagina] = useEnPantalla("mascotas.paginaAvisar", 1);
  const [leida, setLeida] = useRecordado<
    PaginaDeProximos & { filtro: FiltroDeProximos }
  >("mascotas.proximos");
  const { fallo, setFallo, intento, reintentar } = useReintento();
  const [avisando, setAvisando] = useState<RenglonDeProximos>();
  const [turnoPara, setTurnoPara] = useState<RenglonDeProximos>();
  const { enviando, unaVez } = useUnaVez();
  const pedido = useRef(0);

  const leer = useCallback(async () => {
    const turno = ++pedido.current;
    const respuesta = await getProximos(token, organizationId, filtro, pagina);
    if (pedido.current !== turno) return;
    const otra = paginaALaQueIr(pagina, respuesta.total, respuesta.porPagina);
    if (otra) return setPagina(otra);
    setFallo(false);
    setLeida({ ...respuesta, filtro });
  }, [token, organizationId, filtro, pagina, setLeida, setPagina, setFallo]);
  useEffect(() => {
    const turno = pedido;
    let vigente = true;
    void leer().catch(() => vigente && setFallo(true));
    return () => {
      vigente = false;
      turno.current++;
    };
  }, [leer, intento, setFallo]);

  const listo = async (mensaje: string) => {
    await leer().catch(() => undefined);
    setAvisando(undefined);
    setTurnoPara(undefined);
    onAviso(mensaje);
  };
  const yaEsta = (r: RenglonDeProximos) =>
    void unaVez(async () => {
      try {
        await marcarProxima(
          token,
          organizationId,
          r.mascota.id,
          r.proximo.atencionId,
          r.proximo.fecha,
          "proxima-lista",
        );
        await listo("Listo: no se avisa más por esa fecha.");
      } catch (causa) {
        onAviso(causa instanceof Error ? causa.message : "No se pudo guardar.");
      }
    });

  const total = leida?.total ?? 0;
  return (
    <section className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-3">
        <div
          role="tablist"
          aria-label="Cuándo les toca"
          className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1"
        >
          {FILTROS.map(([valor, texto]) => (
            <button
              key={valor}
              type="button"
              role="tab"
              aria-selected={filtro === valor}
              onClick={() => {
                setFiltro(valor);
                setPagina(1);
              }}
              className={`flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 max-sm:px-2 ${filtro === valor ? "bg-white text-teal-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
            >
              <span className="text-sm font-medium">{texto}</span>
              <span className="min-w-6 rounded bg-slate-200/70 px-1.5 text-center text-xs text-slate-600">
                {leida ? leida.cuenta[valor] : "\u00a0"}
              </span>
            </button>
          ))}
        </div>
      </div>
      {fallo && leida ? <SinActualizar onReintentar={reintentar} /> : null}
      {leida?.items.length ? (
        <ul className="flex-1 divide-y divide-slate-100">
          {leida.items.map((r) => (
            <RenglonParaAvisar
              key={r.proximo.atencionId}
              renglon={r}
              puedeCambiar={leida.puedeCambiar}
              ocupado={enviando}
              onAbrir={() => onAbrir(r.mascota.id)}
              onAvisar={() => setAvisando(r)}
              onYaEsta={() => yaEsta(r)}
              {...(branchId ? { onTurno: () => setTurnoPara(r) } : {})}
            />
          ))}
        </ul>
      ) : (
        <Vacio>
          {leida ? (
            leida.filtro === "ATRASADOS" ? (
              "A ninguna se le pasó una vacuna, un antiparasitario ni un control."
            ) : (
              "A ninguna le toca nada en esos días. Aparecen acá cuando cargás la próxima fecha en una atención."
            )
          ) : fallo ? (
            <SinRespuesta onReintentar={reintentar} />
          ) : (
            <span className="aparece-si-tarda">Cargando…</span>
          )}
        </Vacio>
      )}
      <Pagination
        integrated
        total={total}
        currentPage={leida?.pagina ?? 1}
        totalPages={Math.max(1, Math.ceil(total / (leida?.porPagina ?? 20)))}
        pageSize={leida?.porPagina ?? 20}
        noun={total === 1 ? "aviso" : "avisos"}
        label="Páginas de avisos"
        onChange={setPagina}
        sinDatos={!leida}
      />
      {avisando ? (
        <AvisarDueno
          dueno={avisando.mascota.dueno}
          mensaje={avisando.mensaje}
          {...(avisando.mensajeDeTodo
            ? {
                todoJunto: {
                  mensaje: avisando.mensajeDeTodo,
                  detalle: avisando.tambien
                    .map(
                      (t) =>
                        `${t.mascota.name}, ${nombreDeTipo(t.proximo.tipo).toLocaleLowerCase("es")} (${cuandoLeToca(t.proximo).texto.toLocaleLowerCase("es")})`,
                    )
                    .join("; "),
                },
              }
            : {})}
          onCerrar={() => setAvisando(undefined)}
          onAbierto={async (todo) => {
            for (const aviso of [avisando, ...(todo ? avisando.tambien : [])])
              await marcarProxima(
                token,
                organizationId,
                aviso.mascota.id,
                aviso.proximo.atencionId,
                aviso.proximo.fecha,
                "avisada",
              );
            await listo("Aviso anotado.");
          }}
        />
      ) : null}
      {turnoPara && branchId ? (
        <EditorDeTurno
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          mascota={turnoPara.mascota}
          fecha={turnoPara.proximo.fecha}
          tipo={turnoPara.proximo.tipo}
          motivo={turnoPara.proximo.titulo}
          onCerrar={() => setTurnoPara(undefined)}
          onGuardado={listo}
        />
      ) : null}
    </section>
  );
}

export function RenglonParaAvisar({
  renglon: { mascota, proximo, turno },
  puedeCambiar,
  ocupado,
  onAbrir,
  onAvisar,
  onYaEsta,
  onTurno,
}: {
  renglon: RenglonDeProximos;
  puedeCambiar: boolean;
  ocupado: boolean;
  onAbrir: () => void;
  onAvisar: () => void;
  onYaEsta: () => void;
  onTurno?: () => void;
}) {
  const toca = cuandoLeToca(proximo);
  const Icono = ICONO_DE_TIPO[proximo.tipo];
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535"
      >
        <Icono size={18} />
      </span>
      <div className="min-w-0 flex-1 basis-52">
        <button
          type="button"
          onClick={onAbrir}
          className="block max-w-full truncate text-left hover:underline"
        >
          <span className="text-sm font-semibold text-slate-900">
            {mascota.name}
          </span>
        </button>
        <p className="truncate text-xs text-slate-500">
          {nombreDeTipo(proximo.tipo)}: {proximo.titulo}
        </p>
      </div>
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate text-sm text-slate-800">{mascota.dueno.name}</p>
        <p className="truncate text-xs text-slate-500">
          {mascota.dueno.phone ?? "Sin teléfono"}
        </p>
      </div>
      <div className="flex-1 basis-36">
        <span
          className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${TONOS[toca.tono]}`}
        >
          {toca.texto}
        </span>
        <p
          className={`mt-0.5 text-xs ${proximo.avisadaEn ? "text-emerald-700" : "text-slate-400"}`}
        >
          {proximo.avisadaEn
            ? `Avisado el ${new Date(proximo.avisadaEn).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", timeZone: "America/Argentina/Buenos_Aires" })}`
            : "Sin avisar"}
        </p>
        {turno ? (
          <p className="mt-0.5 text-xs font-medium text-teal-700">
            {textoDeTurno(turno)}
          </p>
        ) : null}
      </div>
      {puedeCambiar ? (
        <div className="flex flex-wrap gap-2">
          <Boton
            variante="suave"
            icono={<MessageCircle size={15} />}
            onClick={onAvisar}
          >
            Avisar
          </Boton>
          {onTurno && !turno ? (
            <Boton icono={<CalendarPlus size={15} />} onClick={onTurno}>
              Dar turno
            </Boton>
          ) : null}
          <Boton
            icono={<Check size={15} />}
            ayuda="Ya se hizo o no va: no se avisa más por esta fecha."
            disabled={ocupado}
            onClick={onYaEsta}
          >
            Ya está
          </Boton>
        </div>
      ) : null}
    </li>
  );
}

export function SinActualizar({ onReintentar }: { onReintentar: () => void }) {
  return (
    <p
      role="alert"
      className="flex flex-wrap items-center gap-2 bg-amber-50 px-4 py-2 text-sm text-amber-800"
    >
      No se pudo actualizar: esto es lo último que se leyó.
      <button
        type="button"
        onClick={onReintentar}
        className="font-semibold underline"
      >
        Reintentar
      </button>
    </p>
  );
}

export function Vacio({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid flex-1 place-items-center p-10 text-center text-sm text-slate-500">
      <div className="max-w-md">{children}</div>
    </div>
  );
}
