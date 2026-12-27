import { useTextosDelRubro } from "./lib/empresas";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ImageOff,
  ImagePlus,
  ImageUp,
  Save,
  Star,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useAvisoFlotante } from "./aviso-flotante";
import { Boton } from "./boton";
import { ContenidoAviso } from "./contenido-aviso";
import { cargarFotoDeProducto } from "./lib/fotos-de-productos";
import {
  FOTOS_MAXIMAS,
  getFotos,
  guardarFotos,
  mismasFotos,
  moverFoto,
  type Foto,
  type FotosElegidas,
} from "./lib/fotos-del-producto";
import { botonTexto } from "./lib/botones";
import { prepareProductImage } from "./lib/prepare-product-image";
import { isOutsideDialog } from "./lib/dialog-bounds";
import { productImageCache, productImageKey } from "./lib/product-image-cache";
import { useContext } from "react";
import { ImageCacheContext } from "./lib/image-cache-context";
import { Espera } from "./espera";
import { DESCRIPCION, type DatoFicha } from "./lib/ficha-producto";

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
      .load(key, () => cargarFotoDeProducto(token, organizationId, productId))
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
  navegar,
}: {
  src?: string | null;
  name: string;
  onClose: () => void;
  children?: ReactNode;
  /** A la derecha de la foto: la ficha del producto (SISTEMA-127). */
  lado?: ReactNode;
  busy?: boolean;
  emptyMessage?: ReactNode;
  /** Con varias fotos: tocar la foto, las flechas o el teclado la pasan. */
  navegar?: { indice: number; total: number; ir: (indice: number) => void };
}) {
  const varias = navegar && navegar.total > 1 ? navegar : undefined;
  const pasar = (paso: number) =>
    varias?.ir((varias.indice + paso + varias.total) % varias.total);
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
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") pasar(1);
        if (event.key === "ArrowLeft") pasar(-1);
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
      className={`m-auto w-[calc(100%-2rem)] ${lado ? "max-w-4xl" : "max-w-lg"} max-h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl outline-none backdrop:bg-velo/40 backdrop:backdrop-blur-sm open:flex`}
    >
      <div className="grid shrink-0 grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] items-center gap-2 border-b border-teal-100 bg-gradient-to-r from-teal-50 to-white px-4 py-4">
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
      {/* Si no entra todo, se desplaza esto: el nombre y los botones quedan
          siempre a la vista, también en el celular con un texto largo. */}
      <div
        className={`min-h-0 overflow-y-auto ${lado ? "grid md:grid-cols-2" : ""}`}
      >
        <div
          className={`relative grid w-full shrink-0 place-items-center overflow-hidden ${lado ? "h-[min(40dvh,320px)] md:h-[min(62dvh,460px)]" : children ? "h-[min(45dvh,420px)]" : "h-[min(70dvh,560px)]"}`}
        >
          {src ? (
            <img
              ref={previewImage}
              src={src}
              alt={name}
              decoding="sync"
              onClick={() => pasar(1)}
              className={`h-full min-h-0 w-full object-contain p-5 sm:p-7 ${varias ? "cursor-pointer" : ""}`}
            />
          ) : (
            <div className="grid h-full w-full place-content-center justify-items-center gap-3 bg-slate-50 text-slate-400">
              <ImagePlus size={48} />
              <p className="text-sm">{emptyMessage}</p>
            </div>
          )}
          {varias && (
            <>
              {(
                [
                  [-1, "Foto anterior", "left-2", <ChevronLeft key="a" />],
                  [1, "Foto siguiente", "right-2", <ChevronRight key="s" />],
                ] as const
              ).map(([paso, texto, donde, icono]) => (
                <button
                  key={texto}
                  type="button"
                  aria-label={texto}
                  onClick={() => pasar(paso)}
                  className={`absolute top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white/90 text-slate-600 shadow-sm hover:text-teal-700 ${donde}`}
                >
                  {icono}
                </button>
              ))}
              <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full border border-slate-200 bg-white/90 px-2.5 py-0.5 text-sm tabular-nums text-slate-600">
                {varias.indice + 1} de {varias.total}
              </span>
            </>
          )}
        </div>
        {lado && (
          <div className="border-t border-slate-100 md:max-h-[min(62dvh,460px)] md:overflow-y-auto md:border-l md:border-t-0">
            {lado}
          </div>
        )}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </dialog>
  );
}

/** Ver las fotos de un producto; las demás se piden recién al abrirlo. */
function VerFotos({
  token,
  organizationId,
  productId,
  src,
  name,
  lado,
  onClose,
}: Omit<ImageProps, "version"> & {
  src?: string;
  lado?: ReactNode;
  onClose: () => void;
}) {
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [indice, setIndice] = useState(0);
  useEffect(() => {
    if (!productId || !src) return;
    let vigente = true;
    getFotos(token, organizationId, productId)
      .then((lista) => {
        if (vigente) setFotos(lista);
      })
      .catch(() => {
        /* Sin conexión queda la principal, que ya está en la PC. */
      });
    return () => {
      vigente = false;
    };
  }, [token, organizationId, productId, src]);
  return (
    <ImagePreview
      src={fotos[indice]?.dataUrl ?? src}
      name={name}
      onClose={onClose}
      lado={lado}
      navegar={{ indice, total: fotos.length, ir: setIndice }}
    />
  );
}

/**
 * Ficha del producto a la derecha de la foto (SISTEMA-127): precio y stock
 * destacados arriba y los datos en dos columnas, con la etiqueta chica arriba
 * del valor; un valor largo ocupa el renglón entero. Al final, la descripción
 * con los renglones que escribió el negocio.
 */
function FichaAlLado({ datos }: { datos: DatoFicha[] }) {
  const de = (etiqueta: string) =>
    datos.find((dato) => dato.etiqueta === etiqueta)?.valor;
  const precio = de("Precio");
  const stock = de("Stock");
  const descripcion = de(DESCRIPCION);
  const t = useTextosDelRubro();
  // En otro rubro el laboratorio es la marca: no va dos veces (SISTEMA-192).
  const marcaRepetida =
    t("Laboratorio") !== "Laboratorio" && Boolean(de("Laboratorio"));
  const resto = datos.filter(
    (dato) =>
      dato.etiqueta !== "Precio" &&
      dato.etiqueta !== "Stock" &&
      dato.etiqueta !== DESCRIPCION &&
      !(marcaRepetida && dato.etiqueta === "Marca"),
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
              {t(dato.etiqueta)}
            </dt>
            <dd className="break-words text-sm font-medium text-slate-800">
              {dato.valor}
            </dd>
          </div>
        ))}
      </dl>
      {descripcion && (
        <section
          aria-label={DESCRIPCION}
          className="border-t border-slate-100 pt-4"
        >
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {DESCRIPCION}
          </h3>
          <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">
            {descripcion}
          </p>
        </section>
      )}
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
          <VerFotos
            {...props}
            src={src}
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
        <VerFotos {...props} src={src} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}

/**
 * Miniatura que abre las fotos del producto. Con `productId` se guardan al
 * aceptar; sin él son de un producto nuevo y quedan en `fotos`.
 */
export function ProductImageEditor({
  fotos,
  onChange,
  onSave,
  onGuardadas,
  ficha,
  ...props
}: ImageProps & {
  /** Datos del producto al lado de la foto, como en Ventas. */
  ficha?: DatoFicha[];
  fotos?: readonly Foto[];
  onChange?: (fotos: Foto[]) => void;
  /** Sin conexión: guarda en la PC sólo la principal. */
  onSave?: (principal: string | null) => Promise<void>;
  onGuardadas?: () => void;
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
  const src = fotos ? fotos[0]?.dataUrl : existing;
  const { token, organizationId, productId } = props;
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
        className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-1 text-teal-600 hover:border-teal-400 focus-visible:outline-teal-600"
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
        {fotos && fotos.length > 1 && (
          <span className="absolute bottom-0 right-0 rounded-tl-lg bg-white/90 px-1 text-xs font-semibold tabular-nums text-teal-800">
            {fotos.length}
          </span>
        )}
      </button>
      {aviso(<ContenidoAviso titulo="Ver y gestionar fotos" />)}
      {open && (
        <FotosDialog
          name={props.name}
          ficha={ficha}
          iniciales={fotos ?? (existing ? [{ dataUrl: existing }] : [])}
          cargar={
            productId
              ? () => getFotos(token, organizationId, productId)
              : undefined
          }
          immediate={Boolean(productId)}
          onClose={() => setOpen(false)}
          onCommit={async ({ lista, todas }) => {
            if (!productId) return onChange?.(lista);
            if (todas)
              await guardarFotos(token, organizationId, productId, lista);
            else await onSave?.(lista[0]?.dataUrl ?? null);
            onGuardadas?.();
          }}
        />
      )}
    </>
  );
}

/** Las fotos en la ficha del producto: se guardan junto con él. */
export function ProductFormImage({
  value,
  onChange,
  onBusy,
  disabled,
  ...props
}: ImageProps & {
  /** Undefined: las que ya tiene, sin cambios. */
  value: FotosElegidas | undefined;
  onChange: (value: FotosElegidas) => void;
  onBusy: (busy: boolean) => void;
  disabled: boolean;
}) {
  const existing = useProductImage(props);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [preparando, setPreparando] = useState(false);
  const [error, setError] = useState("");
  const { token, organizationId, productId } = props;
  const lista = value?.lista ?? (existing ? [{ dataUrl: existing }] : []);
  const agregar = async (archivos: File[]) => {
    setPreparando(true);
    onBusy(true);
    const { fotos, error } = await prepararFotos(archivos, lista.length);
    setError(error);
    if (fotos.length)
      onChange({ lista: [...lista, ...fotos], todas: value?.todas ?? true });
    setPreparando(false);
    onBusy(false);
  };
  return (
    <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50/60 p-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex flex-wrap gap-2">
          {lista.map((foto, i) => (
            <button
              key={foto.id ?? foto.dataUrl}
              type="button"
              disabled={disabled}
              onClick={() => setOpen(true)}
              aria-label={i ? `Ver foto ${i + 1}` : "Ver foto principal"}
              className="relative size-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 hover:border-teal-400"
            >
              <img
                src={foto.dataUrl}
                alt=""
                className="h-full w-full object-contain"
              />
              {!i && lista.length > 1 && <Principal />}
            </button>
          ))}
          {!lista.length && (
            <span className="grid size-16 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-400">
              <ImagePlus size={24} aria-hidden />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1 basis-52">
          <p className="text-xs font-semibold text-slate-600">
            Fotos del producto{" "}
            <span className="font-normal text-slate-400">· Opcional</span>
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            {/* De uno guardado se piden antes las que ya tiene. */}
            <button
              type="button"
              disabled={disabled || preparando || lista.length >= FOTOS_MAXIMAS}
              onClick={() =>
                productId && !value ? setOpen(true) : input.current?.click()
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-teal-700 hover:border-teal-300 disabled:opacity-50"
            >
              {preparando
                ? "Preparando…"
                : lista.length
                  ? "Agregar fotos"
                  : "Subir fotos"}
            </button>
            {lista.length > 0 && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => setOpen(true)}
                className="text-xs text-slate-500 hover:text-teal-700 disabled:opacity-50"
              >
                Ordenar o quitar
              </button>
            )}
            <span className="text-[11px] text-slate-400">
              JPG, PNG o WebP · hasta {FOTOS_MAXIMAS} fotos
            </span>
          </div>
        </div>
      </div>
      <EntradaDeFotos
        referencia={input}
        disabled={disabled}
        onElegir={(archivos) => void agregar(archivos)}
      />
      {error && (
        <p role="alert" className="mt-2 text-xs text-rose-700">
          {error}
        </p>
      )}
      {open && (
        <FotosDialog
          name={props.name}
          iniciales={lista}
          cargar={
            productId && !value
              ? () => getFotos(token, organizationId, productId)
              : undefined
          }
          soloPrincipal={value ? !value.todas : false}
          immediate={false}
          onClose={() => setOpen(false)}
          onCommit={(elegidas) => {
            setError("");
            onChange(elegidas);
          }}
        />
      )}
    </div>
  );
}

/** Marca de la primera foto: la que se ve en las listas y el catálogo. */
function Principal() {
  return (
    <span
      title="Principal"
      className="absolute left-0 top-0 rounded-br-lg bg-teal-700 p-1 text-white"
    >
      <Star size={11} aria-hidden />
    </span>
  );
}

function EntradaDeFotos({
  referencia,
  disabled,
  unaSola = false,
  onElegir,
}: {
  referencia: RefObject<HTMLInputElement | null>;
  disabled: boolean;
  unaSola?: boolean;
  onElegir: (archivos: File[]) => void;
}) {
  return (
    <input
      ref={referencia}
      type="file"
      multiple={!unaSola}
      accept="image/jpeg,image/png,image/webp"
      aria-label="Seleccionar fotos del producto"
      className="hidden"
      disabled={disabled}
      onChange={(event) => {
        const archivos = [...(event.target.files ?? [])];
        event.target.value = "";
        if (archivos.length) onElegir(archivos);
      }}
    />
  );
}

/** Achica las elegidas; una que no se puede abrir no frena a las otras. */
async function prepararFotos(
  archivos: readonly File[],
  yaHay: number,
  maximo = FOTOS_MAXIMAS,
): Promise<{ fotos: Foto[]; error: string }> {
  const fotos: Foto[] = [];
  let error =
    yaHay + archivos.length > maximo
      ? `Entran hasta ${maximo} fotos: se agregaron las primeras.`
      : "";
  for (const archivo of archivos.slice(0, Math.max(0, maximo - yaHay)))
    try {
      fotos.push({ dataUrl: await prepareProductImage(archivo) });
    } catch (causa) {
      error =
        causa instanceof Error ? causa.message : "No se pudo abrir la foto.";
    }
  return { fotos, error };
}

/**
 * Las fotos de un producto (SISTEMA-184): agregar varias, elegir la principal,
 * cambiar el orden (arrastrando o con las flechas) y quitar.
 */
export function FotosDialog({
  name,
  ficha,
  iniciales,
  cargar,
  soloPrincipal = false,
  immediate,
  onClose,
  onCommit,
}: {
  name: string;
  ficha?: DatoFicha[];
  iniciales: readonly Foto[];
  /** Las guardadas. Si falla (sin conexión), se cambia sólo la principal. */
  cargar?: () => Promise<Foto[]>;
  soloPrincipal?: boolean;
  /** Se guarda al aceptar; si no, junto con el producto. */
  immediate: boolean;
  onClose: () => void;
  onCommit: (elegidas: FotosElegidas) => Promise<void> | void;
}) {
  const [antes, setAntes] = useState(iniciales);
  const [fotos, setFotos] = useState(iniciales);
  const [elegida, setElegida] = useState(0);
  const [cargando, setCargando] = useState(Boolean(cargar));
  const [todas, setTodas] = useState(!soloPrincipal);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [arrastrada, setArrastrada] = useState<number>();
  const entrada = useRef<HTMLInputElement>(null);
  const maximo = todas ? FOTOS_MAXIMAS : 1;
  const indice = Math.min(elegida, Math.max(0, fotos.length - 1));
  const trabado = ocupado || cargando;
  useEffect(() => {
    if (!cargar) return;
    let vigente = true;
    cargar()
      .then((lista) => {
        if (!vigente) return;
        setAntes(lista);
        setFotos(lista);
      })
      .catch(() => {
        if (vigente) setTodas(false);
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const agregar = async (archivos: File[]) => {
    setOcupado(true);
    // Sin conexión hay una sola: la nueva la reemplaza.
    const base = todas ? fotos : [];
    const listas = await prepararFotos(archivos, base.length, maximo);
    setError(listas.error);
    if (listas.fotos.length) {
      setFotos([...base, ...listas.fotos]);
      setElegida(base.length);
    }
    setOcupado(false);
  };
  const mover = (de: number, a: number) => {
    setFotos(moverFoto(fotos, de, a));
    setElegida(a);
  };
  const guardar = async () => {
    setOcupado(true);
    setError("");
    try {
      await onCommit({ lista: [...fotos], todas });
      onClose();
    } catch (causa) {
      setError(
        causa instanceof Error
          ? causa.message
          : "No se pudieron guardar las fotos.",
      );
      setOcupado(false);
    }
  };
  return (
    <ImagePreview
      src={fotos[indice]?.dataUrl}
      name={name}
      onClose={onClose}
      busy={ocupado}
      emptyMessage={cargando ? <Espera>Cargando fotos…</Espera> : undefined}
      lado={ficha?.length ? <FichaAlLado datos={ficha} /> : undefined}
      navegar={{ indice, total: fotos.length, ir: setElegida }}
    >
      <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4">
        {fotos.length > 0 && todas && (
          <div className="flex flex-wrap items-center gap-2">
            <ul
              className="flex flex-wrap gap-2"
              aria-label="Orden de las fotos"
            >
              {fotos.map((foto, i) => (
                <li
                  key={foto.id ?? foto.dataUrl}
                  draggable={!trabado}
                  onDragStart={() => setArrastrada(i)}
                  onDragEnd={() => setArrastrada(undefined)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (arrastrada !== undefined) mover(arrastrada, i);
                    setArrastrada(undefined);
                  }}
                  className={arrastrada === i ? "opacity-40" : ""}
                >
                  <button
                    type="button"
                    aria-label={`Foto ${i + 1}${i ? "" : ", principal"}`}
                    aria-pressed={i === indice}
                    onClick={() => setElegida(i)}
                    className={`relative block size-14 overflow-hidden rounded-xl border bg-white p-1 ${i === indice ? "border-teal-600 ring-2 ring-teal-200" : "border-slate-200 hover:border-teal-400"}`}
                  >
                    <img
                      src={foto.dataUrl}
                      alt=""
                      draggable={false}
                      className="h-full w-full object-contain"
                    />
                    {!i && <Principal />}
                  </button>
                </li>
              ))}
            </ul>
            {fotos.length > 1 && (
              <div className="ml-auto flex items-center gap-2">
                <Boton
                  variante="suave"
                  icono={<Star size={15} />}
                  disabled={trabado || !indice}
                  onClick={() => mover(indice, 0)}
                >
                  {indice ? "Hacer principal" : "Es la principal"}
                </Boton>
                {(
                  [
                    [-1, "Mover antes", <ArrowLeft key="a" size={16} />],
                    [1, "Mover después", <ArrowRight key="d" size={16} />],
                  ] as const
                ).map(([paso, texto, icono]) => (
                  <button
                    key={texto}
                    type="button"
                    title={texto}
                    aria-label={texto}
                    disabled={
                      trabado ||
                      indice + paso < 0 ||
                      indice + paso >= fotos.length
                    }
                    onClick={() => mover(indice, indice + paso)}
                    className="grid size-10 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-teal-400 hover:text-teal-700 disabled:opacity-40"
                  >
                    {icono}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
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
            disabled={trabado || (todas && fotos.length >= maximo)}
            onClick={() => entrada.current?.click()}
          >
            {!fotos.length
              ? "Subir fotos"
              : todas
                ? "Agregar fotos"
                : "Cambiar foto"}
          </Boton>
          {fotos.length > 0 && (
            <Boton
              variante="peligro"
              icono={<Trash2 size={15} />}
              disabled={trabado}
              onClick={() => {
                setFotos(fotos.filter((_, i) => i !== indice));
                setError("");
              }}
            >
              Quitar foto
            </Boton>
          )}
          {!mismasFotos(antes, fotos) && (
            <button
              type="button"
              disabled={trabado}
              onClick={() => {
                setFotos(antes);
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
              disabled={ocupado}
              onClick={onClose}
            >
              Cancelar
            </Boton>
            <Boton
              variante="primario"
              icono={<Save size={15} />}
              disabled={trabado || mismasFotos(antes, fotos)}
              onClick={() => void guardar()}
            >
              {ocupado
                ? "Procesando…"
                : immediate
                  ? "Guardar fotos"
                  : "Aplicar"}
            </Boton>
          </div>
        </div>
        <p className="text-xs text-slate-500">
          {todas
            ? `Hasta ${FOTOS_MAXIMAS} fotos JPG, PNG o WebP. La primera es la principal; arrastralas para cambiar el orden.`
            : "Sin conexión se cambia sólo la foto principal."}
          {!immediate && " Se guardan al guardar el producto."}
        </p>
        <EntradaDeFotos
          referencia={entrada}
          disabled={trabado}
          unaSola={!todas}
          onElegir={(archivos) => void agregar(archivos)}
        />
      </div>
    </ImagePreview>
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
