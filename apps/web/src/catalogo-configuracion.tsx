import { useModulo } from "./lib/empresas";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Building2,
  Copy,
  ExternalLink,
  LayoutTemplate,
  Save,
  Tags,
  Truck,
} from "lucide-react";

import { getNombresDeListas, type PriceList } from "./lib/api";
import {
  getConfiguracionCatalogo,
  getDisenoCatalogo,
  getFormasDePagoCatalogo,
  guardarConfiguracionCatalogo,
  type AlcanceMinimo,
  type ConfiguracionCatalogo,
  getSucursalesCatalogo,
  type SucursalesDelCatalogo,
} from "./lib/catalogo-online-api";
import {
  direccionDelCatalogo,
  minimoParaEscribir,
  pasoParaPublicar,
  sitioDelCatalogo,
} from "./lib/catalogo-online";
import { pesosAMinor } from "./lib/oferta-formulario";
import { Ayuda } from "./ayuda";
import { problemaDelHorario } from "./lib/mensajes";
import { hoyEnArgentina, problemaDeLosFeriados } from "./lib/feriados-chat";
import { CatalogoChatConfig } from "./catalogo-chat-config";
import { AprendizajeDelAsistente } from "./aprendizaje-asistente";
import { StickersDelChat } from "./catalogo-stickers-config";
import { CatalogoLogo } from "./catalogo-logo";
import { Aviso } from "./preventa-ui";
import { Boton } from "./boton";
import { EditorDisenoCatalogo } from "./catalogo-diseno-editor";
import { CatalogoSemaforoStock } from "./catalogo-semaforo-stock";
import { CatalogoProductosOcultos } from "./catalogo-productos-ocultos";
import { CatalogoSucursales, CLAVE_SUCURSALES } from "./catalogo-sucursales";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";
import { CatalogoFormasDePago } from "./catalogo-formas-pago";
import { MoneyInput } from "./money-input";
import { ProductFilterSelect } from "./product-filter-select";
import { StatusToast } from "./status-toast";
import { ayudaDelRegistro } from "./lib/catalogo-registro";
import { SinRespuesta } from "./sin-respuesta";
import { useReintento } from "./lib/use-reintento";

const SIN_LISTAS: PriceList[] = [];

const campo =
  "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm";

/** Switch con texto y ayuda, para las opciones del catálogo. */
export function Interruptor({
  label,
  hint,
  checked,
  onChange,
  ayuda,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  /** Explicación más larga en un "?" al lado del título (SISTEMA-132). */
  ayuda?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-3 last:border-b-0">
      <div className="min-w-0">
        <span className="flex items-center gap-1.5">
          <label
            htmlFor={id}
            className="cursor-pointer text-sm font-medium text-slate-800"
          >
            {label}
          </label>
          {ayuda ? <Ayuda titulo={label}>{ayuda}</Ayuda> : null}
        </span>
        <label
          htmlFor={id}
          className="block cursor-pointer text-xs text-slate-500"
        >
          {hint}
        </label>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
          checked ? "bg-teal-600" : "bg-slate-300"
        }`}
      >
        <span
          className={`absolute top-0.5 size-5 rounded-full bg-blanco shadow transition-all ${
            checked ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </div>
  );
}

/** Configuración de la página pública del catálogo (SISTEMA-107). */
/** Secciones de la configuración del catálogo (SISTEMA-179). */
type PestanaConfiguracion =
  "general" | "entrega" | "cobros" | "cuotas" | "chat" | "apariencia";

const PESTANAS: { id: PestanaConfiguracion; label: string }[] = [
  { id: "general", label: "General" },
  { id: "entrega", label: "Sucursales y entrega" },
  { id: "cobros", label: "Cobros" },
  { id: "cuotas", label: "Cuotas y beneficios" },
  { id: "chat", label: "Chat" },
  { id: "apariencia", label: "Apariencia y productos" },
];

export function CatalogoConfiguracion({
  token,
  organizationId,
  branches,
  onLeida,
  onError,
}: {
  token: string;
  organizationId: string;
  branches: { id: string; name: string }[];
  /** Lo guardado: el botón «Abrir catálogo» usa su link (SISTEMA-218). */
  onLeida?: (guardada: ConfiguracionCatalogo) => void;
  onError: (message: string) => void;
}) {
  const conMedicamentos = useModulo("MEDICAMENTOS");
  // Lo del servidor; `datos` es lo que se está editando. Al ir a otra pantalla
  // y volver sigue lo que se dejó sin guardar (SISTEMA-194).
  const [guardada, setGuardada] = useRecordado<ConfiguracionCatalogo>(
    "configuracion-del-catalogo",
  );
  const [datos, setDatos] = useEnPantalla<ConfiguracionCatalogo | undefined>(
    "configuracion.datos",
    guardada,
  );
  useEffect(() => {
    if (guardada) onLeida?.(guardada);
  }, [guardada, onLeida]);
  // Publicado de verdad: `datos` cambia con el interruptor, antes de guardar.
  const enLinea = guardada?.published ?? false;
  const [leidasListas, setListas] =
    useRecordado<PriceList[]>("nombres-de-listas");
  const listas = leidasListas ?? SIN_LISTAS;
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState("");
  // Pedido mínimo (SISTEMA-124) como se escribe: "50.000" o "50.000,50".
  const [minimo, setMinimo] = useEnPantalla("configuracion.minimo", () =>
    minimoParaEscribir(guardada?.minimumOrderMinor ?? null),
  );
  const [conMinimo, setConMinimo] = useEnPantalla(
    "configuracion.con-minimo",
    () => (guardada?.minimumOrderMinor ?? null) !== null,
  );
  const usar = useCallback(
    (leida: ConfiguracionCatalogo) => {
      setGuardada(leida);
      setDatos(leida);
      setMinimo(minimoParaEscribir(leida.minimumOrderMinor));
      setConMinimo(leida.minimumOrderMinor !== null);
    },
    [setGuardada, setDatos, setMinimo, setConMinimo],
  );
  // Con cambios sin guardar, lo que llega del servidor no los pisa.
  const [tocado, setTocado] = useEnPantalla("configuracion.tocado", false);
  const sinGuardar = useRef(tocado);
  useEffect(() => {
    sinGuardar.current = tocado;
  }, [tocado]);
  // Secciones de la configuración, como pestañas (SISTEMA-179).
  const [pestana, setPestana] = useEnPantalla<PestanaConfiguracion>(
    "configuracion.pestana",
    "general",
  );

  // Sin una forma de pago no se puede publicar: se sabe antes de guardar, para
  // no llegar a un rechazo. Mientras no se leyó, decide la API (SISTEMA-215).
  const [sinFormaDePago, setSinFormaDePago] = useState(false);
  // Quiso publicar y falta la forma de pago: al guardarla, vuelve a General.
  const [paraPublicar, setParaPublicar] = useEnPantalla(
    "configuracion.para-publicar",
    false,
  );
  useEffect(() => {
    let activo = true;
    void getFormasDePagoCatalogo(token, organizationId)
      .then(({ disponibles }) => {
        if (activo) setSinFormaDePago(!disponibles.length);
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [token, organizationId]);

  const { fallo, setFallo, intento, reintentar } = useReintento();

  useEffect(() => {
    const falla = (cause: unknown) =>
      onError(cause instanceof Error ? cause.message : String(cause));
    void getConfiguracionCatalogo(token, organizationId)
      .then((leida) => {
        if (sinGuardar.current) setGuardada(leida);
        else usar(leida);
      })
      .catch((cause: unknown) => {
        setFallo(true);
        falla(cause);
      });
    void getNombresDeListas(token, organizationId).then(setListas).catch(falla);
  }, [
    token,
    organizationId,
    onError,
    intento,
    setFallo,
    setGuardada,
    setListas,
    usar,
  ]);
  // Para «Sucursales y entrega»: si falla, esa pestaña las pide y avisa.
  const [, recordarSucursales] =
    useRecordado<SucursalesDelCatalogo>(CLAVE_SUCURSALES);
  useEffect(() => {
    void getSucursalesCatalogo(token, organizationId)
      .then(recordarSucursales)
      .catch(() => undefined);
  }, [token, organizationId, recordarSucursales]);

  if (!datos && fallo)
    return (
      <p className="p-10 text-center">
        <SinRespuesta onReintentar={reintentar} />
      </p>
    );
  if (!datos)
    return (
      <p className="aparece-si-tarda p-6 text-sm text-slate-500">
        Cargando configuración…
      </p>
    );

  const cambiar = <K extends keyof ConfiguracionCatalogo>(
    clave: K,
    valor: ConfiguracionCatalogo[K],
  ) => {
    setAviso("");
    setTocado(true);
    setDatos({ ...datos, [clave]: valor });
  };
  const paso = pasoParaPublicar({
    publicado: enLinea,
    existe: datos.exists,
    sinFormaDePago,
  });
  const faltaParaPublicar = paso !== "publicar";
  const publicar = (prender: boolean) => {
    if (prender && paso === "ir-a-cobros") {
      setAviso("");
      setParaPublicar(true);
      setPestana("cobros");
    } else cambiar("published", prender);
  };
  const alGuardarFormas = (hayAlguna: boolean) => {
    setSinFormaDePago(!hayAlguna);
    if (!hayAlguna || !paraPublicar) return;
    setParaPublicar(false);
    cambiar("published", true);
    setPestana("general");
  };
  const sitio = sitioDelCatalogo();
  const direccion = sitio ? direccionDelCatalogo(sitio, datos.slug) : "";
  // Sin sitio publicado no hay link que copiar ni abrir.
  const linkListo = datos.exists && Boolean(sitio);

  // Devuelve qué lo impidió, o null si quedó guardada.
  const guardarDatos = async (): Promise<string | null> => {
    // Los cortes se ven y se guardan sólo con el semáforo prendido.
    if (
      datos.stockLevelsEnabled &&
      (!Number.isInteger(datos.stockLowMax) ||
        datos.stockLowMax < 1 ||
        datos.stockMediumMax <= datos.stockLowMax)
    ) {
      return "Revisá el semáforo de stock: el stock bajo va desde 1 unidad y el medio tiene que ser mayor.";
    }
    // El horario del chat se revisa acá también (SISTEMA-135; la API lo exige).
    const problemaHorario =
      problemaDelHorario(datos.chatHours) ??
      problemaDeLosFeriados(datos.chatHolidays, hoyEnArgentina());
    if (datos.chatEnabled && problemaHorario) {
      return problemaHorario;
    }
    // Apagado, sin mínimo (aunque haya un monto escrito).
    const minimoMinor = conMinimo ? pesosAMinor(minimo) : null;
    if (conMinimo && !minimoMinor) {
      return "Escribí el monto del pedido mínimo en pesos (por ejemplo 50.000) o apagá el interruptor.";
    }
    // Un catálogo nuevo se crea apagado y sigue en «Cobros».
    const quedaPendiente = datos.published && faltaParaPublicar;
    setGuardando(true);
    try {
      const nueva = await guardarConfiguracionCatalogo(token, organizationId, {
        slug: datos.slug,
        branchId: datos.branchId,
        published: datos.published && !quedaPendiente,
        displayName: datos.displayName,
        requireLogin: datos.requireLogin,
        selfSignupEnabled: datos.selfSignupEnabled,
        showPricesPublic: datos.showPricesPublic,
        showPrescription: datos.showPrescription,
        prescriptionDelivery: datos.prescriptionDelivery,
        showOutOfStock: datos.showOutOfStock,
        priceListId: datos.priceListId,
        pickupEnabled: datos.pickupEnabled,
        deliveryEnabled: datos.deliveryEnabled,
        deductStockOnDelivery: datos.deductStockOnDelivery,
        allowOutOfStock: datos.allowOutOfStock,
        minimumOrderMinor: minimoMinor ? String(minimoMinor) : null,
        minimumOrderScope: datos.minimumOrderScope,
        productListEnabled: datos.productListEnabled,
        stockLevelsEnabled: datos.stockLevelsEnabled,
        chatEnabled: datos.chatEnabled,
        // Apagado, lo demás del chat no se toca (se guarda como estaba).
        ...(datos.chatEnabled
          ? {
              chatBubble: datos.chatBubble,
              chatGreeting: datos.chatGreeting,
              chatQuickReplies: datos.chatQuickReplies,
              chatHours: datos.chatHours,
              chatHolidays: datos.chatHolidays.map((dia) => ({
                ...dia,
                name: dia.name.trim(),
              })),
              whatsappPhone: datos.whatsappPhone?.trim() || null,
              chatBotEnabled: datos.chatBotEnabled,
              chatBotMode: datos.chatBotMode,
              chatBotStaffSilenceMinutes: datos.chatBotStaffSilenceMinutes,
              chatRetentionDays: datos.chatRetentionDays,
            }
          : {}),
        ...(datos.stockLevelsEnabled
          ? {
              stockLowMax: datos.stockLowMax,
              stockMediumMax: datos.stockMediumMax,
            }
          : {}),
      });
      usar(nueva);
      setTocado(false);
      setAviso("Configuración guardada.");
      if (quedaPendiente) {
        setParaPublicar(true);
        setPestana("cobros");
      }
      return null;
    } catch (cause) {
      return cause instanceof Error ? cause.message : String(cause);
    } finally {
      setGuardando(false);
    }
  };
  const guardar = async (event: FormEvent) => {
    event.preventDefault();
    const problema = await guardarDatos();
    if (problema) onError(problema);
  };

  // Qué pestaña se ve. Lo que se guarda con «Guardar» vive en General,
  // Sucursales y entrega y Chat; las demás guardan con su propio botón.
  const conGuardar =
    pestana === "general" || pestana === "entrega" || pestana === "chat";

  return (
    <form
      onSubmit={(event) => void guardar(event)}
      className="mx-auto flex w-full max-w-4xl flex-col gap-4 overflow-auto"
    >
      <div
        role="tablist"
        aria-label="Secciones de la configuración de la tienda"
        className="sin-barra flex gap-5 overflow-x-auto border-b border-slate-200"
      >
        {PESTANAS.filter((p) => datos.exists || p.id === "general").map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={pestana === p.id}
            onClick={() => setPestana(p.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-1 pb-3 ${
              pestana === p.id
                ? "border-teal-600 text-teal-700"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <span
              className={`text-sm ${pestana === p.id ? "font-semibold" : ""}`}
            >
              {p.label}
            </span>
          </button>
        ))}
      </div>

      {pestana === "general" ? (
        <>
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800">
                Link para tus clientes
              </p>
              {sitio ? (
                <p className="truncate font-mono text-sm text-slate-600">
                  {direccion}
                </p>
              ) : (
                <p className="text-sm text-slate-600">
                  El sitio público de la tienda todavía no está publicado. Avisá
                  a soporte para habilitarlo.
                </p>
              )}
              {!datos.exists ? (
                <p className="text-xs text-amber-700">
                  Guardá la configuración para crear la tienda. Después prendé
                  una forma de pago en «Cobros» y recién ahí publicalo.
                </p>
              ) : !enLinea && datos.published ? (
                <p className="text-xs font-semibold text-amber-700">
                  Prendiste «Tienda publicada», pero falta guardar: tus clientes
                  todavía no lo ven.
                </p>
              ) : !enLinea ? (
                <p className="text-xs text-amber-700">
                  Todavía no está publicado. Prendé una forma de pago en
                  «Cobros» y después prendé «Tienda publicada».
                </p>
              ) : null}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!linkListo}
                onClick={() => void navigator.clipboard?.writeText(direccion)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
              >
                <Copy size={15} aria-hidden /> Copiar
              </button>
              <a
                href={linkListo ? direccion : undefined}
                target="_blank"
                rel="noreferrer"
                aria-disabled={!linkListo}
                className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50 ${
                  linkListo ? "" : "pointer-events-none opacity-50"
                }`}
              >
                <ExternalLink size={15} aria-hidden /> Abrir
              </a>
            </div>
          </section>

          <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">
              Nombre que ve el cliente
              <input
                className={campo}
                value={datos.displayName}
                maxLength={80}
                required
                onChange={(event) => cambiar("displayName", event.target.value)}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Final del link
              <input
                className={`${campo} font-mono`}
                value={datos.slug}
                maxLength={60}
                required
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                title="Minúsculas, números y guiones"
                onChange={(event) =>
                  cambiar("slug", event.target.value.toLowerCase())
                }
              />
            </label>
            <div className="text-sm font-medium text-slate-700">
              Sucursal
              <span className="block text-xs font-normal text-slate-500">
                De ella sale el stock y a ella llegan los pedidos. Con varias
                sucursales, es la principal.
              </span>
              <div className="mt-1">
                <ProductFilterSelect
                  flotante
                  label="Sucursal"
                  value={datos.branchId}
                  icon={<Building2 size={16} aria-hidden />}
                  options={branches.map((b) => ({
                    value: b.id,
                    label: b.name,
                  }))}
                  onChange={(v) => cambiar("branchId", v)}
                />
              </div>
            </div>
            <div className="text-sm font-medium text-slate-700">
              Lista de precios
              <span className="block text-xs font-normal text-slate-500">
                La de quien no ingresó. Un cliente con lista propia ve la suya.
              </span>
              <div className="mt-1">
                <ProductFilterSelect
                  flotante
                  label="Lista de precios"
                  value={datos.priceListId ?? ""}
                  icon={<Tags size={16} aria-hidden />}
                  options={[
                    { value: "", label: "Precio general" },
                    ...listas
                      .filter((l) => l.name !== "Precio general")
                      .map((l) => ({ value: l.id, label: l.name })),
                  ]}
                  onChange={(v) => cambiar("priceListId", v || null)}
                />
              </div>
            </div>
          </section>

          <section className="grid gap-x-8 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2">
            <div>
              <p className="pb-2 text-sm font-semibold text-slate-800">
                Qué ven los clientes
              </p>
              <Interruptor
                label="Tienda publicada"
                hint="Apagado, la dirección muestra que la tienda no está disponible. Para publicarla hace falta al menos una forma de pago."
                checked={datos.published}
                onChange={publicar}
              />
              <Interruptor
                label="Mostrar productos sin stock"
                hint="Apagado, sólo se ven los que tienen stock en la sucursal elegida."
                checked={datos.showOutOfStock}
                onChange={(v) => cambiar("showOutOfStock", v)}
              />
              <Interruptor
                label="Mostrar precios sin iniciar sesión"
                hint="Apagado, los precios se ven sólo al ingresar con usuario."
                checked={datos.showPricesPublic}
                onChange={(v) => cambiar("showPricesPublic", v)}
              />
              {/* Receta en el catálogo (SISTEMA-127). */}
              {conMedicamentos ? (
                <Interruptor
                  label="Publicar medicamentos bajo receta"
                  hint="Apagado, no aparecen en la tienda. Prendido, se ven con la marca «Bajo receta» y se piden; la receta se presenta al entregar."
                  checked={datos.showPrescription}
                  onChange={(v) => cambiar("showPrescription", v)}
                />
              ) : null}
              {/* SISTEMA-133: la lista y el semáforo, cada uno con su interruptor. */}
              <Interruptor
                label="Lista de Productos"
                hint="Agrega a la tienda una lista con precios, ofertas, stock y favoritos."
                checked={datos.productListEnabled}
                onChange={(v) => cambiar("productListEnabled", v)}
              />
              <Interruptor
                label="Semáforo de stock"
                hint="El cliente ve el nivel de stock (Sin stock, Bajo, Medio, Alto), no las unidades. En las tarjetas, la ficha y la lista."
                checked={datos.stockLevelsEnabled}
                onChange={(v) => cambiar("stockLevelsEnabled", v)}
              />
              {datos.stockLevelsEnabled ? (
                <CatalogoSemaforoStock
                  bajoHasta={datos.stockLowMax}
                  medioHasta={datos.stockMediumMax}
                  onBajoHasta={(v) => cambiar("stockLowMax", v)}
                  onMedioHasta={(v) => cambiar("stockMediumMax", v)}
                />
              ) : null}
            </div>
            <div>
              <p className="pb-2 text-sm font-semibold text-slate-800">
                Acceso
              </p>
              <Interruptor
                label="Ingreso sólo con usuario y contraseña"
                hint="Nadie ve la tienda sin ingresar."
                checked={datos.requireLogin}
                onChange={(v) => cambiar("requireLogin", v)}
              />
              {/* SISTEMA-172: registro desde el catálogo, con correo o Google. */}
              <Interruptor
                label="Los clientes pueden crearse un usuario"
                hint={ayudaDelRegistro(datos)}
                checked={datos.selfSignupEnabled}
                onChange={(v) => cambiar("selfSignupEnabled", v)}
              />
            </div>
          </section>
        </>
      ) : null}

      {pestana === "entrega" ? (
        <>
          {/* Varias sucursales (SISTEMA-173): se guarda aparte. */}
          <CatalogoSucursales
            token={token}
            organizationId={organizationId}
            onError={onError}
            onGuardado={setAviso}
          />
          <section className="grid gap-x-8 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2">
            <div>
              <p className="pb-2 text-sm font-semibold text-slate-800">
                Entrega
              </p>
              <Interruptor
                label="Retiro en el local"
                hint="El cliente pasa a buscar el pedido."
                checked={datos.pickupEnabled}
                onChange={(v) => cambiar("pickupEnabled", v)}
              />
              <Interruptor
                label="Envío a domicilio"
                hint="La empresa le lleva el pedido al cliente. Apagado, en la tienda sólo se ofrece el retiro."
                checked={datos.deliveryEnabled}
                onChange={(v) => cambiar("deliveryEnabled", v)}
              />
              {conMedicamentos && datos.showPrescription ? (
                <Interruptor
                  label="Envío a domicilio de medicamentos bajo receta"
                  hint="Apagado, un pedido con algún medicamento bajo receta se retira en el local."
                  checked={datos.prescriptionDelivery}
                  onChange={(v) => cambiar("prescriptionDelivery", v)}
                />
              ) : null}
              <Interruptor
                label="Descontar stock al entregar"
                hint="Al marcar un pedido entregado se descuenta su stock de la sucursal."
                checked={datos.deductStockOnDelivery}
                onChange={(v) => cambiar("deductStockOnDelivery", v)}
              />
            </div>
            <div>
              <p className="pb-2 text-sm font-semibold text-slate-800">
                Pedidos
              </p>
              {/* SISTEMA-127: la misma regla que la preventa. */}
              <Interruptor
                label="Se puede pedir sin stock"
                hint="Vale para la tienda y la preventa. Apagado, el cliente no puede pedir más de lo que hay en la sucursal."
                checked={datos.allowOutOfStock}
                onChange={(v) => cambiar("allowOutOfStock", v)}
              />
              {/* Pedido mínimo (SISTEMA-124). */}
              <Interruptor
                label="Pedido mínimo"
                hint="El cliente no puede confirmar un pedido por debajo de este total (con las ofertas descontadas). Puede valer para todos los pedidos o sólo para el envío a domicilio. Mientras carga el carrito ve cuánto le falta."
                checked={conMinimo}
                onChange={(v) => {
                  setAviso("");
                  setTocado(true);
                  setConMinimo(v);
                }}
              />
              {conMinimo ? (
                <div className="grid gap-3 pb-3 sm:grid-cols-2">
                  <MoneyInput
                    label="Monto mínimo"
                    ariaLabel="Monto del pedido mínimo"
                    labelClassName="block text-sm font-medium text-slate-700"
                    value={minimo}
                    onChange={(valor) => {
                      setAviso("");
                      setTocado(true);
                      setMinimo(valor);
                    }}
                  />
                  {/* SISTEMA-125: el mínimo puede valer sólo para el envío. */}
                  <div className="text-sm">
                    <p className="font-medium text-slate-700">Aplica a</p>
                    <div className="mt-1">
                      <ProductFilterSelect
                        compact
                        label="A qué pedidos aplica el mínimo"
                        value={datos.minimumOrderScope}
                        icon={<Truck size={16} aria-hidden />}
                        options={[
                          { value: "ALL", label: "Todos los pedidos" },
                          {
                            value: "DELIVERY",
                            label: "Sólo envío a domicilio",
                          },
                        ]}
                        onChange={(valor) =>
                          cambiar("minimumOrderScope", valor as AlcanceMinimo)
                        }
                      />
                    </div>
                    {datos.minimumOrderScope === "DELIVERY" &&
                    !datos.deliveryEnabled ? (
                      <p className="mt-1 text-xs text-amber-700">
                        El envío a domicilio está apagado: el mínimo no se va a
                        pedir.
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        </>
      ) : null}

      {/* Formas de pago (SISTEMA-179): se guardan aparte. */}
      {pestana === "cobros" ? (
        <>
          {paraPublicar && faltaParaPublicar ? (
            <Aviso tipo="info">
              Para publicar la tienda falta elegir cómo te pagan. Prendé una
              forma de pago y guardala.
            </Aviso>
          ) : null}
          <CatalogoFormasDePago
            token={token}
            organizationId={organizationId}
            onError={onError}
            onGuardado={setAviso}
            onFormas={alGuardarFormas}
          />
        </>
      ) : null}
      {pestana === "cuotas" ? (
        <CatalogoFormasDePago
          parte="cuotas"
          token={token}
          organizationId={organizationId}
          onError={onError}
          onGuardado={setAviso}
        />
      ) : null}

      {/* Chat con los clientes y su asistente (SISTEMA-135). */}
      {pestana === "chat" ? (
        <CatalogoChatConfig
          stickers={
            <StickersDelChat token={token} organizationId={organizationId} />
          }
          aprendizaje={
            <AprendizajeDelAsistente
              token={token}
              organizationId={organizationId}
            />
          }
          fijo
          datos={datos}
          onCambiar={(cambios) => {
            setAviso("");
            setTocado(true);
            setDatos({ ...datos, ...cambios });
          }}
        />
      ) : null}

      {pestana === "apariencia" ? (
        <>
          <p className="text-sm font-semibold text-slate-800">Cómo se ve</p>
          <CatalogoLogo
            token={token}
            organizationId={organizationId}
            onError={onError}
            onGuardado={setAviso}
          />
          <OpcionesAvanzadas
            token={token}
            organizationId={organizationId}
            slug={datos.slug}
            sitio={sitio}
            enLinea={enLinea}
            publicadoSinGuardar={datos.published && !enLinea}
            onGuardarConfiguracion={() =>
              datos.published && faltaParaPublicar
                ? Promise.resolve(
                    "Para publicar falta una forma de pago: prendela en «Cobros».",
                  )
                : guardarDatos()
            }
            onPublicado={setAviso}
          />
          {/* Qué productos se muestran (SISTEMA-163): se guarda aparte. */}
          <p className="pt-2 text-sm font-semibold text-slate-800">
            Qué productos se muestran
          </p>
          <CatalogoProductosOcultos
            token={token}
            organizationId={organizationId}
            onError={onError}
            onGuardado={setAviso}
          />
        </>
      ) : null}

      <div className="flex items-center justify-end gap-3">
        {/* Lo guardado se avisa como en el resto del sistema (SISTEMA-125). */}
        {aviso ? (
          <StatusToast
            key={aviso}
            message={aviso}
            onClose={() => setAviso("")}
          />
        ) : null}
        {conGuardar ? (
          <button
            type="submit"
            disabled={guardando}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            <Save size={16} aria-hidden /> Guardar
          </button>
        ) : null}
      </div>
    </form>
  );
}

/**
 * Opciones avanzadas (SISTEMA-139): el diseño propio del catálogo. Abre el
 * editor a pantalla completa.
 */
function OpcionesAvanzadas({
  token,
  organizationId,
  slug,
  sitio,
  enLinea,
  publicadoSinGuardar,
  onGuardarConfiguracion,
  onPublicado,
}: {
  token: string;
  organizationId: string;
  slug: string;
  sitio: string | null;
  enLinea: boolean;
  publicadoSinGuardar: boolean;
  onGuardarConfiguracion: () => Promise<string | null>;
  onPublicado: (mensaje: string) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  // Recién publicado: la tarjeta brilla un momento al volver del editor.
  const [brillo, setBrillo] = useState(0);
  const [activo, setActivo] = useRecordado<boolean>("diseno-propio-en-uso");
  useEffect(() => {
    if (abierto) return;
    // Sólo para mostrar si está en uso; sin permiso o sin datos, no se dice.
    void getDisenoCatalogo(token, organizationId)
      .then((estado) => setActivo(estado.activo))
      .catch(() => undefined);
  }, [token, organizationId, abierto, setActivo]);
  return (
    <section
      key={brillo}
      // Toda la tarjeta abre el editor, como el chat; el botón queda para el
      // teclado. Con el editor abierto no hace nada (su "Cerrar" burbujea acá).
      onClick={() => {
        if (!abierto) setAbierto(true);
      }}
      className={`flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 ${
        abierto ? "" : "cursor-pointer transition-colors hover:border-teal-300"
      } ${brillo ? "publicado-brillo" : ""}`}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535">
        <LayoutTemplate size={20} aria-hidden />
      </span>
      <div className="min-w-0 flex-1 basis-40">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800">
          Opciones avanzadas: diseño propio
          {activo !== undefined ? (
            <span
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                activo
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {activo ? "En uso" : "Sin usar"}
            </span>
          ) : null}
        </p>
        <p className="text-xs text-slate-500">
          Armá la página de inicio a tu gusto: carrusel, accesos rápidos,
          categorías con imágenes, marcas, banners, productos destacados, menú,
          letras y formas. Lo ves mientras lo armás y tus clientes lo ven cuando
          lo publicás.
        </p>
      </div>
      <Boton
        variante="suave"
        icono={<LayoutTemplate size={15} />}
        onClick={() => setAbierto(true)}
      >
        Abrir el editor
      </Boton>
      {abierto ? (
        <EditorDisenoCatalogo
          token={token}
          organizationId={organizationId}
          slug={slug}
          sitio={sitio}
          enLinea={enLinea}
          publicadoSinGuardar={publicadoSinGuardar}
          onGuardarConfiguracion={onGuardarConfiguracion}
          enUso={activo}
          onCerrar={(publicado) => {
            setAbierto(false);
            if (!publicado) return;
            // Sin esperar la respuesta: decía «Sin usar» y cambiaba.
            setActivo(true);
            setBrillo((n) => n + 1);
            onPublicado(
              enLinea
                ? "Diseño publicado: tus clientes ya lo ven."
                : "Diseño listo: se va a ver cuando publiques la tienda.",
            );
          }}
        />
      ) : null}
    </section>
  );
}
