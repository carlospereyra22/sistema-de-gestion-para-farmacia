import { useEffect, useRef, useState } from "react";
import { Smile } from "lucide-react";

/** Un sticker para elegir: `src` es la dirección o la data URL de la imagen. */
export type StickerDelSelector = { id: string; title: string; src: string };

type Pestana = "emojis" | "stickers";

/**
 * Botón 😊 del chat (DRO-39): abre arriba del campo un panel con todos los
 * emojis (emoji-mart: categorías, búsqueda en español, recientes y tonos de
 * piel) y, si se pasan `stickers`, una pestaña con los stickers, que se
 * mandan al tocarlos. Se cierra con Esc o tocando afuera.
 */
export function SelectorChat({
  onEmoji,
  stickers,
  onSticker,
}: {
  onEmoji: (emoji: string) => void;
  /** Null mientras se cargan; sin la prop no hay pestaña de stickers. */
  stickers?: StickerDelSelector[] | null;
  onSticker?: (sticker: StickerDelSelector) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [pestana, setPestana] = useState<Pestana>("emojis");
  const raiz = useRef<HTMLDivElement>(null);
  const conStickers = stickers !== undefined && onSticker !== undefined;

  useEffect(() => {
    if (!abierto) return;
    const afuera = (event: PointerEvent) => {
      // El panel de emojis vive en un shadow DOM: se mira el camino completo.
      if (raiz.current && !event.composedPath().includes(raiz.current))
        setAbierto(false);
    };
    const tecla = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setAbierto(false);
      }
    };
    document.addEventListener("pointerdown", afuera);
    document.addEventListener("keydown", tecla, true);
    return () => {
      document.removeEventListener("pointerdown", afuera);
      document.removeEventListener("keydown", tecla, true);
    };
  }, [abierto]);

  return (
    <div ref={raiz} className="relative shrink-0">
      <button
        type="button"
        aria-label={conStickers ? "Emojis y stickers" : "Emojis"}
        aria-expanded={abierto}
        onClick={() => setAbierto((antes) => !antes)}
        className={`flex size-10 items-center justify-center rounded-xl transition ${abierto ? "bg-teal-50 text-teal-700" : "text-slate-500 hover:bg-slate-100 hover:text-teal-700"}`}
      >
        <Smile size={20} aria-hidden />
      </button>
      {abierto ? (
        <div
          role="dialog"
          aria-label={conStickers ? "Emojis y stickers" : "Emojis"}
          className="absolute bottom-full left-0 z-30 mb-2 w-[19.5rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_12px_32px_-8px_rgb(15_23_42/0.3)]"
        >
          {conStickers ? (
            <div
              role="tablist"
              className="flex gap-1 border-b border-slate-200 p-1.5"
            >
              {(["emojis", "stickers"] as const).map((opcion) => (
                <button
                  key={opcion}
                  type="button"
                  role="tab"
                  aria-selected={pestana === opcion}
                  onClick={() => setPestana(opcion)}
                  className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${pestana === opcion ? "bg-teal-50 text-teal-700" : "text-slate-500 hover:bg-slate-100"}`}
                >
                  {opcion === "emojis" ? "Emojis" : "Stickers"}
                </button>
              ))}
            </div>
          ) : null}
          {pestana === "stickers" && conStickers ? (
            <GrillaStickers
              stickers={stickers}
              onElegir={(sticker) => {
                onSticker(sticker);
                setAbierto(false);
              }}
            />
          ) : (
            <PanelEmojis onElegir={onEmoji} />
          )}
        </div>
      ) : null}
    </div>
  );
}

function GrillaStickers({
  stickers,
  onElegir,
}: {
  stickers: StickerDelSelector[] | null;
  onElegir: (sticker: StickerDelSelector) => void;
}) {
  if (stickers === null)
    return (
      <p className="h-[min(22rem,55dvh)] px-4 py-10 text-center text-sm text-slate-500">
        <span className="aparece-si-tarda">Cargando stickers…</span>
      </p>
    );
  if (stickers.length === 0)
    return (
      <p className="h-[min(22rem,55dvh)] px-4 py-10 text-center text-sm text-slate-500">
        Todavía no hay stickers.
      </p>
    );
  return (
    <div className="grid h-[min(22rem,55dvh)] auto-rows-max grid-cols-3 gap-1 overflow-y-auto p-2">
      {stickers.map((sticker) => (
        <button
          key={sticker.id}
          type="button"
          title={sticker.title}
          aria-label={`Sticker: ${sticker.title}`}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onElegir(sticker)}
          className="grid aspect-square place-items-center rounded-xl p-1.5 transition hover:scale-105 hover:bg-slate-100"
        >
          <img
            src={sticker.src}
            alt=""
            loading="lazy"
            draggable={false}
            className="size-full object-contain"
          />
        </button>
      ))}
    </div>
  );
}

/**
 * emoji-mart se carga recién al abrir (son varios cientos de KB) y se pinta
 * con el color principal de la droguería.
 */
function PanelEmojis({ onElegir }: { onElegir: (emoji: string) => void }) {
  const lugar = useRef<HTMLDivElement>(null);
  const elegir = useRef(onElegir);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">(
    "cargando",
  );

  useEffect(() => {
    elegir.current = onElegir;
  }, [onElegir]);

  useEffect(() => {
    let vivo = true;
    let panel: HTMLElement | null = null;
    Promise.all([
      import("emoji-mart"),
      import("@emoji-mart/data"),
      import("@emoji-mart/data/i18n/es.json"),
    ])
      .then(([{ Picker }, datos, espanol]) => {
        if (!vivo || !lugar.current) return;
        panel = new Picker({
          data: (datos as unknown as { default: unknown }).default,
          i18n: espanol.default,
          locale: "es",
          set: "native",
          theme: document.documentElement.classList.contains("dark")
            ? "dark"
            : "light",
          previewPosition: "none",
          skinTonePosition: "search",
          navPosition: "top",
          searchPosition: "sticky",
          maxFrequentRows: 2,
          perLine: 8,
          emojiSize: 22,
          emojiButtonSize: 34,
          // En el celular abriría el teclado y taparía el panel.
          autoFocus: window.matchMedia?.("(pointer: fine)").matches ?? false,
          onEmojiSelect: (emoji: { native?: string }) => {
            if (emoji.native) elegir.current(emoji.native);
          },
        }) as unknown as HTMLElement;
        const acento = rgbDelAcento(lugar.current);
        if (acento) panel.style.setProperty("--rgb-accent", acento);
        panel.style.setProperty("--shadow", "none");
        panel.style.setProperty("--border-radius", "0");
        lugar.current.appendChild(panel);
        setEstado("listo");
      })
      .catch(() => {
        if (vivo) setEstado("error");
      });
    return () => {
      vivo = false;
      panel?.remove();
    };
  }, []);

  return (
    // Alto fijo: el panel no crece al cargar ni al pasar a Stickers.
    <div
      ref={lugar}
      className="h-[min(22rem,55dvh)] [&>em-emoji-picker]:h-full [&>em-emoji-picker]:min-h-0 [&>em-emoji-picker]:w-full"
    >
      {estado === "cargando" ? (
        <p className="aparece-si-tarda px-4 py-10 text-center text-sm text-slate-500">
          Cargando emojis…
        </p>
      ) : estado === "error" ? (
        <p className="px-4 py-10 text-center text-sm text-slate-500">
          No se pudieron cargar los emojis. Probá de nuevo.
        </p>
      ) : null}
    </div>
  );
}

/** El color principal (teal-700 de la paleta) como "r, g, b" para emoji-mart. */
function rgbDelAcento(dentro: HTMLElement) {
  const muestra = document.createElement("span");
  muestra.className = "text-teal-700";
  dentro.appendChild(muestra);
  const color = getComputedStyle(muestra).color;
  muestra.remove();
  // El navegador puede darlo en oklch: un canvas de 1 px lo pasa a RGB.
  const lienzo = document.createElement("canvas").getContext?.("2d");
  if (!color || !lienzo) return null;
  lienzo.fillStyle = color;
  lienzo.fillRect(0, 0, 1, 1);
  const [r, g, b] = lienzo.getImageData(0, 0, 1, 1).data;
  return `${r}, ${g}, ${b}`;
}
