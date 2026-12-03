import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as EventoPuntero,
  type ReactNode,
} from "react";
import {
  BadgeDollarSign,
  Check,
  Coins,
  Copy,
  Gift,
  Percent,
  RotateCcw,
  Sparkles,
  Star,
  Ticket,
  Truck,
  X,
} from "lucide-react";

import "./juegos.css";
import {
  jugar,
  type JuegoPublico,
  type Jugada,
  type ResultadoDeJugada,
  type TipoDePremio,
} from "./lib/api";
import {
  etiquetaCorta,
  gajosDeRuleta,
  giroHacia,
  textoPuntos,
  textoTickets,
} from "./lib/juegos";

const sinMovimiento = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const fecha = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("es-AR", {
        timeZone: "America/Argentina/Buenos_Aires",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(new Date(iso))
    : "";

/** Ícono de cada tipo de premio. */
export function IconoDePremio({
  tipo,
  size = 22,
}: {
  tipo: TipoDePremio;
  size?: number;
}) {
  const Icono = {
    DESCUENTO_PORCENTAJE: Percent,
    DESCUENTO_MONTO: BadgeDollarSign,
    ENVIO_GRATIS: Truck,
    REGALO: Gift,
    PUNTOS: Coins,
    TICKETS: Ticket,
    NADA: RotateCcw,
  }[tipo];
  return <Icono size={size} aria-hidden />;
}

export type Partida = { juego: JuegoPublico; pago: "TICKETS" | "PUNTOS" };

/**
 * La partida, en un escenario de feria. El premio lo sortea la API y la
 * animación lo muestra. Un mismo intento usa siempre el mismo `requestId`:
 * reintentar no cobra dos veces.
 */
export function Mesa({
  slug,
  partida,
  onCerrar,
}: {
  slug: string;
  partida: Partida;
  onCerrar: () => void;
}) {
  const requestId = useRef(crypto.randomUUID());
  const [resultado, setResultado] = useState<ResultadoDeJugada>();
  const [mostrar, setMostrar] = useState(false);
  const [falla, setFalla] = useState("");
  const [jugando, setJugando] = useState(false);
  const pedir = async () => {
    if (jugando) return undefined;
    if (resultado) return resultado;
    setJugando(true);
    setFalla("");
    try {
      const r = await jugar(slug, partida.juego.id, {
        requestId: requestId.current,
        pago: partida.pago,
      });
      setResultado(r);
      return r;
    } catch (causa) {
      setFalla(causa instanceof Error ? causa.message : String(causa));
      return undefined;
    } finally {
      setJugando(false);
    }
  };
  const { juego } = partida;
  const ocupado = jugando || (Boolean(resultado) && !mostrar);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={juego.nombre}
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/70 p-3 backdrop-blur-sm sm:p-4"
    >
      <div className="juego-escenario relative w-full max-w-md overflow-hidden rounded-[28px] p-5 text-white shadow-2xl ring-1 ring-white/10 sm:p-6">
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">
              {
                {
                  RULETA: "Ruleta",
                  RASPADITA: "Raspadita",
                  CAJAS: "Caja sorpresa",
                  GACHAPON: "Máquina de pelotitas",
                  HUEVO: "Huevo sorpresa",
                }[juego.tipo]
              }
            </p>
            <h2 className="text-2xl font-extrabold leading-tight">
              {juego.nombre}
            </h2>
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ring-1 ring-white/15">
              {partida.pago === "TICKETS" ? (
                <Ticket size={14} aria-hidden />
              ) : (
                <Coins size={14} aria-hidden />
              )}
              {partida.pago === "TICKETS"
                ? textoTickets(juego.costoTickets ?? 1)
                : textoPuntos(juego.costoPuntos ?? 0)}
            </span>
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onCerrar}
            disabled={ocupado}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-40"
          >
            <X size={20} />
          </button>
        </div>

        <div className="relative z-10 mt-5">
          {/* El resultado ocupa el lugar del juego: nada queda encimado. */}
          {resultado && mostrar ? (
            <Resultado jugada={resultado.jugada} onCerrar={onCerrar} />
          ) : juego.tipo === "GACHAPON" ? (
            <Gachapon
              juego={juego}
              pedir={pedir}
              resultado={resultado}
              onFin={() => setMostrar(true)}
            />
          ) : juego.tipo === "HUEVO" ? (
            <Huevo
              pedir={pedir}
              resultado={resultado}
              onFin={() => setMostrar(true)}
            />
          ) : juego.tipo === "RULETA" ? (
            <Ruleta
              juego={juego}
              pedir={pedir}
              onFin={() => setMostrar(true)}
            />
          ) : juego.tipo === "RASPADITA" ? (
            <Raspadita
              juego={juego}
              pedir={pedir}
              resultado={resultado}
              onFin={() => setMostrar(true)}
            />
          ) : (
            <Cajas
              pedir={pedir}
              resultado={resultado}
              onFin={() => setMostrar(true)}
            />
          )}
        </div>

        {falla ? (
          <p
            role="alert"
            className="relative z-10 mt-4 rounded-2xl bg-rose-500/15 p-3 text-sm text-rose-100 ring-1 ring-rose-400/40"
          >
            {falla}
          </p>
        ) : null}

        {resultado && mostrar && resultado.jugada.premioTipo !== "NADA" ? (
          <Confeti />
        ) : null}
      </div>
    </div>
  );
}

// --- Ruleta -----------------------------------------------------------------

function Ruleta({
  juego,
  pedir,
  onFin,
}: {
  juego: JuegoPublico;
  pedir: () => Promise<ResultadoDeJugada | undefined>;
  onFin: () => void;
}) {
  const gajos = useMemo(() => gajosDeRuleta(juego.premios), [juego.premios]);
  const [giro, setGiro] = useState(0);
  const [estado, setEstado] = useState<"quieta" | "girando" | "frenada">(
    "quieta",
  );
  const [ganador, setGanador] = useState<string | null>(null);
  const C = 170;
  const R = 138;
  const punto = (grados: number, radio = R) => {
    const rad = ((grados - 90) * Math.PI) / 180;
    return `${C + radio * Math.cos(rad)} ${C + radio * Math.sin(rad)}`;
  };
  // Frena, se ilumina el gajo ganador y un momento después, el resultado.
  const terminar = () => {
    setEstado("frenada");
    window.setTimeout(onFin, sinMovimiento() ? 0 : 1200);
  };
  const girar = async () => {
    if (estado !== "quieta") return;
    const resultado = await pedir();
    if (!resultado) return;
    setGanador(resultado.premioId);
    setEstado("girando");
    setGiro(giroHacia(gajos, resultado.premioId, giro, 6));
    if (sinMovimiento()) terminar();
  };
  const gajoGanador = gajos.find((g) => g.id === ganador);
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative w-full max-w-[340px]">
        <svg
          viewBox="0 0 340 340"
          className={`w-full drop-shadow-[0_18px_30px_rgb(0_0_0/0.45)] ${estado === "girando" ? "ruleta-girando" : ""}`}
          aria-hidden
        >
          <defs>
            <radialGradient id="aro" cx="50%" cy="40%" r="60%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </radialGradient>
            <radialGradient id="brillo" cx="35%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#fff" stopOpacity="0.38" />
              <stop offset="45%" stopColor="#fff" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#000" stopOpacity="0.18" />
            </radialGradient>
            <linearGradient id="oro" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          {/* Aro con lamparitas. */}
          <circle cx={C} cy={C} r={166} fill="url(#oro)" />
          <circle cx={C} cy={C} r={160} fill="url(#aro)" />
          <g>
            {Array.from({ length: 24 }, (_, i) => {
              const rad = ((i * 15 - 90) * Math.PI) / 180;
              return (
                <circle
                  key={i}
                  className="ruleta-lampara"
                  cx={C + 151 * Math.cos(rad)}
                  cy={C + 151 * Math.sin(rad)}
                  r={4.2}
                />
              );
            })}
          </g>
          {/* La rueda que gira. */}
          <g
            style={{
              transform: `rotate(${giro}deg)`,
              transformOrigin: `${C}px ${C}px`,
              transition: sinMovimiento()
                ? "none"
                : "transform 5.2s cubic-bezier(.12,.72,.16,1)",
            }}
            onTransitionEnd={terminar}
          >
            {gajos.map((g) => (
              <path
                key={g.id}
                d={`M${C} ${C} L${punto(g.desde)} A${R} ${R} 0 ${g.hasta - g.desde > 180 ? 1 : 0} 1 ${punto(g.hasta)} Z`}
                fill={g.color}
              />
            ))}
            {gajoGanador && estado === "frenada" ? (
              <path
                className="ruleta-ganador"
                d={`M${C} ${C} L${punto(gajoGanador.desde)} A${R} ${R} 0 ${gajoGanador.hasta - gajoGanador.desde > 180 ? 1 : 0} 1 ${punto(gajoGanador.hasta)} Z`}
                fill="#fff"
              />
            ) : null}
            {gajos.map((g) => (
              <line
                key={`l${g.id}`}
                x1={C}
                y1={C}
                x2={C}
                y2={C - R}
                stroke="url(#oro)"
                strokeWidth={3}
                transform={`rotate(${g.desde} ${C} ${C})`}
              />
            ))}
            {gajos.map((g) => {
              const ancho = g.hasta - g.desde;
              if (ancho < 11) return null;
              return (
                <text
                  key={`t${g.id}`}
                  x={C + R - 14}
                  y={C}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fill="#fff"
                  fontSize={ancho >= 40 ? 17 : ancho >= 22 ? 14.5 : 12}
                  fontWeight={800}
                  stroke="rgb(0 0 0 / 0.35)"
                  strokeWidth={3}
                  paintOrder="stroke"
                  letterSpacing="0.01em"
                  transform={`rotate(${(g.desde + g.hasta) / 2 - 90} ${C} ${C})`}
                >
                  {g.etiqueta}
                </text>
              );
            })}
          </g>
          {/* Brillo fijo encima: la rueda parece de vidrio. */}
          <circle
            cx={C}
            cy={C}
            r={R}
            fill="url(#brillo)"
            pointerEvents="none"
          />
          <circle
            cx={C}
            cy={C}
            r={R}
            fill="none"
            stroke="url(#oro)"
            strokeWidth={4}
          />
          {/* Puntero. */}
          <g filter="drop-shadow(0 3px 3px rgb(0 0 0 / 0.5))">
            <path
              d={`M${C - 15} 6 h30 a4 4 0 0 1 3.4 6 L${C + 2.6} 42 a3 3 0 0 1 -5.2 0 L${C - 18.4} 12 a4 4 0 0 1 3.4 -6 z`}
              fill="url(#oro)"
            />
            <circle cx={C} cy={15} r={4.5} fill="#7c2d12" />
          </g>
        </svg>
        {/* El centro es el botón, como en las ruletas de verdad. */}
        <button
          type="button"
          onClick={() => void girar()}
          disabled={estado !== "quieta"}
          aria-label="Girar la ruleta"
          className="absolute left-1/2 top-1/2 grid size-[25%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-amber-300 bg-gradient-to-br from-degrade-1 via-degrade-2 to-degrade-3 text-sm font-black tracking-wider text-white shadow-[0_6px_18px_rgb(0_0_0/0.45),inset_0_2px_6px_rgb(255_255_255/0.35)] transition-transform enabled:hover:scale-105 enabled:active:scale-95"
        >
          {estado === "quieta" ? (
            "GIRAR"
          ) : (
            <Star size={22} className="text-amber-200" fill="currentColor" />
          )}
        </button>
      </div>
      {estado === "quieta" ? (
        <button
          type="button"
          onClick={() => void girar()}
          className="inline-flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 py-3.5 text-lg font-black text-amber-950 shadow-[0_6px_0_#b45309] transition-transform active:translate-y-1 active:shadow-[0_2px_0_#b45309]"
        >
          ¡Girá la ruleta!
        </button>
      ) : (
        <p className="h-13 py-3.5 text-center text-base font-semibold text-white/80">
          {estado === "girando" ? "Girando…" : "¡Frenó!"}
        </p>
      )}
    </div>
  );
}

// --- Raspadita --------------------------------------------------------------

function Raspadita({
  juego,
  pedir,
  resultado,
  onFin,
}: {
  juego: JuegoPublico;
  pedir: () => Promise<ResultadoDeJugada | undefined>;
  resultado?: ResultadoDeJugada;
  onFin: () => void;
}) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const raspando = useRef(false);
  const [listo, setListo] = useState(false);
  const [raspado, setRaspado] = useState(0);
  // La lámina plateada, con su dibujo, cuando ya hay premio debajo.
  useEffect(() => {
    const canvas = lienzo.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !resultado) return;
    const { width: w, height: h } = canvas;
    const plata = ctx.createLinearGradient(0, 0, w, h);
    plata.addColorStop(0, "#94a3b8");
    plata.addColorStop(0.35, "#e2e8f0");
    plata.addColorStop(0.55, "#f8fafc");
    plata.addColorStop(0.8, "#cbd5e1");
    plata.addColorStop(1, "#64748b");
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = plata;
    ctx.fillRect(0, 0, w, h);
    // Monedas y estrellitas en relieve.
    ctx.fillStyle = "rgb(100 116 139 / 0.28)";
    for (let y = 18; y < h; y += 36)
      for (let x = (y / 36) % 2 ? 30 : 10; x < w; x += 44) {
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    ctx.fillStyle = "#334155";
    ctx.font = "900 30px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("RASPÁ ACÁ", w / 2, h / 2 + 4);
    ctx.font = "600 15px Inter, sans-serif";
    ctx.fillStyle = "#475569";
    ctx.fillText("con el dedo o el mouse", w / 2, h / 2 + 30);
  }, [resultado]);
  // Se avisa una sola vez, aunque el dedo siga raspando.
  const avisado = useRef(false);
  const revelar = (espera: number) => {
    if (avisado.current) return;
    avisado.current = true;
    setListo(true);
    window.setTimeout(onFin, sinMovimiento() ? 0 : espera);
  };
  const raspar = (event: EventoPuntero<HTMLCanvasElement>) => {
    const canvas = lienzo.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !raspando.current || listo) return;
    const caja = canvas.getBoundingClientRect();
    const x = ((event.clientX - caja.left) / caja.width) * canvas.width;
    const y = ((event.clientY - caja.top) / caja.height) * canvas.height;
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(x, y, 24, 0, Math.PI * 2);
    ctx.fill();
    const pixeles = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let vacios = 0;
    for (let i = 3; i < pixeles.length; i += 64) if (pixeles[i] === 0) vacios++;
    const parte = vacios / (pixeles.length / 64);
    setRaspado(parte);
    // Con más de la mitad raspada, se ve el premio.
    if (parte > 0.5) revelar(700);
  };
  return (
    <div className="flex flex-col gap-4">
      {/* El billete: borde troquelado y cabecera de lotería. */}
      <div className="relative rounded-3xl bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 p-1.5 shadow-[0_14px_30px_rgb(0_0_0/0.45)]">
        <span className="absolute -left-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-[#0b1020]" />
        <span className="absolute -right-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-[#0b1020]" />
        <div className="rounded-[20px] bg-gradient-to-br from-degrade-1 via-degrade-2 to-degrade-3 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-black italic leading-none tracking-tight">
                RASPÁ Y GANÁ
              </p>
              <p className="mt-1 text-xs font-semibold text-white/80">
                {juego.premios.length} premios distintos
              </p>
            </div>
            <div className="flex gap-1 text-amber-300">
              <Star size={18} fill="currentColor" aria-hidden />
              <Star size={22} fill="currentColor" aria-hidden />
              <Star size={18} fill="currentColor" aria-hidden />
            </div>
          </div>
          <div className="relative mt-3 aspect-[3/2] w-full overflow-hidden rounded-2xl bg-white text-slate-900 ring-4 ring-white/30">
            {resultado ? (
              <div className="absolute inset-0 grid place-items-center p-4 text-center">
                <div>
                  <span className="mx-auto grid size-14 place-items-center rounded-full bg-amber-100 text-amber-600">
                    <IconoDePremio
                      tipo={resultado.jugada.premioTipo}
                      size={30}
                    />
                  </span>
                  <p className="mt-2 text-xl font-black leading-tight">
                    {resultado.jugada.premio}
                  </p>
                </div>
              </div>
            ) : null}
            {resultado ? (
              <canvas
                ref={lienzo}
                width={360}
                height={240}
                aria-label="Tarjeta para raspar"
                onPointerDown={(e) => {
                  raspando.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  raspar(e);
                }}
                onPointerMove={raspar}
                onPointerUp={() => (raspando.current = false)}
                className={`absolute inset-0 h-full w-full cursor-grab touch-none transition-opacity duration-500 ${listo ? "pointer-events-none opacity-0" : ""}`}
              />
            ) : (
              <button
                type="button"
                onClick={() => void pedir()}
                className="absolute inset-0 grid place-items-center bg-gradient-to-br from-slate-300 via-slate-100 to-slate-400 text-slate-700"
              >
                <span
                  className="raspadita-brillo absolute inset-0"
                  aria-hidden
                />
                <span className="relative flex flex-col items-center gap-2">
                  <Sparkles size={34} aria-hidden />
                  <span className="text-xl font-black">Tocá para empezar</span>
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
      {resultado && !listo ? (
        <div className="flex items-center gap-3">
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500 transition-[width]"
              style={{
                width: `${Math.min(100, Math.round((raspado / 0.5) * 100))}%`,
              }}
            />
          </div>
          <button
            type="button"
            onClick={() => revelar(0)}
            className="shrink-0 text-sm font-semibold text-amber-200 underline-offset-2 hover:underline"
          >
            Ver sin raspar
          </button>
        </div>
      ) : null}
    </div>
  );
}

// --- Cajas ------------------------------------------------------------------

const COLORES_DE_CAJA = [
  "var(--color-degrade-1)",
  "var(--color-degrade-2)",
  "var(--color-degrade-3)",
];

function CajaDeRegalo({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 120 120" className="w-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id="cinta" x1="0" x2="1">
          <stop offset="0" stopColor="#fcd34d" />
          <stop offset="0.5" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#d97706" />
        </linearGradient>
      </defs>
      <ellipse cx={60} cy={114} rx={42} ry={5} fill="rgb(0 0 0 / 0.35)" />
      {/* Cuerpo. */}
      <rect x={18} y={52} width={84} height={60} rx={6} fill={color} />
      <rect
        x={18}
        y={52}
        width={84}
        height={60}
        rx={6}
        fill="rgb(0 0 0 / 0.18)"
        style={{ mixBlendMode: "multiply" }}
      />
      <rect x={53} y={52} width={14} height={60} fill="url(#cinta)" />
      {/* Tapa con moño. */}
      <g className="caja-tapa">
        <rect x={12} y={38} width={96} height={18} rx={5} fill={color} />
        <rect
          x={12}
          y={38}
          width={96}
          height={6}
          rx={3}
          fill="rgb(255 255 255 / 0.25)"
        />
        <rect x={53} y={38} width={14} height={18} fill="url(#cinta)" />
        <path
          d="M60 38 C44 18 26 26 36 36 C40 40 52 39 60 38 Z"
          fill="url(#cinta)"
        />
        <path
          d="M60 38 C76 18 94 26 84 36 C80 40 68 39 60 38 Z"
          fill="url(#cinta)"
        />
        <circle cx={60} cy={37} r={6} fill="#f59e0b" />
      </g>
    </svg>
  );
}

function Cajas({
  pedir,
  resultado,
  onFin,
}: {
  pedir: () => Promise<ResultadoDeJugada | undefined>;
  resultado?: ResultadoDeJugada;
  onFin: () => void;
}) {
  const [elegida, setElegida] = useState<number>();
  const [abierta, setAbierta] = useState(false);
  const abrir = async (i: number) => {
    if (elegida !== undefined) return;
    setElegida(i);
    const r = await pedir();
    if (!r) {
      setElegida(undefined);
      return;
    }
    // Tiembla un momento, se abre y aparece el premio.
    window.setTimeout(
      () => {
        setAbierta(true);
        window.setTimeout(onFin, sinMovimiento() ? 0 : 1100);
      },
      sinMovimiento() ? 0 : 700,
    );
  };
  return (
    <div className="flex flex-col gap-4">
      <p className="text-center text-lg font-bold">
        {elegida === undefined
          ? "Elegí una caja"
          : abierta
            ? "¡Mirá lo que había!"
            : "Abriendo…"}
      </p>
      <div className="grid grid-cols-3 gap-2 px-1 pb-2 pt-6">
        {[0, 1, 2].map((i) => {
          const esta = elegida === i;
          const otra = elegida !== undefined && !esta;
          return (
            <button
              key={i}
              type="button"
              aria-label={`Caja ${i + 1}`}
              disabled={elegida !== undefined}
              onClick={() => void abrir(i)}
              className={`relative flex flex-col items-center transition-all duration-500 ${otra ? "scale-90 opacity-30 blur-[1px]" : ""} ${elegida === undefined ? "caja-flota hover:-translate-y-2" : ""}`}
            >
              {esta && abierta ? (
                <span
                  className="caja-rayos absolute -inset-6 -top-10 rounded-full"
                  aria-hidden
                />
              ) : null}
              <span
                className={`relative w-full ${esta && !abierta ? "caja-tiembla" : ""} ${esta && abierta ? "caja-abierta" : ""}`}
              >
                <CajaDeRegalo color={COLORES_DE_CAJA[i]!} />
                {esta && abierta && resultado ? (
                  <span className="juego-aparece absolute inset-x-0 top-0 flex flex-col items-center">
                    <span className="grid size-12 place-items-center rounded-full bg-amber-300 text-amber-900 shadow-[0_0_24px_#fbbf24]">
                      <IconoDePremio
                        tipo={resultado.jugada.premioTipo}
                        size={26}
                      />
                    </span>
                    <span className="mt-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-black text-slate-900 shadow">
                      {etiquetaCorta({
                        nombre: resultado.jugada.premio,
                        tipo: resultado.jugada.premioTipo,
                      })}
                    </span>
                  </span>
                ) : null}
              </span>
              <span className="mt-1 grid size-7 place-items-center rounded-full bg-white/15 text-sm font-bold">
                {i + 1}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// --- Máquina de pelotitas (gachapón) ----------------------------------------

const COLORES_DE_PELOTITA = [
  "#f43f5e",
  "#f59e0b",
  "#22c55e",
  "#3b82f6",
  "#a855f7",
  "#ec4899",
  "#14b8a6",
  "#eab308",
];

/** Dónde está cada pelotita dentro de la cúpula (fijo: no salta al renderizar). */
const PELOTITAS = [
  [112, 168],
  [146, 172],
  [180, 166],
  [96, 140],
  [130, 144],
  [164, 140],
  [198, 142],
  [114, 114],
  [150, 116],
  [186, 112],
  [132, 88],
  [168, 86],
  [104, 190],
  [196, 188],
] as const;

function Gachapon({
  juego,
  pedir,
  resultado,
  onFin,
}: {
  juego: JuegoPublico;
  pedir: () => Promise<ResultadoDeJugada | undefined>;
  resultado?: ResultadoDeJugada;
  onFin: () => void;
}) {
  const [fase, setFase] = useState<"quieta" | "gira" | "cae" | "abierta">(
    "quieta",
  );
  const lento = !sinMovimiento();
  const colorDelPremio = (id: string | null) => {
    const i = juego.premios.findIndex((p) => p.id === id);
    return (
      juego.premios[i]?.color ??
      COLORES_DE_PELOTITA[Math.max(0, i) % COLORES_DE_PELOTITA.length]!
    );
  };
  const tirar = async () => {
    if (fase !== "quieta") return;
    setFase("gira");
    const r = await pedir();
    if (!r) {
      setFase("quieta");
      return;
    }
    window.setTimeout(
      () => {
        setFase("cae");
        window.setTimeout(
          () => {
            setFase("abierta");
            window.setTimeout(onFin, lento ? 1400 : 0);
          },
          lento ? 1000 : 0,
        );
      },
      lento ? 1000 : 0,
    );
  };
  const color = colorDelPremio(resultado?.premioId ?? null);
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative w-full max-w-[300px]">
        <svg
          viewBox="0 0 300 380"
          className="w-full drop-shadow-[0_18px_30px_rgb(0_0_0/0.5)]"
          aria-hidden
        >
          <defs>
            <radialGradient id="vidrio" cx="38%" cy="30%" r="75%">
              <stop offset="0%" stopColor="#fff" stopOpacity="0.45" />
              <stop offset="35%" stopColor="#fff" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.18" />
            </radialGradient>
            <radialGradient id="pelotita" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#fff" stopOpacity="0.85" />
              <stop offset="45%" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="dorado" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <clipPath id="cupula">
              <circle cx={150} cy={135} r={92} />
            </clipPath>
          </defs>
          {/* Tapa de arriba. */}
          <rect
            x={118}
            y={22}
            width={64}
            height={22}
            rx={8}
            fill="url(#dorado)"
          />
          {/* Cúpula con pelotitas. */}
          <circle cx={150} cy={135} r={96} fill="url(#dorado)" />
          <circle cx={150} cy={135} r={92} fill="#0f172a" fillOpacity={0.55} />
          <g clipPath="url(#cupula)">
            <g className={fase === "gira" ? "gacha-sacude" : ""}>
              {PELOTITAS.map(([x, y], i) => (
                <g key={i}>
                  <circle
                    cx={x}
                    cy={y}
                    r={17}
                    fill={COLORES_DE_PELOTITA[i % COLORES_DE_PELOTITA.length]}
                  />
                  <path
                    d={`M${x - 17} ${y} a17 17 0 0 0 34 0 z`}
                    fill="#fff"
                    fillOpacity={0.85}
                  />
                  <circle cx={x} cy={y} r={17} fill="url(#pelotita)" />
                </g>
              ))}
            </g>
          </g>
          <circle cx={150} cy={135} r={92} fill="url(#vidrio)" />
          {/* Cuerpo de la máquina con los colores de la farmacia. */}
          <path
            d="M70 222 h160 l14 128 a10 10 0 0 1 -10 11 h-168 a10 10 0 0 1 -10 -11 z"
            style={{ fill: "var(--color-degrade-2)" }}
          />
          <path
            d="M70 222 h160 l3 26 h-166 z"
            style={{ fill: "var(--color-degrade-3)" }}
          />
          <rect
            x={64}
            y={214}
            width={172}
            height={16}
            rx={6}
            fill="url(#dorado)"
          />
          {/* Cartel. */}
          <rect
            x={104}
            y={252}
            width={92}
            height={22}
            rx={11}
            fill="#0f172a"
            fillOpacity={0.4}
          />
          <text
            x={150}
            y={267}
            textAnchor="middle"
            fill="#fde68a"
            fontSize={12}
            fontWeight={900}
            letterSpacing="0.12em"
          >
            PREMIOS
          </text>
          {/* Manija. */}
          <g
            className="gacha-manija"
            style={{
              transform: `rotate(${fase === "quieta" ? 0 : 360}deg)`,
              transformOrigin: "110px 306px",
            }}
          >
            <circle cx={110} cy={306} r={24} fill="url(#dorado)" />
            <circle cx={110} cy={306} r={17} fill="#fef3c7" />
            <rect
              x={104}
              y={284}
              width={12}
              height={44}
              rx={6}
              fill="#b45309"
            />
          </g>
          {/* Boca por donde sale la pelotita. */}
          <rect x={160} y={290} width={58} height={44} rx={12} fill="#0f172a" />
          <rect
            x={160}
            y={290}
            width={58}
            height={10}
            rx={5}
            fill="#000"
            fillOpacity={0.4}
          />
          {fase === "cae" || fase === "abierta" ? (
            <g
              className={`gacha-cae ${fase === "abierta" ? "gacha-abierta" : ""}`}
              style={{ transformOrigin: "189px 318px" }}
            >
              <path d="M171 318 a18 18 0 0 0 36 0 z" fill="#fff" />
              <g
                className="gacha-tapa"
                style={{ transformOrigin: "171px 318px" }}
              >
                <path d="M171 318 a18 18 0 0 1 36 0 z" fill={color} />
                <circle cx={189} cy={318} r={18} fill="url(#pelotita)" />
              </g>
            </g>
          ) : null}
        </svg>
        {fase === "abierta" && resultado ? (
          <span className="juego-aparece absolute -bottom-[2%] left-[63%] flex -translate-x-1/2 flex-col items-center">
            <span className="grid size-12 place-items-center rounded-full bg-amber-300 text-amber-900 shadow-[0_0_24px_#fbbf24]">
              <IconoDePremio tipo={resultado.jugada.premioTipo} size={26} />
            </span>
            <span className="mt-1 whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[11px] font-black text-slate-900 shadow">
              {etiquetaCorta({
                nombre: resultado.jugada.premio,
                tipo: resultado.jugada.premioTipo,
              })}
            </span>
          </span>
        ) : null}
      </div>
      {fase === "quieta" ? (
        <button
          type="button"
          onClick={() => void tirar()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 py-3.5 text-lg font-black text-amber-950 shadow-[0_6px_0_#b45309] transition-transform active:translate-y-1 active:shadow-[0_2px_0_#b45309]"
        >
          ¡Girá la manija!
        </button>
      ) : (
        <p className="py-3.5 text-center text-base font-semibold text-white/80">
          {fase === "gira"
            ? "Girando la manija…"
            : fase === "cae"
              ? "¡Salió una pelotita!"
              : "¡Abriéndola!"}
        </p>
      )}
    </div>
  );
}

// --- Huevo sorpresa -----------------------------------------------------------

/** Toques para romper el huevo. */
const TOQUES_DEL_HUEVO = 5;

/** Grietas que aparecen con cada toque (en el dibujo de 200 × 240). */
const GRIETAS = [
  "M100 58 l-8 14 l10 8 l-6 12",
  "M60 112 l14 6 l-4 12 l12 4",
  "M140 104 l-12 10 l8 10 l-10 10",
  "M78 160 l10 -8 l6 12 l10 -6",
  "M30 128 L52 112 L74 132 L100 112 L126 132 L150 112 L170 128",
];

/** El borde de la cáscara de arriba, en zigzag. */
const ZIGZAG = "L170 128 L150 112 L126 132 L100 112 L74 132 L52 112 L30 128";

function Huevo({
  pedir,
  resultado,
  onFin,
}: {
  pedir: () => Promise<ResultadoDeJugada | undefined>;
  resultado?: ResultadoDeJugada;
  onFin: () => void;
}) {
  const [toques, setToques] = useState(0);
  const [golpe, setGolpe] = useState(0);
  const [abierto, setAbierto] = useState(false);
  const lento = !sinMovimiento();
  const tocar = async () => {
    if (abierto) return;
    // El premio se pide con el primer toque: al romperlo ya está.
    const r = toques === 0 ? await pedir() : resultado;
    if (!r) return;
    const siguiente = toques + 1;
    setToques(siguiente);
    setGolpe((g) => g + 1);
    if (siguiente >= TOQUES_DEL_HUEVO) {
      window.setTimeout(() => setAbierto(true), lento ? 350 : 0);
      window.setTimeout(onFin, lento ? 1800 : 0);
    }
  };
  const cascara = (
    <>
      <path
        d="M100 18 C142 18 172 84 172 140 C172 196 140 226 100 226 C60 226 28 196 28 140 C28 84 58 18 100 18 Z"
        style={{ fill: "var(--color-degrade-2)" }}
      />
      {/* Lunares del huevo. */}
      {[
        [70, 78, 13],
        [128, 70, 9],
        [138, 150, 15],
        [62, 176, 11],
        [104, 198, 8],
        [96, 128, 7],
      ].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#fde68a" fillOpacity={0.85} />
      ))}
      <path
        d="M100 18 C142 18 172 84 172 140 C172 196 140 226 100 226 C60 226 28 196 28 140 C28 84 58 18 100 18 Z"
        fill="url(#brillo-huevo)"
      />
    </>
  );
  return (
    <div className="flex flex-col items-center gap-4">
      <button
        type="button"
        onClick={() => void tocar()}
        disabled={abierto}
        aria-label="Tocar el huevo"
        className="relative w-full max-w-[260px] touch-manipulation"
      >
        {abierto ? (
          <span
            className="caja-rayos absolute inset-x-0 top-[10%] mx-auto aspect-square w-[95%] rounded-full"
            aria-hidden
          />
        ) : null}
        <svg
          key={golpe}
          viewBox="0 0 200 260"
          className={`relative w-full drop-shadow-[0_18px_26px_rgb(0_0_0/0.5)] ${toques > 0 && !abierto ? "huevo-toque" : toques === 0 ? "huevo-espera" : ""} ${abierto ? "huevo-abierto" : ""}`}
          style={{ transformOrigin: "50% 90%" }}
          aria-hidden
        >
          <defs>
            <radialGradient id="brillo-huevo" cx="35%" cy="25%" r="75%">
              <stop offset="0%" stopColor="#fff" stopOpacity="0.55" />
              <stop offset="40%" stopColor="#fff" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#000" stopOpacity="0.25" />
            </radialGradient>
            <clipPath id="huevo-arriba">
              <path d={`M0 0 H200 V128 ${ZIGZAG} L0 128 Z`} />
            </clipPath>
            <clipPath id="huevo-abajo">
              <path d={`M0 260 H200 V128 ${ZIGZAG} L0 128 Z`} />
            </clipPath>
          </defs>
          {/* Nido. */}
          <ellipse cx={100} cy={236} rx={86} ry={18} fill="#92400e" />
          <ellipse cx={100} cy={230} rx={78} ry={12} fill="#b45309" />
          <g clipPath="url(#huevo-abajo)">{cascara}</g>
          <g
            className="huevo-cascara"
            style={{ transformOrigin: "100px 120px" }}
          >
            <g clipPath="url(#huevo-arriba)">{cascara}</g>
          </g>
          {/* Grietas, una por toque. */}
          {!abierto
            ? GRIETAS.slice(0, toques).map((d, i) => (
                <path
                  key={i}
                  d={d}
                  fill="none"
                  stroke="#1e1b4b"
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={0.75}
                />
              ))
            : null}
          <ellipse
            cx={100}
            cy={226}
            rx={70}
            ry={8}
            fill="#78350f"
            opacity={0.5}
          />
        </svg>
        {abierto && resultado ? (
          <span className="juego-aparece absolute inset-x-0 top-[22%] flex flex-col items-center">
            <span className="grid size-16 place-items-center rounded-full bg-amber-300 text-amber-900 shadow-[0_0_30px_#fbbf24]">
              <IconoDePremio tipo={resultado.jugada.premioTipo} size={32} />
            </span>
            <span className="mt-2 rounded-full bg-white px-3 py-1 text-sm font-black text-slate-900 shadow">
              {etiquetaCorta({
                nombre: resultado.jugada.premio,
                tipo: resultado.jugada.premioTipo,
              })}
            </span>
          </span>
        ) : null}
      </button>
      {!abierto ? (
        <div className="flex flex-col items-center gap-2">
          <p className="text-lg font-bold">
            {toques === 0 ? "¡Tocá el huevo para romperlo!" : "¡Seguí tocando!"}
          </p>
          <div
            className="flex gap-2"
            aria-label={`${toques} de ${TOQUES_DEL_HUEVO} toques`}
          >
            {Array.from({ length: TOQUES_DEL_HUEVO }, (_, i) => (
              <span
                key={i}
                className={`size-3 rounded-full transition-colors ${i < toques ? "bg-amber-400 shadow-[0_0_8px_#fbbf24]" : "bg-white/20"}`}
              />
            ))}
          </div>
        </div>
      ) : (
        <p className="py-1 text-lg font-bold">¡Se abrió!</p>
      )}
    </div>
  );
}

// --- Resultado --------------------------------------------------------------

function Confeti() {
  const piezas = useMemo(
    () =>
      Array.from({ length: 46 }, (_, i) => ({
        left: `${(i * 37) % 100}%`,
        color: [
          "#fbbf24",
          "#f472b6",
          "#34d399",
          "#60a5fa",
          "#ffffff",
          "#f87171",
        ][i % 6]!,
        delay: `${(i % 9) * 0.07}s`,
        x: `${((i * 53) % 120) - 60}px`,
        r: `${360 + ((i * 97) % 720)}deg`,
      })),
    [],
  );
  return (
    <div className="confeti z-30" aria-hidden>
      {piezas.map((p, i) => (
        <span
          key={i}
          style={
            {
              left: p.left,
              background: p.color,
              animationDelay: p.delay,
              "--x": p.x,
              "--r": p.r,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function Resultado({
  jugada,
  onCerrar,
}: {
  jugada: Jugada;
  onCerrar: () => void;
}) {
  const gano = jugada.premioTipo !== "NADA";
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="juego-aparece w-full max-w-sm rounded-3xl bg-white p-5 text-center text-slate-900 shadow-2xl">
      <span
        className={`mx-auto grid size-20 place-items-center rounded-full ${gano ? "bg-gradient-to-br from-amber-200 to-amber-400 text-amber-900 shadow-[0_0_30px_rgb(251_191_36/0.7)]" : "bg-slate-100 text-slate-500"}`}
      >
        <IconoDePremio tipo={jugada.premioTipo} size={38} />
      </span>
      <p className="mt-3 text-sm font-bold uppercase tracking-[0.2em] text-teal-700">
        {gano ? "¡Ganaste!" : "¡Casi!"}
      </p>
      <p className="mt-1 text-2xl font-black leading-tight">
        {gano ? jugada.premio : "Esta vez no tocó"}
      </p>
      {gano && jugada.premioDescripcion ? (
        <p className="mt-1 text-sm text-slate-600">
          {jugada.premioDescripcion}
        </p>
      ) : null}
      {jugada.estado === "ACREDITADO" ? (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-800">
          <Check size={16} aria-hidden /> Ya se sumaron a tu saldo
        </p>
      ) : null}
      {!gano ? (
        <p className="mt-2 text-sm text-slate-600">
          Seguí comprando para ganar tickets y volvé a intentar.
        </p>
      ) : null}
      {jugada.codigo ? (
        <Cupon
          codigo={jugada.codigo}
          venceEn={jugada.venceEn}
          copiado={copiado}
          onCopiar={() => {
            void navigator.clipboard
              ?.writeText(jugada.codigo ?? "")
              .then(() => setCopiado(true))
              .catch(() => undefined);
          }}
        />
      ) : null}
      <button
        type="button"
        onClick={onCerrar}
        className="mt-5 inline-flex h-12 w-full items-center justify-center rounded-2xl bg-teal-700 text-base font-bold text-white hover:bg-teal-800"
      >
        {gano ? "¡Genial!" : "Volver"}
      </button>
    </div>
  );
}

function Cupon({
  codigo,
  venceEn,
  copiado,
  onCopiar,
}: {
  codigo: string;
  venceEn: string | null;
  copiado: boolean;
  onCopiar: () => void;
}): ReactNode {
  return (
    <div className="relative mt-4 rounded-2xl border-2 border-dashed border-teal-600/50 bg-teal-50 px-4 py-3">
      <span className="absolute -left-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-white" />
      <span className="absolute -right-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-white" />
      <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">
        Tu código para canjear
      </p>
      <p className="mt-1 select-all font-mono text-3xl font-black tracking-[0.15em]">
        {codigo}
      </p>
      <button
        type="button"
        onClick={onCopiar}
        className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-teal-800 ring-1 ring-teal-600/30 hover:bg-teal-100"
      >
        {copiado ? (
          <Check size={14} aria-hidden />
        ) : (
          <Copy size={14} aria-hidden />
        )}
        {copiado ? "Copiado" : "Copiar código"}
      </button>
      <p className="mt-2 text-xs text-slate-600">
        Mostralo en la farmacia antes del {fecha(venceEn)}. Queda guardado en
        "Mis premios".
      </p>
    </div>
  );
}
