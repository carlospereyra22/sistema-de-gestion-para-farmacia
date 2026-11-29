import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  FileUp,
  GalleryHorizontal,
  Image as ImageIcon,
  Link2,
  Megaphone,
  MoveHorizontal,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";

import { Boton } from "./boton";
import { getCatalogOptions, getCatalogProducts } from "./lib/api";
import {
  avisosCambiaron,
  avisosLimpios,
  DESTINOS_BANNER,
  ESPACIO_AVISOS_REM,
  faltaEnBanner,
  LARGO_AVISO,
  MAX_AVISOS,
  MAX_BANNERS,
  MEDIDA_BANNER,
  SEPARACIONES_AVISO,
  moverBanner,
  ofertasParaBanner,
  textoDestino,
} from "./lib/catalogo-banners";
import {
  borrarBannerCatalogo,
  cambiarBannerCatalogo,
  crearBannerCatalogo,
  getBannersCatalogo,
  getConfiguracionCatalogo,
  guardarConfiguracionCatalogo,
  ordenarBannersCatalogo,
  type BannerCatalogo,
  type SeparacionAvisos,
  type ConfiguracionCatalogo,
  type TipoDestinoBanner,
} from "./lib/catalogo-online-api";
import { getOfertas } from "./lib/ofertas-api";
import { prepareBannerImage } from "./lib/prepare-banner-image";
import { ProductFilterSelect } from "./product-filter-select";
import { SearchableSaleSelect } from "./searchable-sale-select";
import { SeccionVentana, VentanaPopup } from "./ventana-popup";

type Opcion = { value: string; label: string };
type Opciones = Record<
  "OFFER" | "LABORATORY" | "CATEGORY" | "PRODUCT",
  Opcion[]
>;
/** Destinos que se eligen de una lista (no búsqueda ni todas las ofertas). */
type DestinoConLista = keyof Opciones;
const conLista = (tipo: TipoDestinoBanner | ""): tipo is DestinoConLista =>
  tipo === "OFFER" ||
  tipo === "LABORATORY" ||
  tipo === "CATEGORY" ||
  tipo === "PRODUCT";
const NOMBRE_DESTINO: Record<DestinoConLista, string> = {
  OFFER: "Oferta",
  LABORATORY: "Laboratorio",
  CATEGORY: "Categoría",
  PRODUCT: "Producto",
};

const campo =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100";

/**
 * Vitrina del catálogo online (SISTEMA-124): las franjas de aviso y los
 * banners que ven los clientes arriba del catálogo. Cada banner puede llevar
 * a una oferta, todas las ofertas, un producto, un laboratorio, una categoría
 * o una búsqueda.
 */
export function CatalogoVitrina({
  token,
  organizationId,
  onError,
}: {
  token: string;
  organizationId: string;
  onError: (message: string) => void;
}) {
  const [config, setConfig] = useState<ConfiguracionCatalogo>();
  // Franjas de aviso: siempre al menos un campo para escribir.
  const [avisos, setAvisos] = useState<string[]>([""]);
  const [separacion, setSeparacion] = useState<SeparacionAvisos>("NORMAL");
  const [banners, setBanners] = useState<BannerCatalogo[]>();
  const [opciones, setOpciones] = useState<Opciones>({
    OFFER: [],
    LABORATORY: [],
    CATEGORY: [],
    PRODUCT: [],
  });
  const [editando, setEditando] = useState<BannerCatalogo | "nuevo">();
  const [ocupado, setOcupado] = useState(false);
  const [borrando, setBorrando] = useState("");
  const [listo, setListo] = useState("");

  const falla = (cause: unknown) =>
    onError(cause instanceof Error ? cause.message : String(cause));

  useEffect(() => {
    const fallar = (cause: unknown) =>
      onError(cause instanceof Error ? cause.message : String(cause));
    void getConfiguracionCatalogo(token, organizationId)
      .then((datos) => {
        setConfig(datos);
        setAvisos(datos.announcements.length ? datos.announcements : [""]);
        setSeparacion(datos.announcementSpacing);
      })
      .catch(fallar);
    void getBannersCatalogo(token, organizationId)
      .then(setBanners)
      .catch(fallar);
    void Promise.all([
      getCatalogOptions(token, organizationId),
      getOfertas(token, organizationId),
      // Para el banner de un producto solo.
      getCatalogProducts(token, organizationId),
    ])
      .then(([catalogo, ofertas, productos]) =>
        setOpciones({
          OFFER: ofertasParaBanner(ofertas),
          LABORATORY: catalogo.laboratories
            .map((l) => ({ value: l.id, label: l.name }))
            .sort((a, b) => a.label.localeCompare(b.label, "es")),
          CATEGORY: catalogo.categories
            .map((c) => ({ value: c.id, label: c.path ?? c.name }))
            .sort((a, b) => a.label.localeCompare(b.label, "es")),
          // Los de venta bajo receta no se publican: no pueden ser destino.
          PRODUCT: productos
            .filter((p) => p.active && !p.prescriptionRequired)
            .map((p) => ({
              value: p.id,
              label: [p.name, p.presentation, p.barcodes[0]?.code]
                .filter(Boolean)
                .join(" · "),
            }))
            .sort((a, b) => a.label.localeCompare(b.label, "es")),
        }),
      )
      .catch(fallar);
  }, [token, organizationId, onError]);

  const nombres = useMemo(
    () =>
      new Map(
        [
          ...opciones.OFFER,
          ...opciones.LABORATORY,
          ...opciones.CATEGORY,
          ...opciones.PRODUCT,
        ].map((o) => [o.value, o.label] as const),
      ),
    [opciones],
  );

  if (!config || !banners)
    return <p className="p-6 text-sm text-slate-500">Cargando vitrina…</p>;

  if (!config.exists)
    return (
      <p className="mx-auto w-full max-w-4xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        Primero guardá la configuración del catálogo (pestaña Configuración).
      </p>
    );

  const guardarAviso = async () => {
    setOcupado(true);
    try {
      const guardado = await guardarConfiguracionCatalogo(
        token,
        organizationId,
        {
          slug: config.slug,
          branchId: config.branchId,
          published: config.published,
          displayName: config.displayName,
          requireLogin: config.requireLogin,
          showPricesPublic: config.showPricesPublic,
          showOutOfStock: config.showOutOfStock,
          priceListId: config.priceListId,
          pickupEnabled: config.pickupEnabled,
          deliveryEnabled: config.deliveryEnabled,
          deductStockOnDelivery: config.deductStockOnDelivery,
          announcements: avisosLimpios(avisos),
          announcementSpacing: separacion,
        },
      );
      setConfig(guardado);
      setAvisos(guardado.announcements.length ? guardado.announcements : [""]);
      setSeparacion(guardado.announcementSpacing);
      setListo("Avisos guardados.");
    } catch (cause) {
      falla(cause);
    } finally {
      setOcupado(false);
    }
  };

  const mover = async (indice: number, paso: -1 | 1) => {
    const nuevo = moverBanner(banners, indice, paso);
    setOcupado(true);
    try {
      const ordenados = await ordenarBannersCatalogo(
        token,
        organizationId,
        nuevo.map((b) => b.id),
      );
      // La respuesta no trae las imágenes: se conservan las que ya están.
      const imagenes = new Map(banners.map((b) => [b.id, b.image]));
      setBanners(ordenados.map((b) => ({ ...b, image: imagenes.get(b.id) })));
    } catch (cause) {
      falla(cause);
    } finally {
      setOcupado(false);
    }
  };

  const borrar = async (id: string) => {
    setOcupado(true);
    try {
      await borrarBannerCatalogo(token, organizationId, id);
      setBanners(await getBannersCatalogo(token, organizationId));
      setBorrando("");
    } catch (cause) {
      falla(cause);
    } finally {
      setOcupado(false);
    }
  };

  const avisoCambio =
    avisosCambiaron(avisos, config.announcements) ||
    separacion !== config.announcementSpacing;
  const escritos = avisosLimpios(avisos);
  const cambiarAviso = (indice: number, texto: string) => {
    setListo("");
    setAvisos(avisos.map((a, i) => (i === indice ? texto : a)));
  };
  const quitarAviso = (indice: number) => {
    setListo("");
    const quedan = avisos.filter((_, i) => i !== indice);
    setAvisos(quedan.length ? quedan : [""]);
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 overflow-auto">
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-800">
              <Megaphone size={18} className="text-teal-700" aria-hidden />
              Franjas de aviso
              <span className="text-sm font-normal text-slate-500">
                {escritos.length} de {MAX_AVISOS}
              </span>
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Pasan en una cinta corrida arriba de todo el catálogo: "Envío
              gratis los lunes", "Abierto las 24 horas". Sin ninguna, no se
              muestra.
            </p>
          </div>
          <Boton
            variante="primario"
            icono={<Save size={15} />}
            disabled={ocupado || !avisoCambio}
            onClick={() => void guardarAviso()}
          >
            Guardar avisos
          </Boton>
        </div>
        <ol className="mt-3 flex flex-col gap-2">
          {avisos.map((aviso, indice) => (
            <li key={indice} className="flex items-center gap-2">
              <span className="w-5 shrink-0 text-right text-xs font-semibold text-slate-400">
                {indice + 1}
              </span>
              <input
                aria-label={`Texto del aviso ${indice + 1}`}
                className={`${campo} min-w-0 flex-1`}
                value={aviso}
                maxLength={LARGO_AVISO}
                placeholder="Escribí el aviso"
                onChange={(event) => cambiarAviso(indice, event.target.value)}
              />
              <button
                type="button"
                aria-label={`Quitar el aviso ${indice + 1}`}
                disabled={ocupado || (avisos.length === 1 && !aviso)}
                onClick={() => quitarAviso(indice)}
                className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
              >
                <Trash2 size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ol>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 pl-7">
          <Boton
            variante="suave"
            icono={<Plus size={15} />}
            disabled={ocupado || avisos.length >= MAX_AVISOS}
            onClick={() => {
              setListo("");
              setAvisos([...avisos, ""]);
            }}
          >
            Agregar aviso
          </Boton>
          <div className="flex items-center gap-2 text-sm text-slate-600">
            Separación entre avisos
            <div className="w-44">
              <ProductFilterSelect
                compact
                label="Separación entre avisos"
                value={separacion}
                icon={<MoveHorizontal size={16} aria-hidden />}
                options={SEPARACIONES_AVISO}
                onChange={(valor) => {
                  setListo("");
                  setSeparacion(valor as SeparacionAvisos);
                }}
              />
            </div>
          </div>
        </div>
        {escritos.length ? (
          <div
            aria-label="Vista previa de la franja"
            className="mt-3 flex overflow-hidden whitespace-nowrap rounded-lg bg-teal-800 py-2 text-sm font-semibold text-white"
          >
            {escritos.map((aviso, indice) => (
              <span
                key={indice}
                style={{
                  gap: `${ESPACIO_AVISOS_REM[separacion]}rem`,
                  paddingLeft: `${ESPACIO_AVISOS_REM[separacion]}rem`,
                }}
                className="flex shrink-0 items-center"
              >
                {aviso}
                <span className="size-1.5 rounded-full bg-white/60" />
              </span>
            ))}
          </div>
        ) : null}
        {listo ? (
          <p role="status" className="mt-2 text-sm text-emerald-700">
            {listo}
          </p>
        ) : null}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-800">
              <GalleryHorizontal
                size={18}
                className="text-teal-700"
                aria-hidden
              />
              Banners
              <span className="text-sm font-normal text-slate-500">
                {banners.length} de {MAX_BANNERS}
              </span>
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Pasan solos arriba del catálogo, en este orden. Medida
              recomendada: {MEDIDA_BANNER.ancho} × {MEDIDA_BANNER.alto} px.
            </p>
          </div>
          <Boton
            variante="suave"
            icono={<Plus size={15} />}
            disabled={ocupado || banners.length >= MAX_BANNERS}
            onClick={() => setEditando("nuevo")}
          >
            Agregar banner
          </Boton>
        </div>

        {banners.length ? (
          <ol className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
            {banners.map((banner, indice) => (
              <li
                key={banner.id}
                className="flex flex-wrap items-center gap-3 py-3"
              >
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    aria-label={`Subir ${banner.title}`}
                    disabled={ocupado || indice === 0}
                    onClick={() => void mover(indice, -1)}
                    className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ArrowUp size={16} aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={`Bajar ${banner.title}`}
                    disabled={ocupado || indice === banners.length - 1}
                    onClick={() => void mover(indice, 1)}
                    className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ArrowDown size={16} aria-hidden />
                  </button>
                </div>
                {banner.image ? (
                  <img
                    src={banner.image}
                    alt=""
                    className="aspect-[3/1] w-44 shrink-0 rounded-lg border border-slate-200 object-cover"
                  />
                ) : (
                  <span className="grid aspect-[3/1] w-44 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400">
                    <ImageIcon size={20} aria-hidden />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {banner.title}
                  </p>
                  <p className="flex items-center gap-1.5 truncate text-xs text-slate-500">
                    <Link2 size={13} aria-hidden className="shrink-0" />
                    {textoDestino(banner.linkType, banner.linkValue, nombres)}
                  </p>
                </div>
                {borrando === banner.id ? (
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-slate-600">¿Lo borrás?</span>
                    <Boton
                      icono={<X size={15} />}
                      disabled={ocupado}
                      onClick={() => setBorrando("")}
                    >
                      No
                    </Boton>
                    <Boton
                      variante="peligro"
                      icono={<Trash2 size={15} />}
                      disabled={ocupado}
                      onClick={() => void borrar(banner.id)}
                    >
                      Borrar
                    </Boton>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Boton
                      icono={<Pencil size={15} />}
                      disabled={ocupado}
                      onClick={() => setEditando(banner)}
                    >
                      Editar
                    </Boton>
                    <button
                      type="button"
                      aria-label={`Borrar ${banner.title}`}
                      disabled={ocupado}
                      onClick={() => setBorrando(banner.id)}
                      className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                    >
                      <Trash2 size={17} aria-hidden />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
            Todavía no hay banners. Agregá el primero: una publicidad de un
            laboratorio o las ofertas de la semana.
          </p>
        )}
      </section>

      {editando ? (
        <EditorBanner
          banner={editando === "nuevo" ? undefined : editando}
          opciones={opciones}
          onCerrar={() => setEditando(undefined)}
          onGuardar={async (datos) => {
            if (editando === "nuevo") {
              if (!datos.image) return;
              await crearBannerCatalogo(token, organizationId, {
                ...datos,
                image: datos.image,
              });
            } else
              await cambiarBannerCatalogo(token, organizationId, editando.id, {
                ...datos,
                expectedUpdatedAt: editando.updatedAt,
              });
            setBanners(await getBannersCatalogo(token, organizationId));
            setEditando(undefined);
          }}
        />
      ) : null}
    </div>
  );
}

function EditorBanner({
  banner,
  opciones,
  onCerrar,
  onGuardar,
}: {
  banner?: BannerCatalogo;
  opciones: Opciones;
  onCerrar: () => void;
  onGuardar: (datos: {
    title: string;
    linkType: TipoDestinoBanner | null;
    linkValue: string | null;
    image?: string;
  }) => Promise<void>;
}) {
  const archivo = useRef<HTMLInputElement>(null);
  const [imagen, setImagen] = useState<string>();
  const [title, setTitle] = useState(banner?.title ?? "");
  const [linkType, setLinkType] = useState<TipoDestinoBanner | "">(
    banner?.linkType ?? "",
  );
  const [linkValue, setLinkValue] = useState(banner?.linkValue ?? "");
  const [preparando, setPreparando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const vistaPrevia = imagen ?? banner?.image;
  const falta = faltaEnBanner({
    title,
    linkType,
    linkValue,
    tieneImagen: Boolean(vistaPrevia),
  });

  const elegir = async (file: File | undefined) => {
    if (!file) return;
    setPreparando(true);
    setError("");
    try {
      setImagen(await prepareBannerImage(file));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPreparando(false);
      if (archivo.current) archivo.current.value = "";
    }
  };

  const guardar = async () => {
    if (falta) {
      setError(falta);
      return;
    }
    setGuardando(true);
    setError("");
    try {
      await onGuardar({
        title,
        linkType: linkType || null,
        linkValue:
          linkType && linkType !== "ALL_OFFERS" ? linkValue.trim() : null,
        ...(imagen ? { image: imagen } : {}),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setGuardando(false);
    }
  };

  return (
    <VentanaPopup
      titulo={banner ? "Editar banner" : "Agregar banner"}
      subtitulo="Lo ven los clientes arriba del catálogo."
      icono={<GalleryHorizontal size={20} />}
      ocupado={guardando}
      onCerrar={onCerrar}
      pie={
        <>
          {error ? (
            <p role="alert" className="mr-auto text-sm text-rose-700">
              {error}
            </p>
          ) : null}
          <Boton
            icono={<X size={15} />}
            tecla="Esc"
            disabled={guardando}
            onClick={onCerrar}
          >
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Save size={15} />}
            disabled={guardando || preparando}
            onClick={() => void guardar()}
          >
            Guardar banner
          </Boton>
        </>
      }
    >
      <SeccionVentana
        titulo="Imagen"
        icono={<ImageIcon size={18} />}
        accion={
          <Boton
            variante="suave"
            icono={<FileUp size={15} />}
            disabled={preparando || guardando}
            onClick={() => archivo.current?.click()}
          >
            {vistaPrevia ? "Cambiar imagen" : "Elegir imagen"}
          </Boton>
        }
      >
        <input
          ref={archivo}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Imagen del banner"
          className="hidden"
          onChange={(event) => void elegir(event.target.files?.[0])}
        />
        {vistaPrevia ? (
          <img
            src={vistaPrevia}
            alt="Vista previa del banner"
            className="aspect-[3/1] w-full rounded-xl border border-slate-200 object-cover"
          />
        ) : (
          <button
            type="button"
            onClick={() => archivo.current?.click()}
            className="flex aspect-[3/1] w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 text-sm text-slate-500 hover:border-teal-400 hover:text-teal-700"
          >
            <FileUp size={22} aria-hidden />
            {preparando
              ? "Preparando la imagen…"
              : "Elegí una imagen JPG, PNG o WebP"}
          </button>
        )}
        <p className="mt-2 text-xs text-slate-500">
          Apaisada, {MEDIDA_BANNER.ancho} × {MEDIDA_BANNER.alto} px (3 a 1). Si
          es más alta se recorta arriba y abajo: dejá el texto importante en el
          centro.
        </p>
      </SeccionVentana>

      <SeccionVentana titulo="Datos" icono={<Link2 size={18} />}>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">
            Nombre
            <span className="block text-xs font-normal text-slate-500">
              Lo leen quienes no ven la imagen.
            </span>
            <input
              className={`${campo} mt-1`}
              value={title}
              maxLength={80}
              placeholder="Semana de protección solar"
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <div className="text-sm font-medium text-slate-700">
            Al tocarlo lleva a
            <span className="block text-xs font-normal text-slate-500">
              El cliente ve esos productos en el catálogo.
            </span>
            <div className="mt-1">
              <ProductFilterSelect
                compact
                label="A dónde lleva"
                value={linkType}
                icon={<Link2 size={16} aria-hidden />}
                options={DESTINOS_BANNER}
                onChange={(valor) => {
                  setLinkType(valor as TipoDestinoBanner | "");
                  setLinkValue("");
                }}
              />
            </div>
          </div>
          {linkType === "SEARCH" ? (
            <label className="text-sm font-medium text-slate-700 md:col-span-2">
              Qué se busca
              <input
                className={`${campo} mt-1`}
                value={linkValue}
                maxLength={80}
                placeholder="protector solar"
                onChange={(event) => setLinkValue(event.target.value)}
              />
            </label>
          ) : linkType === "ALL_OFFERS" ? (
            <p className="text-xs text-slate-500 md:col-span-2">
              Abre el apartado Ofertas del catálogo con todas las vigentes. Si
              no hay ninguna, el banner se ve igual pero no lleva a ningún lado.
            </p>
          ) : conLista(linkType) ? (
            <div className="text-sm font-medium text-slate-700 md:col-span-2">
              {NOMBRE_DESTINO[linkType]}
              {linkType === "PRODUCT" ? (
                <span className="block text-xs font-normal text-slate-500">
                  Al tocarlo se abre la ficha del producto para agregarlo al
                  carrito. Los de venta bajo receta no se publican.
                </span>
              ) : null}
              {opciones[linkType].length ? (
                <div className="mt-1">
                  <SearchableSaleSelect
                    compact
                    floatingOptions
                    label={`${NOMBRE_DESTINO[linkType]} del banner`}
                    placeholder={
                      linkType === "PRODUCT"
                        ? "Buscá por nombre o código"
                        : "Buscá por nombre"
                    }
                    maxResults={linkType === "PRODUCT" ? 50 : undefined}
                    value={linkValue}
                    options={opciones[linkType]}
                    onChange={setLinkValue}
                  />
                </div>
              ) : (
                <p className="mt-1 text-xs font-normal text-amber-700">
                  {linkType === "OFFER"
                    ? "No hay ofertas del catálogo online. Creá una en Ofertas con canal Catálogo online o Ambos."
                    : "No hay ninguna cargada todavía."}
                </p>
              )}
            </div>
          ) : null}
        </div>
      </SeccionVentana>
    </VentanaPopup>
  );
}
