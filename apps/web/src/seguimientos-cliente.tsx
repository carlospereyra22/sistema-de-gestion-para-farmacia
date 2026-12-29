import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Save,
  Search,
  Send,
  UserRound,
  X,
} from "lucide-react";

import { Boton } from "./boton";
import type { CatalogProduct, Party } from "./lib/api";
import {
  cambiarSeguimiento,
  crearSeguimiento,
  enviarAviso,
  getWhatsapp,
  marcarAvisado,
  terminarSeguimiento,
  type DatosDeSeguimiento,
  type Seguimiento,
} from "./lib/fichas-api";
import {
  armarMensaje,
  VARIABLES_DEL_MENSAJE,
  variablesDesconocidas,
} from "./lib/seguimientos";
import { whatsappLink } from "./lib/whatsapp-link";
import { useConectividad } from "./lib/conectividad";
import { useTextosDelRubro } from "./lib/empresas";
import { TOKEN_SIN_CONEXION } from "./lib/cache-local";
import { buscarProductos } from "./lib/productos-api";
import { ProductThumbnail } from "./product-image";
import { SelectorFecha } from "./selector-fecha";
import { PayableDialog, field } from "./supplier-payables/dialog";

const INTERVALOS = [7, 15, 30, 60, 90];

const sinAcentos = (texto: string) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const coincide = (busqueda: string, texto: string) => {
  const palabras = sinAcentos(busqueda.trim()).split(/\s+/).filter(Boolean);
  const donde = sinAcentos(texto);
  return palabras.every((palabra) => donde.includes(palabra));
};

type ClienteElegido = { id: string; name: string; phone: string | null };
type ProductoElegido = {
  id: string;
  name: string;
  presentation: string | null;
};

/** Lo que se edita: un seguimiento nuevo o uno que ya está. */
export type Edicion =
  | {
      tipo: "nuevo";
      cliente?: ClienteElegido;
      producto?: ProductoElegido;
      everyDays?: number;
    }
  | { tipo: "cambio"; seguimiento: Seguimiento };

/** El mensaje general de la farmacia, para la vista previa. */
export type MensajeGeneral = {
  mensaje: string;
  farmacia: string;
  automatico: boolean;
};

function hoyEnArgentina() {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  });
}

const telefonoDe = (cliente: Party) =>
  cliente.billingPhone || cliente.phone || null;

/** Interruptor con texto, como en Caja. */
export function Interruptor({
  titulo,
  detalle,
  checked,
  onChange,
  disabled = false,
}: {
  titulo: string;
  detalle: string;
  checked: boolean;
  onChange: (valor: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-slate-200 p-3">
      <span>
        <span className="block text-sm font-medium text-slate-800">
          {titulo}
        </span>
        <span className="mt-0.5 block text-xs text-slate-500">{detalle}</span>
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input
          type="checkbox"
          role="switch"
          aria-label={titulo}
          checked={checked}
          disabled={disabled}
          onChange={(evento) => onChange(evento.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className="h-6 w-10 rounded-full bg-slate-200 transition peer-checked:bg-marca-535 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-teal-600 peer-disabled:opacity-50"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute top-1 left-1 h-4 w-4 rounded-full bg-blanco shadow-sm transition-transform peer-checked:translate-x-4"
        />
      </span>
    </label>
  );
}

/** El texto del mensaje con botones para sumar las variables. */
export function EditorDeMensaje({
  id,
  valor,
  onChange,
  maximo = 500,
  disabled = false,
}: {
  id: string;
  valor: string;
  onChange: (valor: string) => void;
  maximo?: number;
  disabled?: boolean;
}) {
  const desconocidas = variablesDesconocidas(valor);
  return (
    <div>
      <textarea
        id={id}
        maxLength={maximo}
        rows={4}
        value={valor}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={`${field} h-auto py-2 leading-relaxed`}
      />
      {disabled ? null : (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500">Sumar:</span>
          {VARIABLES_DEL_MENSAJE.map((v) => (
            <button
              key={v.clave}
              type="button"
              onClick={() =>
                onChange(
                  `${valor}${valor && !valor.endsWith(" ") ? " " : ""}{${v.clave}}`.slice(
                    0,
                    maximo,
                  ),
                )
              }
              className="rounded-md bg-teal-50 px-2 py-1 text-teal-700 hover:bg-teal-100"
            >
              <span className="text-xs font-medium">{v.texto}</span>
            </button>
          ))}
          <span className="ml-auto text-xs text-slate-400">
            {valor.length}/{maximo}
          </span>
        </div>
      )}
      {desconocidas.length ? (
        <p className="mt-2 text-xs text-amber-700">
          {desconocidas.map((v) => `{${v}}`).join(", ")} no se reemplaza: usá
          los botones de arriba.
        </p>
      ) : null}
    </div>
  );
}

/** Cómo le llega: un globo de WhatsApp con el texto. */
export function VistaPrevia({ texto }: { texto: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className="mb-1.5 text-xs font-medium text-slate-500">Así le llega</p>
      <p className="max-w-[90%] rounded-lg rounded-tl-none bg-emerald-50 px-3 py-2 text-sm whitespace-pre-line text-slate-800 shadow-sm">
        {texto || "…"}
      </p>
    </div>
  );
}

/** Buscador simple de una lista: clientes o productos. */
function Buscador<T extends { id: string }>({
  etiqueta,
  placeholder,
  lista,
  texto,
  vacio,
  renglon,
  onElegir,
  buscarEnServidor,
}: {
  etiqueta: string;
  placeholder: string;
  lista: T[];
  texto: (item: T) => string;
  vacio: string;
  renglon: (item: T) => ReactNode;
  onElegir: (item: T) => void;
  /**
   * Con conexión, los productos se buscan en el servidor (SISTEMA-180):
   * recorrer el catálogo entero con cada letra trababa la pantalla.
   */
  buscarEnServidor?: (texto: string) => Promise<T[]>;
}) {
  const [busqueda, setBusqueda] = useState("");
  // Sin respuesta todavía no se sabe: mientras se escribe queda lo anterior y
  // no se dice que no hay (SISTEMA-194).
  const [delServidor, setDelServidor] = useState<T[] | "fallo">();
  useEffect(() => {
    if (!buscarEnServidor || !busqueda.trim()) return setDelServidor(undefined);
    let vigente = true;
    const espera = window.setTimeout(() => {
      void buscarEnServidor(busqueda.trim())
        .then((encontrados) => {
          if (vigente) setDelServidor(encontrados.slice(0, 8));
        })
        .catch(() => {
          if (vigente) setDelServidor("fallo");
        });
    }, 200);
    return () => {
      vigente = false;
      window.clearTimeout(espera);
    };
  }, [buscarEnServidor, busqueda]);
  const encontradosEnLaPc = useMemo(
    () =>
      !buscarEnServidor && busqueda.trim()
        ? lista.filter((item) => coincide(busqueda, texto(item))).slice(0, 8)
        : [],
    [buscarEnServidor, busqueda, lista, texto],
  );
  const encontrados = buscarEnServidor ? delServidor : encontradosEnLaPc;
  const aviso =
    encontrados === "fallo"
      ? "No se pudo buscar. Revisá la conexión y probá de nuevo."
      : vacio;
  return (
    <>
      <label className="relative block">
        <Search
          size={16}
          aria-hidden
          className="absolute top-3 left-3 text-slate-400"
        />
        <input
          autoFocus
          aria-label={etiqueta}
          placeholder={placeholder}
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className={`${field} pl-9`}
        />
      </label>
      {busqueda.trim() && encontrados ? (
        <ul className="mt-2 max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
          {encontrados !== "fallo" && encontrados.length ? (
            encontrados.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onElegir(item)}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50"
                >
                  {renglon(item)}
                </button>
              </li>
            ))
          ) : (
            <li className="p-4 text-center text-sm text-slate-500">{aviso}</li>
          )}
        </ul>
      ) : null}
    </>
  );
}

const textoDeCliente = (c: Party) =>
  [c.name, c.document, c.billingTaxId, telefonoDe(c)].filter(Boolean).join(" ");
const textoDeProducto = (p: CatalogProduct) =>
  [p.name, p.presentation, ...p.barcodes.map((b) => b.code)]
    .filter(Boolean)
    .join(" ");

/** Diálogo para cargar o cambiar un seguimiento. */
export function EditorDeSeguimiento({
  token,
  organizationId,
  edicion,
  productos,
  clientes = [],
  general,
  onCerrar,
  onGuardado,
}: {
  token: string;
  organizationId: string;
  edicion: Edicion;
  productos: CatalogProduct[];
  /** Para elegir el cliente si el seguimiento no viene de su ficha. */
  clientes?: Party[];
  general?: MensajeGeneral;
  onCerrar: () => void;
  onGuardado: (mensaje: string) => void;
}) {
  const t = useTextosDelRubro();
  const actual = edicion.tipo === "cambio" ? edicion.seguimiento : undefined;
  const clienteFijo = actual
    ? {
        id: actual.customer.id,
        name: actual.customer.name,
        phone: actual.customer.phone,
      }
    : edicion.tipo === "nuevo"
      ? edicion.cliente
      : undefined;
  const [cliente, setCliente] = useState<ClienteElegido | undefined>(
    clienteFijo,
  );
  const [producto, setProducto] = useState<ProductoElegido | undefined>(
    actual
      ? {
          id: actual.productId,
          name: actual.name,
          presentation: actual.presentation,
        }
      : edicion.tipo === "nuevo"
        ? edicion.producto
        : undefined,
  );
  const [cada, setCada] = useState(
    String(
      actual?.everyDays ??
        (edicion.tipo === "nuevo" ? edicion.everyDays : undefined) ??
        30,
    ),
  );
  const [cantidad, setCantidad] = useState(String(actual?.quantity ?? 1));
  const [desde, setDesde] = useState(actual?.startsOn ?? hoyEnArgentina());
  const [hasta, setHasta] = useState(actual?.endsOn ?? "");
  const [notas, setNotas] = useState(actual?.notes ?? "");
  const [propio, setPropio] = useState(Boolean(actual?.message));
  const [mensaje, setMensaje] = useState(actual?.message ?? "");
  const [solo, setSolo] = useState(actual?.autoNotify ?? false);
  const [base, setBase] = useState<MensajeGeneral | undefined>(general);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  // Desde la ficha del cliente no viene el mensaje general: se lee.
  useEffect(() => {
    if (general) return;
    let activo = true;
    void getWhatsapp(token, organizationId)
      .then((leido) => {
        if (activo)
          setBase({
            mensaje: leido.mensaje,
            farmacia: leido.farmacia,
            automatico: leido.automatico,
          });
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [general, token, organizationId]);

  const productosActivos = useMemo(
    () => productos.filter((p) => p.active),
    [productos],
  );
  const { enLinea } = useConectividad();
  const buscarProductosEnServidor = useMemo(
    () =>
      enLinea && token !== TOKEN_SIN_CONEXION
        ? (texto: string) =>
            buscarProductos(
              token,
              organizationId,
              undefined,
              { texto },
              1,
              20,
            ).then((pagina) => pagina.items.filter((p) => p.active))
        : undefined,
    [enLinea, token, organizationId],
  );
  const clientesActivos = useMemo(
    () => clientes.filter((c) => c.active),
    [clientes],
  );

  const dias = Number(cada);
  const unidades = Number(cantidad);
  const valido = Boolean(
    cliente &&
    producto &&
    Number.isInteger(dias) &&
    dias >= 1 &&
    dias <= 365 &&
    Number.isInteger(unidades) &&
    unidades >= 1 &&
    unidades <= 999 &&
    desde &&
    (!hasta || hasta >= desde) &&
    (!propio || mensaje.trim()),
  );

  const previa =
    cliente && producto
      ? armarMensaje(propio ? mensaje : (base?.mensaje ?? ""), {
          cliente: cliente.name,
          producto: producto.name,
          farmacia: base?.farmacia ?? "la empresa",
          fecha: actual?.proxima ?? null,
        })
      : "";

  const elegirPropio = (valor: boolean) => {
    setPropio(valor);
    // Arranca del general, para retocarlo.
    if (valor && !mensaje && base) setMensaje(base.mensaje);
  };

  const guardar = async () => {
    if (!cliente || !producto || !valido) return;
    setGuardando(true);
    setError("");
    const datos: DatosDeSeguimiento = {
      everyDays: dias,
      quantity: unidades,
      startsOn: desde,
      endsOn: hasta || null,
      notes: notas.trim() || null,
      message: propio ? mensaje.trim() : null,
      autoNotify: solo,
    };
    try {
      if (actual)
        await cambiarSeguimiento(
          token,
          organizationId,
          cliente.id,
          actual.id,
          datos,
        );
      else
        await crearSeguimiento(token, organizationId, cliente.id, {
          ...datos,
          productId: producto.id,
        });
      onGuardado(actual ? "Seguimiento guardado." : "Seguimiento agregado.");
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar.");
      setGuardando(false);
    }
  };

  const etiqueta = "mb-1.5 block text-sm font-medium text-slate-700";
  const elegido =
    "flex items-center gap-3 rounded-xl border border-slate-200 p-2";
  const cambiar =
    "rounded-lg px-2 py-1 text-sm font-medium text-teal-700 hover:bg-teal-50";

  return (
    <PayableDialog
      title={actual ? "Cambiar seguimiento" : "Nuevo seguimiento"}
      onClose={onCerrar}
      amplio
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <div>
            <p className={etiqueta}>Cliente</p>
            {cliente ? (
              <div className={elegido}>
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-50 text-teal-700">
                  <UserRound size={18} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-900">
                    {cliente.name}
                  </p>
                  <p className="truncate text-sm text-slate-500">
                    {cliente.phone || "Sin teléfono"}
                  </p>
                </div>
                {clienteFijo ? null : (
                  <button
                    type="button"
                    onClick={() => setCliente(undefined)}
                    className={cambiar}
                  >
                    Cambiar
                  </button>
                )}
              </div>
            ) : (
              <Buscador
                etiqueta="Buscar el cliente"
                placeholder="Buscá por nombre, documento o teléfono…"
                lista={clientesActivos}
                texto={textoDeCliente}
                vacio="No hay clientes con ese nombre."
                renglon={(c) => (
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">
                      {c.name}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {[c.document || c.billingTaxId, telefonoDe(c)]
                        .filter(Boolean)
                        .join(" · ") || "Sin datos de contacto"}
                    </span>
                  </span>
                )}
                onElegir={(c) =>
                  setCliente({ id: c.id, name: c.name, phone: telefonoDe(c) })
                }
              />
            )}
          </div>

          <div>
            <p className={etiqueta}>Producto</p>
            {producto ? (
              <div className={elegido}>
                <ProductThumbnail
                  token={token}
                  organizationId={organizationId}
                  productId={producto.id}
                  name={producto.name}
                  preview={false}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-900">
                    {producto.name}
                  </p>
                  {producto.presentation ? (
                    <p className="truncate text-sm text-slate-500">
                      {producto.presentation}
                    </p>
                  ) : null}
                </div>
                {actual ? null : (
                  <button
                    type="button"
                    onClick={() => setProducto(undefined)}
                    className={cambiar}
                  >
                    Cambiar
                  </button>
                )}
              </div>
            ) : (
              <Buscador
                etiqueta="Buscar el producto"
                placeholder="Buscá por nombre o código de barras…"
                lista={productosActivos}
                {...(buscarProductosEnServidor
                  ? { buscarEnServidor: buscarProductosEnServidor }
                  : {})}
                texto={textoDeProducto}
                vacio="No hay productos con ese nombre o código."
                renglon={(p) => (
                  <>
                    <ProductThumbnail
                      token={token}
                      organizationId={organizationId}
                      productId={p.id}
                      name={p.name}
                      preview={false}
                      {...(p.image?.updatedAt
                        ? { version: p.image.updatedAt }
                        : {})}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-900">
                        {p.name}
                      </span>
                      <span className="block truncate text-xs text-slate-500">
                        {[p.presentation, p.laboratory?.name]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </>
                )}
                onElegir={(p) =>
                  setProducto({
                    id: p.id,
                    name: p.name,
                    presentation: p.presentation,
                  })
                }
              />
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_120px]">
            <div>
              <label htmlFor="seguimiento-cada" className={etiqueta}>
                {t("Cada cuántos días lo toma")}
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  id="seguimiento-cada"
                  inputMode="numeric"
                  value={cada}
                  onChange={(e) => setCada(e.target.value.replace(/\D/g, ""))}
                  className={`${field} !w-16`}
                />
                {INTERVALOS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={dias === n}
                    onClick={() => setCada(String(n))}
                    className={`h-8 rounded-md px-2 text-xs font-medium transition ${dias === n ? "bg-teal-700 text-white" : "bg-slate-50 text-slate-600 hover:bg-slate-100"}`}
                  >
                    {n} días
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="seguimiento-cantidad" className={etiqueta}>
                Lleva cada vez
              </label>
              <input
                id="seguimiento-cantidad"
                inputMode="numeric"
                value={cantidad}
                onChange={(e) => setCantidad(e.target.value.replace(/\D/g, ""))}
                className={field}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className={etiqueta}>Desde</p>
              <SelectorFecha
                compact
                label="Desde"
                value={desde}
                permitirVacio={false}
                onChange={setDesde}
              />
            </div>
            <div>
              <p className={etiqueta}>Hasta (opcional)</p>
              <SelectorFecha
                compact
                label="Hasta"
                value={hasta}
                vacio="Sin fecha de fin"
                min={desde}
                onChange={setHasta}
              />
            </div>
          </div>

          <div>
            <label htmlFor="seguimiento-notas" className={etiqueta}>
              Notas (opcional)
            </label>
            <textarea
              id="seguimiento-notas"
              maxLength={300}
              rows={2}
              placeholder={t(
                "Ej.: tratamiento de presión, receta del Dr. Gómez",
              )}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              className={`${field} h-auto py-2`}
            />
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:border-l lg:border-slate-100 lg:pl-6">
          <div>
            <p className={etiqueta}>Mensaje para el cliente</p>
            <div
              role="radiogroup"
              aria-label="Qué mensaje recibe"
              className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
            >
              {(
                [
                  [false, "El de la empresa"],
                  [true, "Uno para este cliente"],
                ] as const
              ).map(([valor, texto]) => (
                <button
                  key={texto}
                  type="button"
                  role="radio"
                  aria-checked={propio === valor}
                  onClick={() => elegirPropio(valor)}
                  className={`h-8 rounded-md text-sm font-medium transition ${propio === valor ? "bg-white text-teal-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
                >
                  {texto}
                </button>
              ))}
            </div>
          </div>
          {propio ? (
            <EditorDeMensaje
              id="seguimiento-mensaje"
              valor={mensaje}
              onChange={setMensaje}
            />
          ) : (
            <p className="text-xs text-slate-500">
              Usa el mensaje general, que se cambia en "WhatsApp y mensaje" de
              la pestaña Seguimientos de Clientes.
            </p>
          )}
          <VistaPrevia texto={previa} />

          <Interruptor
            titulo="Avisarle solo por WhatsApp"
            detalle="Cuando le toque reponer, el sistema le manda el mensaje sin que hagas nada. Prendelo sólo si el cliente aceptó."
            checked={solo}
            onChange={setSolo}
          />
          {solo && cliente && !whatsappLink(cliente.phone) ? (
            <p className="flex gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
              <AlertTriangle size={15} aria-hidden className="shrink-0" />
              El cliente no tiene un teléfono con código de país. Cargalo en su
              ficha para que le lleguen los avisos.
            </p>
          ) : null}
          {solo && base && !base.automatico ? (
            <p className="flex gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
              <AlertTriangle size={15} aria-hidden className="shrink-0" />
              El envío automático de la empresa está apagado: queda anotado y
              empieza a mandarse cuando lo prendas en "WhatsApp y mensaje".
            </p>
          ) : null}
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
        <Boton variante="suave" icono={<X size={15} />} onClick={onCerrar}>
          Cancelar
        </Boton>
        <Boton
          variante="primario"
          icono={<Save size={15} />}
          onClick={() => void guardar()}
          {...(!valido || guardando ? { disabled: true } : {})}
        >
          {guardando ? "Guardando…" : "Guardar"}
        </Boton>
      </div>
    </PayableDialog>
  );
}

/**
 * Avisarle a un cliente: el mensaje armado, que se puede retocar, y cómo
 * mandarlo. "Abrir WhatsApp" lo deja listo en WhatsApp; "Enviar ahora" lo
 * manda por WhatsApp Business sin abrir nada. Los dos quedan anotados.
 */
export function AvisarCliente({
  token,
  organizationId,
  seguimiento,
  puedeEnviarDirecto,
  onCerrar,
  onAvisado,
}: {
  token: string;
  organizationId: string;
  seguimiento: Seguimiento;
  puedeEnviarDirecto: boolean;
  onCerrar: () => void;
  onAvisado: (mensaje: string) => void;
}) {
  const [texto, setTexto] = useState(seguimiento.mensaje);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const enlace = whatsappLink(seguimiento.customer.phone);

  const abrir = () => {
    if (!enlace) return;
    window.open(
      `${enlace}?text=${encodeURIComponent(texto)}`,
      "_blank",
      "noopener",
    );
    // Se anota aunque falle la nota: el mensaje ya se abrió.
    void marcarAvisado(token, organizationId, seguimiento.id, texto)
      .catch(() => undefined)
      .finally(() => onAvisado("Aviso anotado."));
  };

  const enviar = async () => {
    setEnviando(true);
    setError("");
    try {
      await enviarAviso(token, organizationId, seguimiento.id, texto);
      onAvisado("Mensaje enviado por WhatsApp.");
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : "No se pudo enviar.");
      setEnviando(false);
    }
  };

  return (
    <PayableDialog
      title={`Avisarle a ${seguimiento.customer.name}`}
      onClose={onCerrar}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-2">
          <ProductThumbnail
            token={token}
            organizationId={organizationId}
            productId={seguimiento.productId}
            name={seguimiento.name}
            preview={false}
            {...(seguimiento.imageUpdatedAt
              ? { version: seguimiento.imageUpdatedAt }
              : {})}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-slate-900">
              {seguimiento.name}
            </p>
            <p className="truncate text-sm text-slate-500">
              {seguimiento.customer.phone || "Sin teléfono"}
            </p>
          </div>
        </div>
        <div>
          <label
            htmlFor="aviso-texto"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Mensaje
          </label>
          <textarea
            id="aviso-texto"
            rows={5}
            maxLength={1000}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            className={`${field} h-auto py-2 leading-relaxed`}
          />
          <p className="mt-1 text-xs text-slate-500">
            Podés retocarlo sólo para esta vez.
          </p>
        </div>
        {!enlace ? (
          <p className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            <AlertTriangle size={16} aria-hidden className="shrink-0" />
            El cliente no tiene un teléfono con código de país. Cargalo en su
            ficha para poder escribirle.
          </p>
        ) : null}
        {error ? (
          <p
            role="alert"
            className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
          >
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
          <Boton variante="suave" icono={<X size={15} />} onClick={onCerrar}>
            Cancelar
          </Boton>
          {puedeEnviarDirecto ? (
            <Boton
              variante="suave"
              icono={<Send size={15} />}
              onClick={() => void enviar()}
              {...(!enlace || !texto.trim() || enviando
                ? { disabled: true }
                : {})}
            >
              {enviando ? "Enviando…" : "Enviar ahora"}
            </Boton>
          ) : null}
          <Boton
            variante="primario"
            icono={<ExternalLink size={15} />}
            onClick={abrir}
            {...(!enlace || !texto.trim() ? { disabled: true } : {})}
          >
            Abrir WhatsApp
          </Boton>
        </div>
      </div>
    </PayableDialog>
  );
}

/** Confirmación para terminar un seguimiento: no se borra, deja de verse. */
export function TerminarSeguimiento({
  token,
  organizationId,
  seguimiento,
  onCerrar,
  onTerminado,
}: {
  token: string;
  organizationId: string;
  seguimiento: Seguimiento;
  onCerrar: () => void;
  onTerminado: (mensaje: string) => void;
}) {
  const t = useTextosDelRubro();
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  return (
    <PayableDialog title="Terminar seguimiento" onClose={onCerrar}>
      <p className="text-sm text-slate-600">
        ¿Terminar el seguimiento de <strong>{seguimiento.name}</strong> de{" "}
        <strong>{seguimiento.customer.name}</strong>? Deja de aparecer y no se
        le avisa más; {t("si lo vuelve a tomar, lo cargás de nuevo.")}
      </p>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      <div className="mt-5 flex justify-end gap-2">
        <Boton variante="suave" icono={<X size={15} />} onClick={onCerrar}>
          Volver
        </Boton>
        <Boton
          variante="peligro"
          icono={<CheckCircle2 size={15} />}
          onClick={() => {
            setEnviando(true);
            terminarSeguimiento(
              token,
              organizationId,
              seguimiento.customer.id,
              seguimiento.id,
            )
              .then(() => onTerminado("Seguimiento terminado."))
              .catch((causa: unknown) => {
                setError(
                  causa instanceof Error
                    ? causa.message
                    : "No se pudo terminar.",
                );
                setEnviando(false);
              });
          }}
          {...(enviando ? { disabled: true } : {})}
        >
          Terminar
        </Boton>
      </div>
    </PayableDialog>
  );
}
