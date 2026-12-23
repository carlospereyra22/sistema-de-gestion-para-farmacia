import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Coins, Gamepad2, Gift, Star, Ticket } from "lucide-react";

import type { ContextoCatalogo } from "./catalogo";
import {
  getJuegos,
  getMisPremios,
  type JuegoPublico,
  type Juegos,
  type Jugada,
} from "./lib/api";
import {
  etiquetaCorta,
  gajosDeRuleta,
  jugadasQueQuedan,
  textoProbabilidad,
  textoPuntos,
  textoTickets,
} from "./lib/juegos";
import { IconoDePremio, Mesa, type Partida } from "./mesa-de-juego";
import { claveDeRecuerdo, recordado, recordar } from "./lib/recuerdo";
import "./juegos.css";

const fecha = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("es-AR", {
        timeZone: "America/Argentina/Buenos_Aires",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(new Date(iso))
    : "";

const pesos = (minor: string) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(Number(minor) / 100);

/** Juegos del catálogo (SISTEMA-132): el cliente juega con tickets o puntos. */
export function CatalogoPublicoJuegos({
  contexto,
}: {
  contexto: ContextoCatalogo;
}) {
  const { slug } = contexto;
  const conSesion = Boolean(contexto.portada.user);
  const { pathname } = useLocation();
  // Al volver se ve enseguida lo de la última vez (SISTEMA-133).
  const clave = claveDeRecuerdo(slug, contexto.portada.user?.email, "juegos");
  const [datos, setDatos] = useState<Juegos | undefined>(
    () => recordado<{ datos: Juegos }>(clave)?.datos,
  );
  const [premios, setPremios] = useState<Jugada[]>(
    () => recordado<{ premios: Jugada[] }>(clave)?.premios ?? [],
  );
  const [falla, setFalla] = useState("");
  const [partida, setPartida] = useState<Partida>();
  const cargar = useCallback(async () => {
    try {
      const juegos = await getJuegos(slug);
      const misPremios = conSesion ? await getMisPremios(slug) : [];
      recordar(clave, { datos: juegos, premios: misPremios });
      setDatos(juegos);
      setPremios(misPremios);
    } catch (causa) {
      setFalla(causa instanceof Error ? causa.message : String(causa));
    }
  }, [slug, conSesion, clave]);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const paraCanjear = premios.filter((p) => p.estado === "PENDIENTE").length;
  const enPremios = pathname.endsWith("/juegos/premios");
  if (falla)
    return (
      <p className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">
        {falla}
      </p>
    );
  if (!datos)
    return (
      <div className="min-h-dvh">
        <div className="h-64 animate-pulse rounded-3xl bg-white shadow-sm" />
      </div>
    );

  return (
    <div className="flex flex-col gap-6">
      <section className="juego-escenario relative overflow-hidden rounded-3xl p-5 text-white shadow-lg sm:p-8">
        <Destellos />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-amber-300">
              Jugá y ganá
            </p>
            <h1 className="mt-1 text-3xl font-black leading-tight sm:text-4xl">
              Juegos
            </h1>
            <p className="mt-2 max-w-xl text-sm text-white/85 sm:text-base">
              {datos.ticketsActivos && datos.ticketCadaMinor
                ? `Ganás un ticket cada ${pesos(datos.ticketCadaMinor)} de compra, en el local o en el catálogo. Usalos para jugar y llevarte premios.`
                : "Jugá con tus tickets o tus puntos y llevate premios."}
            </p>
          </div>
          {conSesion ? (
            <div className="grid grid-cols-2 gap-3 sm:flex">
              <Saldo
                icono={<Ticket size={20} />}
                titulo="Tus tickets"
                valor={datos.tickets ?? 0}
              />
              {datos.puntos !== null ? (
                <Saldo
                  icono={<Coins size={20} />}
                  titulo="Tus puntos"
                  valor={datos.puntos}
                />
              ) : null}
            </div>
          ) : (
            <Link
              to={`/${slug}/ingresar`}
              className="inline-flex h-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 px-6 text-base font-black text-amber-950 shadow-[0_5px_0_#b45309]"
            >
              Ingresá para jugar
            </Link>
          )}
        </div>
      </section>

      {/* Dos apartados: los juegos y los premios ganados (pedido del usuario). */}
      {conSesion ? (
        <nav
          aria-label="Apartados de juegos"
          className="flex gap-2 rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-slate-200 sm:w-fit"
        >
          <Pestana to={`/${slug}/juegos`} end icono={<Gamepad2 size={18} />}>
            Juegos
          </Pestana>
          <Pestana to={`/${slug}/juegos/premios`} icono={<Gift size={18} />}>
            Mis premios
            {paraCanjear > 0 ? (
              <span className="ml-1 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-black text-amber-950">
                {paraCanjear}
              </span>
            ) : null}
          </Pestana>
        </nav>
      ) : null}

      {enPremios && conSesion ? (
        <MisPremios premios={premios} />
      ) : datos.juegos.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-600 shadow-sm">
          Por ahora no hay juegos.
        </p>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {datos.juegos.map((juego) => (
            <TarjetaDeJuego
              key={juego.id}
              juego={juego}
              datos={datos}
              conSesion={conSesion}
              onJugar={(pago) => setPartida({ juego, pago })}
            />
          ))}
        </ul>
      )}

      {partida ? (
        <Mesa
          slug={slug}
          partida={partida}
          onCerrar={() => {
            setPartida(undefined);
            void cargar();
          }}
        />
      ) : null}
    </div>
  );
}

function Pestana({
  to,
  end,
  icono,
  children,
}: {
  to: string;
  end?: boolean;
  icono: ReactNode;
  children: ReactNode;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `inline-flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 text-sm font-bold sm:px-5 transition-colors sm:flex-none ${isActive ? "bg-teal-700 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"}`
      }
    >
      {icono}
      {children}
    </NavLink>
  );
}

/** Estrellitas de fondo del encabezado. */
function Destellos() {
  return (
    <div
      className="pointer-events-none absolute inset-0 text-amber-200/40"
      aria-hidden
    >
      <Star
        size={14}
        fill="currentColor"
        className="absolute right-[6%] top-[10%]"
      />
      <Star
        size={10}
        fill="currentColor"
        className="absolute right-[24%] top-[6%]"
      />
      <Star
        size={18}
        fill="currentColor"
        className="absolute right-[12%] top-[14%]"
      />
      <Star
        size={12}
        fill="currentColor"
        className="absolute right-[30%] bottom-[12%]"
      />
      <Star
        size={9}
        fill="currentColor"
        className="absolute right-[4%] bottom-[18%]"
      />
    </div>
  );
}

function Saldo({
  icono,
  titulo,
  valor,
}: {
  icono: ReactNode;
  titulo: string;
  valor: number;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/15 backdrop-blur">
      <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-amber-950">
        {icono}
      </span>
      <div>
        <p className="text-xs font-medium text-white/75">{titulo}</p>
        <p className="text-2xl font-black tabular-nums leading-none">
          {valor.toLocaleString("es-AR")}
        </p>
      </div>
    </div>
  );
}

/** Dibujo chico de cada juego para su tarjeta. */
function Ilustracion({ juego }: { juego: JuegoPublico }) {
  if (juego.tipo === "RULETA") {
    const gajos = gajosDeRuleta(juego.premios);
    const punto = (g: number) => {
      const rad = ((g - 90) * Math.PI) / 180;
      return `${60 + 50 * Math.cos(rad)} ${60 + 50 * Math.sin(rad)}`;
    };
    return (
      <svg
        viewBox="0 0 120 120"
        className="h-28 drop-shadow-[0_8px_14px_rgb(0_0_0/0.4)]"
        aria-hidden
      >
        <circle cx={60} cy={60} r={58} fill="#f59e0b" />
        <circle cx={60} cy={60} r={54} fill="#1e293b" />
        <g transform="rotate(-18 60 60)">
          {gajos.map((g) => (
            <path
              key={g.id}
              d={`M60 60 L${punto(g.desde)} A50 50 0 ${g.hasta - g.desde > 180 ? 1 : 0} 1 ${punto(g.hasta)} Z`}
              fill={g.color}
              stroke="#fbbf24"
              strokeWidth={1.5}
            />
          ))}
        </g>
        <circle
          cx={60}
          cy={60}
          r={11}
          fill="#fbbf24"
          stroke="#fff"
          strokeWidth={3}
        />
        <path d="M53 1 h14 l-7 14 z" fill="#fde68a" />
      </svg>
    );
  }
  if (juego.tipo === "GACHAPON")
    return (
      <svg
        viewBox="0 0 100 130"
        className="h-32 drop-shadow-[0_8px_14px_rgb(0_0_0/0.4)]"
        aria-hidden
      >
        <rect x={38} y={4} width={24} height={9} rx={3} fill="#f59e0b" />
        <circle cx={50} cy={46} r={36} fill="#f59e0b" />
        <circle cx={50} cy={46} r={32} fill="#1e293b" />
        {[
          [36, 58, "#f43f5e"],
          [52, 62, "#22c55e"],
          [66, 54, "#3b82f6"],
          [42, 42, "#f59e0b"],
          [60, 38, "#a855f7"],
          [50, 26, "#ec4899"],
          [30, 30, "#14b8a6"],
        ].map(([x, y, c], i) => (
          <circle key={i} cx={x} cy={y} r={8} fill={String(c)} />
        ))}
        <circle cx={40} cy={34} r={18} fill="#fff" fillOpacity={0.12} />
        <path
          d="M22 80 h56 l5 44 h-66 z"
          style={{ fill: "var(--color-degrade-2)" }}
        />
        <rect x={18} y={76} width={64} height={7} rx={3} fill="#f59e0b" />
        <circle cx={38} cy={104} r={9} fill="#fbbf24" />
        <rect x={36} y={96} width={4} height={16} rx={2} fill="#b45309" />
        <rect x={54} y={98} width={18} height={14} rx={4} fill="#0f172a" />
      </svg>
    );
  if (juego.tipo === "HUEVO")
    return (
      <svg
        viewBox="0 0 120 130"
        className="h-32 drop-shadow-[0_8px_14px_rgb(0_0_0/0.4)]"
        aria-hidden
      >
        <ellipse cx={60} cy={118} rx={46} ry={9} fill="#92400e" />
        <path
          d="M60 10 C86 10 102 52 102 82 C102 108 84 120 60 120 C36 120 18 108 18 82 C18 52 34 10 60 10 Z"
          style={{ fill: "var(--color-degrade-2)" }}
        />
        {[
          [42, 46, 7],
          [78, 40, 5],
          [84, 86, 8],
          [40, 96, 6],
        ].map(([x, y, r], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={r}
            fill="#fde68a"
            fillOpacity={0.85}
          />
        ))}
        <path
          d="M40 64 l8 6 l-3 8 l9 4"
          fill="none"
          stroke="#1e1b4b"
          strokeWidth={2.5}
          strokeLinecap="round"
          opacity={0.7}
        />
        <ellipse
          cx={46}
          cy={32}
          rx={10}
          ry={14}
          fill="#fff"
          fillOpacity={0.25}
        />
      </svg>
    );
  if (juego.tipo === "RASPADITA")
    return (
      <div className="relative h-24 w-40 -rotate-6 rounded-2xl bg-gradient-to-br from-amber-300 to-amber-500 p-1 shadow-[0_10px_18px_rgb(0_0_0/0.4)]">
        <div className="flex h-full flex-col rounded-xl bg-gradient-to-br from-degrade-1 to-degrade-3 p-2">
          <p className="text-[11px] font-black italic leading-none text-white">
            RASPÁ Y GANÁ
          </p>
          <div className="relative mt-1.5 flex-1 overflow-hidden rounded-lg bg-gradient-to-br from-slate-300 via-slate-100 to-slate-400">
            <span className="raspadita-brillo absolute inset-0" />
          </div>
        </div>
      </div>
    );
  return (
    <div className="flex items-end gap-2" aria-hidden>
      {[
        "var(--color-degrade-1)",
        "var(--color-degrade-2)",
        "var(--color-degrade-3)",
      ].map((color, i) => (
        <svg
          key={i}
          viewBox="0 0 40 44"
          className={`caja-flota ${i === 1 ? "h-24" : "h-16"}`}
        >
          <rect x={5} y={18} width={30} height={24} rx={3} fill={color} />
          <rect x={3} y={12} width={34} height={8} rx={2} fill={color} />
          <rect x={17} y={12} width={6} height={30} fill="#fbbf24" />
          <path
            d="M20 12 C14 3 7 6 11 11 Z M20 12 C26 3 33 6 29 11 Z"
            fill="#fbbf24"
          />
        </svg>
      ))}
    </div>
  );
}

function TarjetaDeJuego({
  juego,
  datos,
  conSesion,
  onJugar,
}: {
  juego: JuegoPublico;
  datos: Juegos;
  conSesion: boolean;
  onJugar: (pago: "TICKETS" | "PUNTOS") => void;
}) {
  const quedan = jugadasQueQuedan(juego);
  const agotado = quedan === 0;
  const alcanzanTickets =
    juego.costoTickets !== null && (datos.tickets ?? 0) >= juego.costoTickets;
  const alcanzanPuntos =
    juego.costoPuntos !== null && (datos.puntos ?? 0) >= juego.costoPuntos;
  return (
    <li className="group flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-lg">
      <div className="juego-escenario relative grid h-40 place-items-center overflow-hidden">
        <Destellos />
        <div className="relative transition-transform duration-300 group-hover:scale-105">
          <Ilustracion juego={juego} />
        </div>
        {quedan !== null ? (
          <span className="absolute right-3 top-3 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold text-white ring-1 ring-white/20 backdrop-blur">
            {agotado
              ? "Volvé mañana"
              : `${quedan} jugada${quedan === 1 ? "" : "s"} hoy`}
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div>
          <h2 className="text-xl font-black">{juego.nombre}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {juego.descripcion ||
              {
                RULETA: "Girá la ruleta y mirá dónde frena.",
                RASPADITA: "Raspá la tarjeta para descubrir tu premio.",
                CAJAS: "Elegí una de las tres cajas y abrila.",
                GACHAPON: "Girá la manija y mirá qué pelotita sale.",
                HUEVO: "Tocalo hasta que se rompa y descubrí el premio.",
              }[juego.tipo]}
          </p>
        </div>
        {/* Los premios a la vista; el detalle con probabilidades, abajo. */}
        <ul className="flex flex-wrap gap-1.5">
          {juego.premios
            .filter((p) => p.tipo !== "NADA")
            .map((p) => (
              <li
                key={p.id}
                className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-200"
              >
                <IconoDePremio tipo={p.tipo} size={13} />
                {etiquetaCorta(p)}
              </li>
            ))}
        </ul>
        <details className="rounded-2xl bg-slate-50 px-3 py-2 text-sm text-slate-600">
          <summary className="cursor-pointer font-semibold text-teal-700">
            Premios y probabilidades
          </summary>
          <ul className="mt-2 space-y-1.5 pb-1">
            {juego.premios.map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-teal-700 ring-1 ring-slate-200">
                  <IconoDePremio tipo={p.tipo} size={13} />
                </span>
                <span className="min-w-0 flex-1">
                  {p.nombre}
                  {p.descripcion ? (
                    <span className="block text-xs text-slate-500">
                      {p.descripcion}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-slate-500">
                  {textoProbabilidad(p.probabilidadBps)}
                </span>
              </li>
            ))}
          </ul>
        </details>
        <div className="mt-auto flex flex-col gap-2">
          {juego.costoTickets !== null ? (
            <button
              type="button"
              disabled={!conSesion || agotado || !alcanzanTickets}
              onClick={() => onJugar("TICKETS")}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 px-4 text-base font-black text-amber-950 shadow-[0_4px_0_#b45309] transition-transform active:translate-y-0.5 active:shadow-[0_2px_0_#b45309] disabled:cursor-not-allowed disabled:from-slate-200 disabled:to-slate-300 disabled:text-slate-500 disabled:shadow-none"
            >
              <Ticket size={18} aria-hidden /> Jugar con{" "}
              {textoTickets(juego.costoTickets)}
            </button>
          ) : null}
          {juego.costoPuntos !== null ? (
            <button
              type="button"
              disabled={!conSesion || agotado || !alcanzanPuntos}
              onClick={() => onJugar("PUNTOS")}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border-2 border-teal-700 px-4 text-base font-bold text-teal-800 hover:bg-teal-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400"
            >
              <Coins size={18} aria-hidden /> Jugar con{" "}
              {textoPuntos(juego.costoPuntos)}
            </button>
          ) : null}
          {conSesion &&
          !agotado &&
          !alcanzanTickets &&
          !alcanzanPuntos &&
          juego.costoTickets !== null ? (
            <p className="text-center text-xs text-slate-500">
              Te faltan tickets: los ganás con tus compras.
            </p>
          ) : null}
        </div>
      </div>
    </li>
  );
}

const ESTADO: Record<Jugada["estado"], { texto: string; clase: string }> = {
  PENDIENTE: { texto: "Para canjear", clase: "bg-teal-50 text-teal-800" },
  CANJEADO: { texto: "Canjeado", clase: "bg-slate-100 text-slate-600" },
  ACREDITADO: { texto: "Acreditado", clase: "bg-emerald-50 text-emerald-800" },
  VENCIDO: { texto: "Vencido", clase: "bg-rose-50 text-rose-700" },
  SIN_PREMIO: { texto: "Sin premio", clase: "bg-slate-100 text-slate-500" },
};

function MisPremios({ premios }: { premios: Jugada[] }) {
  // Los que hay que canjear, primero.
  const conPremio = premios
    .filter((p) => p.premioTipo !== "NADA")
    .sort(
      (a, b) =>
        Number(b.estado === "PENDIENTE") - Number(a.estado === "PENDIENTE"),
    );
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="flex items-center gap-2 text-xl font-black">
        <Gift size={22} className="text-teal-700" aria-hidden /> Mis premios
      </h2>
      {conPremio.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">
          Todavía no ganaste premios. ¡Probá suerte!
        </p>
      ) : (
        <ul className="mt-4 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {conPremio.map((p) => (
            <li
              key={p.id}
              className="flex items-center gap-3 rounded-2xl border border-slate-200 p-3"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-200 to-amber-400 text-amber-900">
                <IconoDePremio tipo={p.premioTipo} size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{p.premio}</p>
                {p.premioDescripcion ? (
                  <p className="text-xs text-slate-600">
                    {p.premioDescripcion}
                  </p>
                ) : null}
                <p className="text-xs text-slate-500">
                  {p.juego} · {fecha(p.createdAt)}
                  {p.estado === "PENDIENTE" && p.venceEn
                    ? ` · vence el ${fecha(p.venceEn)}`
                    : ""}
                </p>
                {p.codigo && p.estado === "PENDIENTE" ? (
                  <p className="mt-0.5 font-mono text-base font-black tracking-wider">
                    {p.codigo}
                  </p>
                ) : null}
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${ESTADO[p.estado].clase}`}
              >
                {ESTADO[p.estado].texto}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
