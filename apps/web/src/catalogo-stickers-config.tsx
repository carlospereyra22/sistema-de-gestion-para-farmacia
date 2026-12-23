import { useEffect, useRef, useState } from "react";
import { FileUp, RotateCcw, Trash2 } from "lucide-react";

import { Boton } from "./boton";
import { mensajesApi, type StickerDeLaGestion } from "./lib/mensajes-api";
import {
  nombreDeSticker,
  prepareStickerImage,
} from "./lib/prepare-sticker-image";
import { useRecordado } from "./lib/recordado";
import { SinRespuesta } from "./sin-respuesta";

/** Tope de la API (catalogo-stickers.ts). */
const MAX_STICKERS_PROPIOS = 30;

const textoDeError = (cause: unknown, fallback: string) =>
  cause instanceof Error ? cause.message : fallback;

/**
 * Stickers del chat (DRO-39): el set de la droguería, con su color
 * principal, y los que sube ella. Se guardan al momento, sin el botón
 * Guardar de la configuración. Quitar uno no lo borra: los mensajes viejos lo
 * siguen mostrando, pero ya no se ofrece.
 */
export function StickersDelChat({
  token,
  organizationId,
}: {
  token: string;
  organizationId: string;
}) {
  const [stickers, setStickers] =
    useRecordado<StickerDeLaGestion[]>("stickers-del-chat");
  const [ocupado, setOcupado] = useState(false);
  const [falla, setFalla] = useState("");
  const [intento, setIntento] = useState(0);
  const archivo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let vivo = true;
    mensajesApi
      .stickers(token, organizationId)
      .then((lista) => {
        if (!vivo) return;
        setStickers(lista);
        setFalla("");
      })
      .catch((cause: unknown) => {
        if (vivo)
          setFalla(textoDeError(cause, "No se pudieron ver los stickers."));
      });
    return () => {
      vivo = false;
    };
  }, [token, organizationId, setStickers, intento]);

  const recargar = async () =>
    setStickers(await mensajesApi.stickers(token, organizationId));

  const base = stickers?.filter((s) => !s.propio) ?? [];
  const propios = stickers?.filter((s) => s.propio) ?? [];
  const activos = propios.filter((s) => s.active).length;
  const lleno = activos >= MAX_STICKERS_PROPIOS;

  const subir = async (elegido: File | undefined) => {
    if (!elegido) return;
    setOcupado(true);
    setFalla("");
    try {
      const image = await prepareStickerImage(elegido);
      await mensajesApi.subirSticker(token, organizationId, {
        image,
        title: nombreDeSticker(elegido.name),
      });
      await recargar();
    } catch (cause) {
      setFalla(textoDeError(cause, "No se pudo subir el sticker."));
    } finally {
      setOcupado(false);
      if (archivo.current) archivo.current.value = "";
    }
  };

  const cambiar = async (
    sticker: StickerDeLaGestion,
    cambio: { title?: string; active?: boolean },
  ) => {
    setOcupado(true);
    setFalla("");
    try {
      await mensajesApi.cambiarSticker(
        token,
        organizationId,
        sticker.id,
        cambio,
      );
      await recargar();
    } catch (cause) {
      setFalla(textoDeError(cause, "No se pudo cambiar el sticker."));
    } finally {
      setOcupado(false);
    }
  };

  if (!stickers)
    return falla ? (
      <SinRespuesta
        motivo={falla}
        onReintentar={() => setIntento((n) => n + 1)}
      />
    ) : (
      <p className="aparece-si-tarda text-sm text-slate-500">
        Cargando stickers…
      </p>
    );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-xs font-medium text-slate-600">
          El set de la empresa ({base.length}), con tu color principal
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {base.map((sticker) => (
            <img
              key={sticker.id}
              src={sticker.dataUrl}
              alt={sticker.title}
              title={sticker.title}
              className="size-14 object-contain"
            />
          ))}
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-slate-600">
            Tus stickers ({activos} de {MAX_STICKERS_PROPIOS})
          </p>
          <input
            ref={archivo}
            type="file"
            accept="image/png,image/webp,image/jpeg,image/gif"
            aria-label="Subir un sticker"
            className="hidden"
            onChange={(event) => void subir(event.target.files?.[0])}
          />
          <Boton
            variante="suave"
            icono={<FileUp size={15} />}
            disabled={ocupado || lleno}
            onClick={() => archivo.current?.click()}
          >
            Subir sticker
          </Boton>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Mejor un PNG con fondo transparente. Se achica solo a 320 px.
        </p>
        {propios.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-sm text-slate-500">
            Todavía no subiste ninguno.
          </p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {propios.map((sticker) => (
              <StickerPropio
                key={sticker.id}
                sticker={sticker}
                ocupado={ocupado}
                lleno={lleno}
                onCambiar={(cambio) => void cambiar(sticker, cambio)}
              />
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

function StickerPropio({
  sticker,
  ocupado,
  lleno,
  onCambiar,
}: {
  sticker: StickerDeLaGestion;
  ocupado: boolean;
  lleno: boolean;
  onCambiar: (cambio: { title?: string; active?: boolean }) => void;
}) {
  const [nombre, setNombre] = useState(sticker.title);
  const guardarNombre = () => {
    const limpio = nombre.trim();
    if (!limpio) setNombre(sticker.title);
    else if (limpio !== sticker.title) onCambiar({ title: limpio });
  };
  return (
    <li
      className={`flex items-center gap-3 rounded-xl border border-slate-200 p-2 ${sticker.active ? "bg-white" : "bg-slate-50"}`}
    >
      <img
        src={sticker.dataUrl}
        alt=""
        className={`size-14 shrink-0 object-contain ${sticker.active ? "" : "opacity-40 grayscale"}`}
      />
      <div className="min-w-0 flex-1">
        <input
          value={nombre}
          maxLength={40}
          aria-label="Nombre del sticker"
          onChange={(event) => setNombre(event.target.value)}
          onBlur={guardarNombre}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm text-slate-800 hover:border-slate-200 focus:border-teal-500 focus:bg-white focus:outline-none"
        />
        {!sticker.active ? (
          <p className="px-2 text-xs text-slate-500">Quitado</p>
        ) : null}
      </div>
      {sticker.active ? (
        <button
          type="button"
          aria-label={`Quitar ${sticker.title}`}
          title="Quitar"
          disabled={ocupado}
          onClick={() => onCambiar({ active: false })}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
        >
          <Trash2 size={16} aria-hidden />
        </button>
      ) : (
        <button
          type="button"
          aria-label={`Volver a poner ${sticker.title}`}
          title="Volver a poner"
          disabled={ocupado || lleno}
          onClick={() => onCambiar({ active: true })}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-teal-50 hover:text-teal-700 disabled:opacity-50"
        >
          <RotateCcw size={16} aria-hidden />
        </button>
      )}
    </li>
  );
}
