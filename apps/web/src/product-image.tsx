import { useTextosDelRubro } from "./lib/empresas";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  ImageOff,
  ImagePlus,
  ImageUp,
  Save,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useAvisoFlotante } from "./aviso-flotante";
import { Boton } from "./boton";
import { ContenidoAviso } from "./contenido-aviso";
import { getProductImage } from "./lib/api";
import { botonTexto } from "./lib/botones";
import { prepareProductImage } from "./lib/prepare-product-image";
import { isOutsideDialog } from "./lib/dialog-bounds";
import { productImageCache, productImageKey } from "./lib/product-image-cache";
import { useContext } from "react";
import { ImageCacheContext } from "./lib/image-cache-context";
import type { DatoFicha } from "./lib/ficha-producto";

type ImageProps = {
  token: string;
  organizationId: string;
  productId?: string;
  version?: string;
  name: string;
};

function useProductImage(
  { token, organizationId, productId, version }: ImageProps,
  enabled = true,
) {
  const [loaded, setLoaded] = useState<{ key: string; url: string }>();
  const sessionCache = useContext(ImageCacheContext);
  const cache = sessionCache ?? productImageCache;
  const key = productImageKey(
    token,
    organizationId,
    productId,
    version,
    Boolean(sessionCache),
  );
  useEffect(() => {
    if (!enabled || !productId || !version) return;
    let active = true;
    void cache
      .load(key, async () => {
        const url = await getProductImage(token, organizationId, productId);
        const decoded = new Image();
        decoded.src = url;
        await decoded.decode();
        return url;
      })
      .then((url) => {
        if (active) setLoaded({ key, url });
      })
      .catch(() => {
        /* Keep a neutral placeholder if unavailable. */
      });
    return () => {
      active = false;
    };
  }, [enabled, productId, version, token, organizationId, key, cache]);
  return productId && version
    ? (cache.peek(key) ?? (loaded?.key === key ? loaded.url : undefined))
    : undefined;
}

export function ImagePreview({
  src,
  name,
  onClose,
  children,
  lado,
  busy = false,
  emptyMessage = "Este producto no tiene foto",
}: {
  src?: string | null;
  name: string;
  onClose: () => void;
  children?: ReactNode;
  /** A la derecha de la foto: la ficha del producto (SISTEMA-127). */
  lado?: ReactNode;
  busy?: boolean;
  emptyMessage?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const previewImage = useRef<HTMLImageElement>(null);
  const pressedOutside = useRef(false);
  useLayoutEffect(() => {
    const element = dialog.current;
    let cancelled = false;
    const show = () => {
      if (!cancelled && element?.isConnected && !element.open)
        element.showModal();
    };
    // Decode the actual enlarged image before revealing the dialog, not only
    // a separate preloaded image. Keep an already open dialog mounted.
    const picture = previewImage.current;
    if (picture) void picture.decode().then(show, show);
    else show();
    return () => {
      cancelled = true;
    };
  }, [src]);
  useLayoutEffect(() => {
    const element = dialog.current;
    return () => {
      if (element?.open) element.close();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={`Foto de ${name}`}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (!busy) onClose();
      }}
      onPointerDown={(event) => {
        pressedOutside.current = isOutsideDialog(
          event,
          event.currentTarget.getBoundingClientRect(),
        );
      }}
      onPointerCancel={() => {
        pressedOutside.current = false;
      }}
      onClick={(event) => {
        if (
          !busy &&
          pressedOutside.current &&
          isOutsideDialog(event, event.currentTarget.getBoundingClientRect())
        )
          onClose();
        pressedOutside.current = false;
      }}
      className={`m-auto w-[calc(100%-2rem)] ${lado ? "max-w-4xl" : "max-w-lg"} overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl outline-none backdrop:bg-velo/40 backdrop:backdrop-blur-sm`}
    >
      <div className="grid grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] items-center gap-2 border-b border-teal-100 bg-gradient-to-r from-teal-50 to-white px-4 py-4">
        <span aria-hidden="true" />
        <h2 className="break-words text-center text-lg font-semibold text-slate-900">
          {name}
        </h2>
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          aria-label="Cerrar foto"
          className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-white hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          <X size={18} />
        </button>
      </div>
      <div className={lado ? "grid md:grid-cols-2" : undefined}>
        <div
          className={`grid w-full shrink-0 place-items-center overflow-hidden ${lado ? "h-[min(40dvh,320px)] md:h-[min(62dvh,460px)]" : children ? "h-[min(45dvh,420px)]" : "h-[min(70dvh,560px)]"}`}
        >
          {src ? (
            <img
              ref={previewImage}
              src={src}
              alt={name}
              decoding="sync"
              className="h-full min-h-0 w-full object-contain p-5 sm:p-7"
            />
          ) : (
            <div className="grid h-full w-full place-content-center justify-items-center gap-3 bg-slate-50 text-slate-400">
              <ImagePlus size={48} />
              <p className="text-sm">{emptyMessage}</p>
            </div>
          )}
        </div>
        {lado && (
          <div className="max-h-[min(62dvh,460px)] overflow-y-auto border-t border-slate-100 md:border-l md:border-t-0">
            {lado}
          </div>
        )}
      </div>
      {children}
    </dialog>
  );
}

/**
 * Ficha del producto a la derecha de la foto (SISTEMA-127): precio y stock
 * destacados arriba y los datos en dos columnas, con la etiqueta chica arriba
 * del valor; un valor largo ocupa el renglón entero.
 */
function FichaAlLado({ datos }: { datos: DatoFicha[] }) {
  const de = (etiqueta: string) =>
    datos.find((dato) => dato.etiqueta === etiqueta)?.valor;
  const precio = de("Precio");
  const stock = de("Stock");
  const resto = datos.filter(
    (dato) => dato.etiqueta !== "Precio" && dato.etiqueta !== "Stock",
  );
  return (
    <div className="space-y-4 p-5 sm:p-6">
      {(precio || stock) && (
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-teal-100 bg-teal-50/60 px-4 py-3">
          {precio && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Precio
              </p>
              <p className="text-2xl font-bold tabular-nums text-teal-800">
                {precio}
              </p>
            </div>
          )}
          {stock && (
            <span className="rounded-full bg-white px-3 py-1 text-sm font-semibold tabular-nums text-slate-700 shadow-sm">
              {stock}
            </span>
          )}
        </div>
      )}
      <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
        {resto.map((dato) => (
          <div
            key={dato.etiqueta}
            className={dato.valor.length > 26 ? "col-span-2" : undefined}
          >
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {dato.etiqueta}
            </dt>
            <dd className="break-words text-sm font-medium text-slate-800">
              {dato.valor}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function ProductThumbnail(
  props: ImageProps & {
    preview?: boolean;
    large?: boolean;
    /**
     * Ficha completa (SISTEMA-127): con ella la miniatura se toca siempre,
     * tenga foto o no, y muestra la foto con todos los datos debajo.
     */
    ficha?: DatoFicha[];
  },
) {
  // `large` sólo agranda la miniatura ampliable (80 px), p. ej. el detalle de Ventas.
  const box = props.large ? "size-20" : "size-12";
  const container = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  const src = useProductImage(props, visible);
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "100px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const chica = props.preview === false;
  // Aviso propio en lugar del `title` del navegador (SISTEMA-133).
  const { disparadores, ocultar, aviso } = useAvisoFlotante();
  const abrir = (event: MouseEvent) => {
    // En una fila que se elige al tocarla, la foto sólo abre la foto.
    event.stopPropagation();
    ocultar();
    setOpen(true);
  };
  if (props.ficha)
    return (
      <div ref={container} className={chica ? "size-9 shrink-0" : box}>
        <button
          type="button"
          onClick={abrir}
          onDoubleClick={(event) => event.stopPropagation()}
          aria-label={`Ver foto y datos de ${props.name}`}
          {...disparadores}
          className={`grid place-items-center overflow-hidden border bg-white hover:border-teal-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-600 ${chica ? "size-9 rounded-lg p-0.5" : `${box} rounded-xl p-1`} ${src ? "border-slate-200" : "border-slate-100 bg-slate-50 text-slate-300"}`}
        >
          {src ? (
            <img
              src={src}
              alt={props.name}
              className="h-full w-full object-contain"
            />
          ) : (
            <ImageOff size={props.large ? 28 : 20} aria-hidden="true" />
          )}
        </button>
        {open && (
          <ImagePreview
            src={src}
            name={props.name}
            onClose={() => setOpen(false)}
            lado={<FichaAlLado datos={props.ficha} />}
          />
        )}
        {aviso(<ContenidoAviso titulo="Ver foto y datos" />)}
      </div>
    );
  return (
    <div ref={container} className={chica ? "size-9 shrink-0" : box}>
      {src && chica ? (
        <span className="block size-9 overflow-hidden rounded-lg border border-slate-200 bg-white p-0.5">
          <img
            src={src}
            alt={props.name}
            className="h-full w-full object-contain"
          />
        </span>
      ) : src ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Ampliar foto de ${props.name}`}
          className={`${box} overflow-hidden rounded-xl border border-slate-200 bg-white p-1 hover:border-teal-400`}
        >
          <img
            src={src}
            alt={props.name}
            className="h-full w-full object-contain"
          />
        </button>
      ) : (
        <span
          role="img"
          aria-label={props.version ? "Foto no disponible" : "Sin foto"}
          className={`grid place-items-center border border-slate-100 bg-slate-50 text-slate-300 ${props.preview === false ? "size-9 rounded-lg" : `${box} rounded-xl`}`}
        >
          <ImageOff size={props.large ? 28 : 20} aria-hidden="true" />
        </span>
      )}
      {open && src && (
        <ImagePreview
          src={src}
          name={props.name}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export function ProductImageEditor({
  value,
  onChange,
  onBusy,
  onSave,
  ficha,
  ...props
}: ImageProps & {
  /** Datos del producto al lado de la foto, como en Ventas. */
  ficha?: DatoFicha[];
  value: string | null | undefined;
  onChange: (value: string | null | undefined) => void;
  onBusy: (busy: boolean) => void;
  onSave?: (value: string | null) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // Aviso propio en lugar del `title` del navegador (SISTEMA-133). Con el
  // foco sólo se abre con el teclado: al cerrar la ficha el navegador le
  // devuelve el foco al botón y el aviso quedaba abierto.
  const { disparadores, ocultar, aviso } = useAvisoFlotante();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = trigger.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "100px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const existing = useProductImage(props, visible || open);
  const src = value === undefined ? existing : value;
  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => {
          ocultar();
          setOpen(true);
        }}
        aria-label={`Gestionar foto de ${props.name}`}
        {...disparadores}
        className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-1 text-teal-600 hover:border-teal-400 focus-visible:outline-teal-600"
      >
        {src ? (
          <img
            src={src}
            alt={props.name}
            className="h-full w-full object-contain"
          />
        ) : (
          <ImagePlus size={22} aria-hidden="true" />
        )}
      </button>
      {aviso(<ContenidoAviso titulo="Ver y gestionar foto" />)}
      {open && (
        <ProductImageDialog
          name={props.name}
          ficha={ficha}
          existing={existing}
          initialValue={value}
          hasExisting={Boolean(props.version)}
          immediate={Boolean(onSave)}
          onBusy={onBusy}
          onClose={() => setOpen(false)}
          onCommit={async (next) => {
            if (onSave && next !== undefined) await onSave(next);
            else onChange(next);
          }}
        />
      )}
    </>
  );
}

export function ProductFormImage({
  value,
  onChange,
  onBusy,
  disabled,
  ...props
}: ImageProps & {
  value: string | null | undefined;
  onChange: (value: string | null | undefined) => void;
  onBusy: (busy: boolean) => void;
  disabled: boolean;
}) {
  const existing = useProductImage(props);
  const src = value === undefined ? existing : value;
  const input = useRef<HTMLInputElement>(null);
  const processing = useRef(false);
  const [error, setError] = useState("");
  async function select(file: File) {
    if (processing.current || disabled) return;
    processing.current = true;
    onBusy(true);
    setError("");
    try {
      onChange(await prepareProductImage(file));
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "No se pudo abrir la foto.",
      );
    } finally {
      processing.current = false;
      onBusy(false);
    }
  }
  return (
    <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50/60 p-3">
      <div className="flex items-center gap-4">
        <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1 text-slate-400">
          {src ? (
            <img
              src={src}
              alt="Foto del producto"
              className="h-full w-full object-contain"
            />
          ) : (
            <ImagePlus size={24} aria-hidden />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-slate-600">
            Foto del producto{" "}
            <span className="font-normal text-slate-400">· Opcional</span>
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => input.current?.click()}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-teal-700 hover:border-teal-300 disabled:opacity-50"
            >
              {processing.current
                ? "Preparando foto…"
                : src || (props.version && value !== null)
                  ? "Cambiar foto"
                  : "Subir foto"}
            </button>
            {(src || (props.version && value !== null)) && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  onChange(null);
                  setError("");
                }}
                className="text-xs text-slate-500 hover:text-rose-600 disabled:opacity-50"
              >
                Quitar
              </button>
            )}
            <span className="text-[11px] text-slate-400">
              JPG, PNG o WebP · hasta 10 MB
            </span>
          </div>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="Seleccionar foto del producto"
        className="hidden"
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void select(file);
        }}
      />
      {error && (
        <p role="alert" className="mt-2 text-xs text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}

export function ProductImageDialog({
  name,
  existing,
  initialValue,
  hasExisting,
  immediate,
  onBusy,
  onClose,
  onCommit,
  laboratory = false,
  ficha,
}: {
  /** Datos del producto al lado de la foto, como en Ventas. */
  ficha?: DatoFicha[];
  name: string;
  existing?: string;
  initialValue?: string | null;
  hasExisting: boolean;
  immediate: boolean;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
  onCommit: (value: string | null | undefined) => Promise<void>;
  laboratory?: boolean;
}) {
  const t = useTextosDelRubro();
  const [draft, setDraft] = useState(initialValue);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const src = draft === undefined ? existing : draft;
  const hasPhoto = Boolean(src || (hasExisting && draft !== null));
  async function select(file: File) {
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      setDraft(await prepareProductImage(file));
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "No se pudo abrir la foto.",
      );
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  async function commit() {
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      await onCommit(draft);
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "No se pudo guardar la foto.",
      );
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  return (
    <ImagePreview
      src={src}
      name={name}
      onClose={onClose}
      busy={busy}
      emptyMessage={
        laboratory ? t("Este laboratorio no tiene logo") : undefined
      }
      lado={ficha?.length ? <FichaAlLado datos={ficha} /> : undefined}
    >
      {/* Un solo pie (SISTEMA-132): lo de la foto a la izquierda; Cancelar y
          Guardar a la derecha, con los botones del sistema. */}
      <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4">
        {error && (
          <p
            role="alert"
            className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
          >
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Boton
            variante="suave"
            icono={<ImageUp size={15} />}
            disabled={busy}
            onClick={() => fileInput.current?.click()}
          >
            {hasPhoto ? "Cambiar foto" : "Subir foto"}
          </Boton>
          {hasPhoto && (
            <Boton
              variante="peligro"
              icono={<Trash2 size={15} />}
              disabled={busy}
              onClick={() => {
                setDraft(null);
                setError("");
              }}
            >
              Quitar foto
            </Boton>
          )}
          {draft !== undefined && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setDraft(undefined);
                setError("");
              }}
              className={botonTexto}
            >
              <Undo2 size={14} aria-hidden /> Deshacer
            </button>
          )}
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            <Boton
              icono={<X size={15} />}
              tecla="Esc"
              disabled={busy}
              onClick={onClose}
            >
              Cancelar
            </Boton>
            <Boton
              variante="primario"
              icono={<Save size={15} />}
              disabled={busy || draft === initialValue}
              onClick={() => void commit()}
            >
              {busy ? "Procesando…" : immediate ? "Guardar foto" : "Aplicar"}
            </Boton>
          </div>
        </div>
        <p className="text-xs text-slate-500">
          JPG, PNG o WebP · hasta 10 MB
          {!immediate && " · La foto se guardará al guardar el producto."}
        </p>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          aria-label={
            laboratory
              ? t("Seleccionar logo del laboratorio")
              : "Seleccionar foto del producto"
          }
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void select(file);
          }}
        />
      </div>
    </ImagePreview>
  );
}
