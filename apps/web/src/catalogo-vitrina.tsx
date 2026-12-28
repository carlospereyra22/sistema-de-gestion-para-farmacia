import { useEffect, useMemo, useRef, useState } from "react";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";
import {
  ArrowDown,
  ArrowUp,
  BadgePercent,
  Check,
  FileUp,
  GalleryHorizontal,
  Image as ImageIcon,
  Link2,
  Megaphone,
  MoveHorizontal,
  Pencil,
  Plus,
  Save,
  Smartphone,
  Tag,
  Trash2,
  Users,
  X,
} from "lucide-react";

import { Boton } from "./boton";
import { useTextosDelRubro } from "./lib/empresas";
import {
  alternarElegido,
  avisosCambiaron,
  avisosLimpios,
  destinoEnEditor,
  destinoParaGuardar,
  DESTINOS_BANNER,
  ESPACIO_AVISOS_REM,
  faltaEnBanner,
  LARGO_AVISO,
  MAX_AVISOS,
  MAX_BANNERS,
  MAX_DESTINOS,
  MEDIDA_BANNER,
  MEDIDA_BANNER_CELULAR,
  ENCUADRES_CELULAR,
  SEPARACIONES_AVISO,
  moverBanner,
  textoDestino,
  type DestinoEnEditor,
  type TipoEnEditor,
} from "./lib/catalogo-banners";
import {
  borrarBannerCatalogo,
  cambiarBannerCatalogo,
  crearBannerCatalogo,
  getBannersCatalogo,
  getConfiguracionCatalogo,
  getGruposDeClientes,
  guardarConfiguracionCatalogo,
  ordenarBannersCatalogo,
  type BannerCatalogo,
  type SeparacionAvisos,
  type ConfiguracionCatalogo,
  type DatosBanner,
  type EncuadreCelular,
  type GrupoDeClientes,
} from "./lib/catalogo-online-api";
import { ElegirGrupos } from "./elegir-grupos";
import {
  confirmadoVacio,
  opcionesDeDestino,
  OPCIONES_SIN_LEER,
  useProductosDeDestino,
  type Opcion,
  type Opciones,
  type ProductosDeDestino,
} from "./lib/opciones-destino";
import { prepareBannerImage } from "./lib/prepare-banner-image";
import { ProductFilterSelect } from "./product-filter-select";
import { SearchableSaleSelect } from "./searchable-sale-select";
import { StatusToast } from "./status-toast";
import { SeccionVentana, VentanaPopup } from "./ventana-popup";
import { SinRespuesta } from "./sin-respuesta";
import { useReintento } from "./lib/use-reintento";

const SIN_GRUPOS: GrupoDeClientes[] = [];

/** Destinos que se buscan y suman de a uno (SISTEMA-125). */
type DestinoConBuscador = "LABORATORY" | "CATEGORY" | "PRODUCT";
const conBuscador = (tipo: TipoEnEditor): tipo is DestinoConBuscador =>
  tipo === "LABORATORY" || tipo === "CATEGORY" || tipo === "PRODUCT";
const NOMBRE_DESTINO: Record<DestinoConBuscador, string> = {
  LABORATORY: "Laboratorios",
  CATEGORY: "Categorías",
  PRODUCT: "Productos",
};

const campo =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100";

/**
 * Vitrina del catálogo online (SISTEMA-124): las franjas de aviso y los
 * banners que ven los clientes arriba del catálogo. Cada banner puede llevar
 * a una oferta, todas las ofertas, un producto, un laboratorio, una categoría
 * o una búsqueda. Las dos partes se usan también en el editor del diseño
 * (SISTEMA-139, pestaña Catálogo).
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
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 overflow-auto">
      <AvisosCatalogo
        token={token}
        organizationId={organizationId}
        onError={onError}
      />
      <BannersCatalogo
        token={token}
        organizationId={organizationId}
        onError={onError}
      />
    </div>
  );
}

type PropsParte = {
  token: string;
  organizationId: string;
  onError: (message: string) => void;
  /** Para el panel angosto del editor del diseño: sin el título de la tarjeta. */
  compacto?: boolean;
  /** Los avisos van en la cinta de la barra de arriba, que tiene la suya. */
  sinSeparacion?: boolean;
  /** Después de guardar algo (el editor refresca su vista previa). */
  onGuardado?: () => void;
};

/** Las franjas de aviso: textos y separación. Se guardan al momento. */
export function AvisosCatalogo({
  token,
  organizationId,
  onError,
  sinSeparacion = false,
  compacto = false,
  onGuardado,
}: PropsParte) {
  const [config, setConfig] = useRecordado<ConfiguracionCatalogo>(
    "configuracion-del-catalogo",
  );
  const [inicial] = useState(config);
  // Siempre al menos un campo para escribir.
  // Lo escrito sin guardar sigue al ir a otra pantalla y volver (SISTEMA-194).
  const [borrador, setBorrador] = useEnPantalla<
    { avisos: string[]; separacion: SeparacionAvisos } | undefined
  >(compacto ? undefined : "vitrina.avisos", undefined);
  const [avisos, setAvisos] = useState<string[]>(
    () =>
      borrador?.avisos ??
      (inicial?.announcements.length ? inicial.announcements : [""]),
  );
  const [separacion, setSeparacion] = useState<SeparacionAvisos>(
    borrador?.separacion ?? inicial?.announcementSpacing ?? "NORMAL",
  );
  useEffect(() => {
    if (config)
      setBorrador(
        avisosCambiaron(avisos, config.announcements) ||
          separacion !== config.announcementSpacing
          ? { avisos, separacion }
          : undefined,
      );
  }, [config, avisos, separacion, setBorrador]);
  const [ocupado, setOcupado] = useState(false);
  const [listo, setListo] = useState("");
  const { fallo, setFallo, intento, reintentar } = useReintento();

  useEffect(() => {
    void getConfiguracionCatalogo(token, organizationId)
      .then((datos) => {
        setConfig(datos);
        // Lo que ya se empezó a escribir no se pisa con la respuesta.
        setAvisos((escritos) =>
          avisosCambiaron(escritos, inicial?.announcements ?? [])
            ? escritos
            : datos.announcements.length
              ? datos.announcements
              : [""],
        );
        setSeparacion((elegida) =>
          elegida === (inicial?.announcementSpacing ?? "NORMAL")
            ? datos.announcementSpacing
            : elegida,
        );
      })
      .catch((cause: unknown) => {
        setFallo(true);
        onError(cause instanceof Error ? cause.message : String(cause));
      });
  }, [token, organizationId, onError, inicial, setConfig, intento, setFallo]);

  if (!config)
    return (
      // En la pantalla guarda el lugar: los banners de abajo no saltan.
      <div
        className={
          compacto
            ? undefined
            : "min-h-56 rounded-xl border border-slate-200 bg-white p-4"
        }
      >
        {fallo ? (
          <p className="p-6 text-center">
            <SinRespuesta onReintentar={reintentar} />
          </p>
        ) : (
          <p className="aparece-si-tarda p-2 text-sm text-slate-500">
            Cargando avisos…
          </p>
        )}
      </div>
    );
  if (!config.exists)
    return (
      <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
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
          showPrescription: config.showPrescription,
          prescriptionDelivery: config.prescriptionDelivery,
          showOutOfStock: config.showOutOfStock,
          priceListId: config.priceListId,
          pickupEnabled: config.pickupEnabled,
          deliveryEnabled: config.deliveryEnabled,
          deductStockOnDelivery: config.deductStockOnDelivery,
          allowOutOfStock: config.allowOutOfStock,
          announcements: avisosLimpios(avisos),
          announcementSpacing: separacion,
        },
      );
      setConfig(guardado);
      setAvisos(guardado.announcements.length ? guardado.announcements : [""]);
      setSeparacion(guardado.announcementSpacing);
      setListo("Avisos guardados.");
      onGuardado?.();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setOcupado(false);
    }
  };

  const avisoCambio =
    avisosCambiaron(avisos, config.announcements) ||
    separacion !== config.announcementSpacing;
  const escritos = avisosLimpios(avisos);
  const cambiarAviso = (indice: number, texto: string) => {
    setAvisos(avisos.map((a, i) => (i === indice ? texto : a)));
  };
  const quitarAviso = (indice: number) => {
    const quedan = avisos.filter((_, i) => i !== indice);
    setAvisos(quedan.length ? quedan : [""]);
  };
  const botonGuardar = (
    <Boton
      variante="primario"
      icono={<Save size={15} />}
      disabled={ocupado || !avisoCambio}
      onClick={() => void guardarAviso()}
    >
      Guardar avisos
    </Boton>
  );

  return (
    <section
      aria-label="Franjas de aviso"
      className={
        compacto
          ? "flex flex-col"
          : "rounded-xl border border-slate-200 bg-white p-4"
      }
    >
      {compacto ? null : (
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
          {botonGuardar}
        </div>
      )}
      <ol className={`flex flex-col gap-2 ${compacto ? "" : "mt-3"}`}>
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
      {compacto ? (
        // Panel angosto del editor: cada cosa en su renglón, a todo el ancho,
        // para que nada quede cortado.
        <div className="mt-3 flex flex-col gap-3">
          <Boton
            variante="suave"
            icono={<Plus size={15} />}
            disabled={ocupado || avisos.length >= MAX_AVISOS}
            onClick={() => setAvisos([...avisos, ""])}
            className="justify-center"
          >
            {avisos.length >= MAX_AVISOS
              ? `Hasta ${MAX_AVISOS} avisos`
              : `Agregar aviso (${escritos.length} de ${MAX_AVISOS})`}
          </Boton>
          {sinSeparacion ? null : (
            <div className="text-sm font-medium text-slate-700">
              <p>Separación entre avisos</p>
              <div className="mt-1">
                <ProductFilterSelect
                  compact
                  flotante
                  label="Separación entre avisos"
                  value={separacion}
                  icon={<MoveHorizontal size={16} aria-hidden />}
                  options={SEPARACIONES_AVISO}
                  onChange={(valor) => setSeparacion(valor as SeparacionAvisos)}
                />
              </div>
            </div>
          )}
          {avisoCambio ? (
            <Boton
              variante="primario"
              icono={<Save size={15} />}
              disabled={ocupado}
              onClick={() => void guardarAviso()}
              className="justify-center"
            >
              {ocupado ? "Guardando…" : "Guardar avisos"}
            </Boton>
          ) : (
            <p className="flex items-center justify-center gap-1.5 text-sm text-emerald-700">
              <Check size={15} aria-hidden /> Avisos guardados
            </p>
          )}
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 pl-7">
          <Boton
            variante="suave"
            icono={<Plus size={15} />}
            disabled={ocupado || avisos.length >= MAX_AVISOS}
            onClick={() => setAvisos([...avisos, ""])}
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
                onChange={(valor) => setSeparacion(valor as SeparacionAvisos)}
              />
            </div>
          </div>
        </div>
      )}
      {compacto ? null : escritos.length ? (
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
      {/* Lo guardado se avisa como en el resto del sistema (SISTEMA-125). */}
      {listo ? (
        <StatusToast key={listo} message={listo} onClose={() => setListo("")} />
      ) : null}
    </section>
  );
}

/** Los banners del carrusel: agregar, editar, ordenar y borrar, al momento. */
export function BannersCatalogo({
  token,
  organizationId,
  onError,
  compacto = false,
  onGuardado,
}: PropsParte) {
  const t = useTextosDelRubro();
  const [banners, setBanners] = useRecordado<BannerCatalogo[]>("banners");
  const [opciones, setOpciones] = useState<Opciones>(OPCIONES_SIN_LEER);
  const [editando, setEditando] = useState<BannerCatalogo | "nuevo">();
  // Grupos de clientes para dirigir cada banner (SISTEMA-127).
  const [leidasGrupos, setGrupos] =
    useRecordado<GrupoDeClientes[]>("grupos-de-clientes");
  const grupos = leidasGrupos ?? SIN_GRUPOS;
  const [ocupado, setOcupado] = useState(false);
  const [borrando, setBorrando] = useState("");
  const [listo, setListo] = useState("");

  const falla = (cause: unknown) =>
    onError(cause instanceof Error ? cause.message : String(cause));
  const { fallo, setFallo, intento, reintentar } = useReintento();

  useEffect(() => {
    const fallar = (cause: unknown) =>
      onError(cause instanceof Error ? cause.message : String(cause));
    void getBannersCatalogo(token, organizationId)
      .then(setBanners)
      .catch((cause: unknown) => {
        setFallo(true);
        fallar(cause);
      });
    // Sin grupos (o sin poder verlos) el banner va a todos.
    void getGruposDeClientes(token, organizationId)
      .then(setGrupos)
      .catch(() => setGrupos([]));
    void opcionesDeDestino(token, organizationId)
      .then(setOpciones)
      .catch(fallar);
  }, [
    token,
    organizationId,
    onError,
    setBanners,
    setGrupos,
    intento,
    setFallo,
  ]);

  // Los productos se buscan en el servidor (SISTEMA-180); de los banners
  // guardados sólo hace falta el nombre.
  const productosDeDestino = useProductosDeDestino(token, organizationId);
  const { asegurar: asegurarProductos } = productosDeDestino;
  useEffect(() => {
    if (!banners) return;
    asegurarProductos(
      banners
        .filter(({ linkType }) => linkType === "PRODUCT")
        .flatMap((banner) => destinoEnEditor(banner).elegidos),
    );
  }, [banners, asegurarProductos]);
  const conProductos = useMemo<Opciones>(
    () => ({ ...opciones, PRODUCT: productosDeDestino.opciones }),
    [opciones, productosDeDestino.opciones],
  );
  const nombres = useMemo(
    () =>
      new Map(
        [
          ...conProductos.OFFER,
          ...conProductos.LABORATORY,
          ...conProductos.CATEGORY,
          ...conProductos.PRODUCT,
        ].map((o) => [o.value, o.label] as const),
      ),
    [conProductos],
  );

  if (!banners && fallo)
    return (
      <p className="p-6 text-center">
        <SinRespuesta onReintentar={reintentar} />
      </p>
    );
  if (!banners)
    return (
      <p className="aparece-si-tarda p-2 text-sm text-slate-500">
        Cargando banners…
      </p>
    );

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
      onGuardado?.();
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
      setListo("Banner borrado.");
      onGuardado?.();
    } catch (cause) {
      falla(cause);
    } finally {
      setOcupado(false);
    }
  };

  const botonAgregar = (
    <Boton
      variante="suave"
      icono={<Plus size={15} />}
      disabled={ocupado || banners.length >= MAX_BANNERS}
      onClick={() => setEditando("nuevo")}
      className={compacto ? "justify-center" : undefined}
    >
      Agregar banner
    </Boton>
  );

  return (
    <section
      aria-label="Banners"
      className={
        compacto
          ? "flex flex-col gap-3"
          : "rounded-xl border border-slate-200 bg-white p-4"
      }
    >
      {compacto ? (
        <p className="text-xs text-slate-500">
          {banners.length} de {MAX_BANNERS}. Medida recomendada:{" "}
          {MEDIDA_BANNER.ancho} × {MEDIDA_BANNER.alto} px.
        </p>
      ) : (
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
          {botonAgregar}
        </div>
      )}

      {banners.length ? (
        <ol
          className={
            compacto
              ? "flex flex-col gap-2"
              : "mt-4 divide-y divide-slate-100 border-t border-slate-100"
          }
        >
          {banners.map((banner, indice) => {
            const flechas = (
              <div className={`flex gap-1 ${compacto ? "" : "flex-col"}`}>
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
            );
            const foto = banner.image ? (
              <img
                src={banner.image}
                alt=""
                className={`aspect-[3/1] shrink-0 rounded-lg border border-slate-200 object-cover ${
                  compacto ? "w-full" : "w-44"
                }`}
              />
            ) : (
              <span
                className={`grid aspect-[3/1] shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400 ${
                  compacto ? "w-full" : "w-44"
                }`}
              >
                <ImageIcon size={20} aria-hidden />
              </span>
            );
            const datos = (
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-800">
                  {banner.title}
                </p>
                <p className="flex items-center gap-1.5 truncate text-xs text-slate-500">
                  <Link2 size={13} aria-hidden className="shrink-0" />
                  {textoDestino(banner, nombres, t)}
                </p>
              </div>
            );
            const acciones =
              borrando === banner.id ? (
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
              );
            return compacto ? (
              <li
                key={banner.id}
                className="flex flex-col gap-2 rounded-xl p-2 ring-1 ring-slate-200"
              >
                {foto}
                {datos}
                <div className="flex items-center justify-between gap-2">
                  {flechas}
                  {acciones}
                </div>
              </li>
            ) : (
              <li
                key={banner.id}
                className="flex flex-wrap items-center gap-3 py-3"
              >
                {flechas}
                {foto}
                {datos}
                {acciones}
              </li>
            );
          })}
        </ol>
      ) : (
        <p
          className={`rounded-xl border border-dashed border-slate-300 text-center text-sm text-slate-500 ${
            compacto ? "p-4" : "mt-4 p-6"
          }`}
        >
          {t(
            "Todavía no hay banners. Agregá el primero: una publicidad de un laboratorio o las ofertas de la semana.",
          )}
        </p>
      )}
      {compacto ? botonAgregar : null}

      {editando ? (
        <EditorBanner
          banner={editando === "nuevo" ? undefined : editando}
          opciones={conProductos}
          productos={productosDeDestino}
          grupos={grupos}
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
            setListo(
              editando === "nuevo" ? "Banner agregado." : "Banner guardado.",
            );
            setEditando(undefined);
            onGuardado?.();
          }}
        />
      ) : null}
      {listo ? (
        <StatusToast key={listo} message={listo} onClose={() => setListo("")} />
      ) : null}
    </section>
  );
}

function EditorBanner({
  banner,
  opciones,
  productos,
  grupos,
  onCerrar,
  onGuardar,
}: {
  banner?: BannerCatalogo;
  opciones: Opciones;
  /** Para buscar en el servidor los productos de destino. */
  productos: ProductosDeDestino;
  grupos: GrupoDeClientes[];
  onCerrar: () => void;
  onGuardar: (datos: DatosBanner) => Promise<void>;
}) {
  const t = useTextosDelRubro();
  const archivo = useRef<HTMLInputElement>(null);
  const archivoCelular = useRef<HTMLInputElement>(null);
  const [imagen, setImagen] = useState<string>();
  // Imagen para celular (SISTEMA-140): undefined, sin cambios; null, quitada.
  const [celular, setCelular] = useState<string | null>();
  const [encuadre, setEncuadre] = useState<EncuadreCelular>(
    banner?.mobileFit ?? "IZQUIERDA",
  );
  const posicion =
    ENCUADRES_CELULAR.find((e) => e.valor === encuadre)?.posicion ??
    "object-left";
  const [title, setTitle] = useState(banner?.title ?? "");
  // A dónde lleva: uno o varios (SISTEMA-125).
  const [destino, setDestino] = useState<DestinoEnEditor>(() =>
    destinoEnEditor(banner),
  );
  const cambiarDestino = (cambio: Partial<DestinoEnEditor>) =>
    setDestino((actual) => ({ ...actual, ...cambio }));
  // Qué clientes lo ven (SISTEMA-127): vacío, todos.
  const [gruposElegidos, setGruposElegidos] = useState<string[]>(
    banner?.customerGroupIds ?? [],
  );
  const [preparando, setPreparando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const vistaPrevia = imagen ?? banner?.image;
  const vistaCelular =
    celular === undefined ? (banner?.mobileImage ?? null) : celular;
  const falta = faltaEnBanner({
    title,
    destino,
    tieneImagen: Boolean(vistaPrevia),
  });

  const elegir = async (file: File | undefined, paraCelular = false) => {
    if (!file) return;
    setPreparando(true);
    setError("");
    try {
      const lista = await prepareBannerImage(file, { celular: paraCelular });
      if (paraCelular) setCelular(lista);
      else setImagen(lista);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPreparando(false);
      if (archivo.current) archivo.current.value = "";
      if (archivoCelular.current) archivoCelular.current.value = "";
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
        ...destinoParaGuardar(destino),
        customerGroupIds: gruposElegidos,
        ...(imagen ? { image: imagen } : {}),
        ...(celular !== undefined ? { mobileImage: celular } : {}),
        mobileFit: encuadre,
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
          Apaisada, {MEDIDA_BANNER.ancho} × {MEDIDA_BANNER.alto} px (3 a 1). En
          la compu se ve siempre entera; si el carrusel tiene otra forma, los
          costados se completan con la misma imagen desenfocada.
        </p>
      </SeccionVentana>

      <SeccionVentana
        titulo="Imagen para celular (opcional)"
        icono={<Smartphone size={18} />}
        accion={
          <div className="flex gap-2">
            {vistaCelular ? (
              <Boton
                variante="suave"
                icono={<Trash2 size={15} />}
                disabled={preparando || guardando}
                onClick={() => setCelular(null)}
              >
                Quitar
              </Boton>
            ) : null}
            <Boton
              variante="suave"
              icono={<FileUp size={15} />}
              disabled={preparando || guardando}
              onClick={() => archivoCelular.current?.click()}
            >
              {vistaCelular ? "Cambiar imagen" : "Elegir imagen"}
            </Boton>
          </div>
        }
      >
        <input
          ref={archivoCelular}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Imagen del banner para celular"
          className="hidden"
          onChange={(event) => void elegir(event.target.files?.[0], true)}
        />
        <div className="flex items-start gap-4">
          <div className="w-32 shrink-0 rounded-[1.4rem] border-4 border-slate-800 bg-slate-800 p-0.5 shadow-sm">
            {vistaCelular ? (
              <img
                src={vistaCelular}
                alt="Vista previa en el celular"
                className="aspect-[4/5] w-full rounded-[1rem] object-cover"
              />
            ) : vistaPrevia ? (
              <div className="flex aspect-[4/5] w-full items-center rounded-[1rem] bg-slate-100">
                <img
                  src={vistaPrevia}
                  alt="Cómo se ve la apaisada en el celular"
                  className={`w-full object-cover ${posicion} ${
                    encuadre === "ENTERA" ? "aspect-[3/1]" : "aspect-[2/1]"
                  }`}
                />
              </div>
            ) : (
              <div className="aspect-[4/5] w-full rounded-[1rem] bg-slate-100" />
            )}
          </div>
          <p className="text-xs leading-relaxed text-slate-500">
            En el teléfono la imagen apaisada se ve chica y el texto cuesta
            leerlo. Si cargás una más alta, el celular muestra esa: vertical o
            cuadrada, {MEDIDA_BANNER_CELULAR.ancho} ×{" "}
            {MEDIDA_BANNER_CELULAR.alto} px (4 a 5) queda muy bien.
            <span className="mt-1.5 block">
              Si no cargás ninguna, el celular usa la de arriba, de borde a
              borde y más alta: elegí qué parte se ve (donde está el texto).
            </span>
            {vistaCelular ? null : (
              <span
                role="radiogroup"
                aria-label="Qué parte se ve en el celular"
                className="mt-3 inline-flex rounded-xl bg-slate-100 p-1"
              >
                {ENCUADRES_CELULAR.map((opcion) => (
                  <button
                    key={opcion.valor}
                    type="button"
                    role="radio"
                    aria-checked={encuadre === opcion.valor}
                    onClick={() => setEncuadre(opcion.valor)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      encuadre === opcion.valor
                        ? "bg-white text-teal-800 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {opcion.etiqueta}
                  </button>
                ))}
              </span>
            )}
            {!vistaCelular && encuadre === "ENTERA" ? (
              <span className="mt-1.5 block">
                Entera no recorta nada, pero en el teléfono se ve chica.
              </span>
            ) : null}
          </p>
        </div>
      </SeccionVentana>

      <SeccionVentana titulo="Qué clientes lo ven" icono={<Users size={18} />}>
        <ElegirGrupos
          grupos={grupos}
          elegidos={gruposElegidos}
          onCambiar={setGruposElegidos}
        />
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
                value={destino.tipo}
                icon={<Link2 size={16} aria-hidden />}
                options={DESTINOS_BANNER.map((opcion) => ({
                  ...opcion,
                  label: t(opcion.label),
                }))}
                onChange={(valor) =>
                  setDestino({
                    tipo: valor as TipoEnEditor,
                    elegidos: [],
                    busqueda: "",
                    todas: false,
                  })
                }
              />
            </div>
          </div>
          {destino.tipo === "SEARCH" ? (
            <label className="text-sm font-medium text-slate-700 md:col-span-2">
              Qué se busca
              <input
                className={`${campo} mt-1`}
                value={destino.busqueda}
                maxLength={80}
                placeholder="protector solar"
                onChange={(event) =>
                  cambiarDestino({ busqueda: event.target.value })
                }
              />
            </label>
          ) : destino.tipo === "OFERTAS" ? (
            <div className="text-sm font-medium text-slate-700 md:col-span-2">
              Ofertas
              <span className="block text-xs font-normal text-slate-500">
                Marcá una, varias o todas. El cliente ve los productos de esas
                ofertas.
              </span>
              <ListaParaMarcar
                etiqueta="Ofertas del banner"
                todas={destino.todas}
                onTodas={(todas) => cambiarDestino({ todas, elegidos: [] })}
                textoTodas="Todas las ofertas"
                ayudaTodas="Las vigentes en cada momento, también las que crees después."
                opciones={opciones.OFFER}
                elegidos={destino.elegidos}
                onAlternar={(id) =>
                  cambiarDestino({
                    todas: false,
                    elegidos: alternarElegido(destino.elegidos, id),
                  })
                }
                vacio="No hay ofertas del catálogo online. Creá una en Ofertas con canal Catálogo online o Ambos."
              />
            </div>
          ) : conBuscador(destino.tipo) ? (
            <div className="text-sm font-medium text-slate-700 md:col-span-2">
              {t(NOMBRE_DESTINO[destino.tipo])}
              <span className="block text-xs font-normal text-slate-500">
                {destino.tipo === "PRODUCT"
                  ? "Buscá y sumá uno o varios. Con uno solo se abre su ficha; con varios, la lista."
                  : "Buscá y sumá uno o varios: el cliente ve todos sus productos juntos."}
              </span>
              {destino.tipo === "PRODUCT" ||
              !confirmadoVacio(opciones[destino.tipo]) ? (
                <ElegirVarios
                  buscador={destino.tipo === "PRODUCT" ? productos : undefined}
                  etiqueta={`${t(NOMBRE_DESTINO[destino.tipo])} del banner`}
                  placeholder={
                    destino.tipo === "PRODUCT"
                      ? "Buscá por nombre o código y sumalo"
                      : "Buscá por nombre y sumalo"
                  }
                  maxResults={destino.tipo === "PRODUCT" ? 50 : undefined}
                  opciones={opciones[destino.tipo]}
                  elegidos={destino.elegidos}
                  onCambiar={(elegidos) => cambiarDestino({ elegidos })}
                />
              ) : (
                <p className="mt-1 text-xs font-normal text-amber-700">
                  No hay ninguno cargado todavía.
                </p>
              )}
            </div>
          ) : null}
        </div>
      </SeccionVentana>
    </VentanaPopup>
  );
}

/**
 * Elegir ofertas (SISTEMA-125): "Todas" como tarjeta destacada arriba y cada
 * oferta como tarjeta elegible. Marcar una oferta saca "Todas"; marcar
 * "Todas" limpia las elegidas.
 */
export function ListaParaMarcar({
  etiqueta,
  todas,
  onTodas,
  textoTodas,
  ayudaTodas,
  opciones,
  elegidos,
  onAlternar,
  vacio,
}: {
  etiqueta: string;
  todas: boolean;
  onTodas: (todas: boolean) => void;
  textoTodas: string;
  ayudaTodas: string;
  opciones: Opcion[];
  elegidos: string[];
  onAlternar: (id: string) => void;
  vacio: string;
}) {
  // Sin clases "border" + "bg-white" juntas: index.css les pone otro radio.
  const tarjeta = (activa: boolean) =>
    `group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
      activa
        ? "bg-teal-50 ring-2 ring-teal-600"
        : "bg-slate-50/60 ring-slate-200 hover:bg-white hover:ring-slate-300"
    }`;
  const tilde = (activa: boolean) => (
    <span
      aria-hidden
      className={`ml-auto grid size-5 shrink-0 place-items-center rounded-md transition-colors ${
        activa
          ? "bg-teal-700 text-white"
          : "text-transparent ring-1 ring-slate-300 group-hover:ring-slate-400"
      }`}
    >
      <Check size={13} strokeWidth={3} />
    </span>
  );
  const cuantas = todas ? opciones.length : elegidos.length;
  return (
    <div
      role="group"
      aria-label={etiqueta}
      className="mt-2 flex flex-col gap-2 font-normal"
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={todas}
        onClick={() => onTodas(!todas)}
        className={tarjeta(todas)}
      >
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-lg ${
            todas ? "bg-teal-700 text-white" : "bg-marca-970 text-marca-535"
          }`}
        >
          <BadgePercent size={18} aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-slate-800">
            {textoTodas}
          </span>
          <span className="block text-xs text-slate-500">{ayudaTodas}</span>
        </span>
        {tilde(todas)}
      </button>
      {opciones.length ? (
        <>
          <p className="mt-1 flex items-center justify-between text-xs text-slate-500">
            <span>O elegí cuáles</span>
            <span className="tabular-nums">
              {todas ? "Todas" : `${cuantas} de ${opciones.length}`}
            </span>
          </p>
          <div className="grid max-h-64 gap-2 overflow-y-auto p-0.5 sm:grid-cols-2">
            {opciones.map((opcion) => {
              const activa = !todas && elegidos.includes(opcion.value);
              return (
                <button
                  key={opcion.value}
                  type="button"
                  role="checkbox"
                  aria-checked={activa}
                  onClick={() => onAlternar(opcion.value)}
                  className={tarjeta(activa)}
                >
                  <Tag
                    size={15}
                    aria-hidden
                    className={activa ? "text-teal-700" : "text-slate-400"}
                  />
                  <span className="min-w-0 truncate text-sm font-medium text-slate-700">
                    {opcion.label}
                  </span>
                  {tilde(activa)}
                </button>
              );
            })}
          </div>
        </>
      ) : confirmadoVacio(opciones) ? (
        <p className="text-xs text-amber-700">{vacio}</p>
      ) : null}
    </div>
  );
}

/**
 * Buscar y sumar de a uno, con los elegidos como etiquetas que se sacan con
 * la X (SISTEMA-125).
 */
export function ElegirVarios({
  etiqueta,
  placeholder,
  maxResults,
  opciones,
  elegidos,
  onCambiar,
  buscador,
}: {
  etiqueta: string;
  placeholder: string;
  maxResults?: number;
  opciones: Opcion[];
  elegidos: string[];
  onCambiar: (elegidos: string[]) => void;
  /**
   * Con listas enormes (los productos) se busca en el servidor lo escrito y
   * se trae el nombre de los ya elegidos (SISTEMA-180).
   */
  buscador?: Pick<ProductosDeDestino, "buscar" | "asegurar">;
}) {
  const asegurar = buscador?.asegurar;
  useEffect(() => {
    asegurar?.(elegidos);
  }, [asegurar, elegidos]);
  const nombres = new Map(opciones.map((o) => [o.value, o.label] as const));
  const libres = opciones.filter((o) => !elegidos.includes(o.value));
  const lleno = elegidos.length >= MAX_DESTINOS;
  return (
    <div className="mt-1 flex flex-col gap-2 font-normal">
      <SearchableSaleSelect
        compact
        floatingOptions
        label={etiqueta}
        placeholder={lleno ? `Hasta ${MAX_DESTINOS}` : placeholder}
        maxResults={maxResults}
        disabled={lleno}
        value=""
        options={libres}
        onQueryChange={buscador?.buscar}
        onChange={(id) => {
          if (id) onCambiar([...elegidos, id]);
        }}
      />
      {elegidos.length ? (
        <ul
          aria-label={`${etiqueta}: elegidos`}
          className="flex flex-wrap gap-1.5"
        >
          {elegidos.map((id) => (
            <li
              key={id}
              className="inline-flex max-w-full items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 py-1 pl-2.5 pr-1 text-xs text-teal-900"
            >
              <span className="truncate">
                {nombres.get(id) ?? "Ya no existe"}
              </span>
              <button
                type="button"
                aria-label={`Quitar ${nombres.get(id) ?? "elemento"}`}
                onClick={() =>
                  onCambiar(elegidos.filter((otro) => otro !== id))
                }
                className="grid size-5 place-items-center rounded text-teal-700 hover:bg-teal-100"
              >
                <X size={12} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-slate-500">Todavía no sumaste ninguno.</p>
      )}
    </div>
  );
}
