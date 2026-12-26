import { useEffect, useState, type ReactNode } from "react";
import {
  AlarmClock,
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  FileText,
  History,
  Landmark,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Receipt,
  Repeat,
  ShoppingBag,
  StickyNote,
  Store,
  Tag,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";

import { Boton } from "./boton";
import { ClientePuntos } from "./cliente-puntos";
import type { CatalogProduct, Party } from "./lib/api";
import {
  comprobanteDeVenta,
  fechaCorta,
  fechaLarga,
  haceCuanto,
  mesCorto,
  precioUnitario,
  variacion,
} from "./lib/ficha-cliente";
import { getFichaCliente, type FichaCliente } from "./lib/fichas-api";
import { getPuntosCliente, type PuntosCliente } from "./lib/puntos-api";
import { paymentLabels } from "./lib/report-charts";
import { formatMoneyMinor } from "./lib/report-format";
import { whatsappLink } from "./lib/whatsapp-link";
import { Pagination } from "./pagination";
import type {
  PaginaDeMascotas,
  PaginaDeRecetas,
  PaginaDeTrabajos,
} from "@gestion/contracts";
import { getMascotas } from "./lib/mascotas-api";
import { MascotasDelCliente } from "./mascotas-del-cliente";
import { getRecetas, getTrabajos } from "./lib/optica-api";
import { OpticaDelCliente, type OpticaEnLaFicha } from "./optica-del-cliente";
import { ProductThumbnail } from "./product-image";
import { useModulo } from "./lib/empresas";
import { EditorDeSeguimiento, type Edicion } from "./seguimientos-cliente";
import { PayableDialog } from "./supplier-payables/dialog";
import { Tarjeta, TarjetaConMas } from "./tarjeta-con-mas";

const pesos = (minor: string) => formatMoneyMinor(minor);

export function Indicador({
  titulo,
  valor,
  detalle,
  icono,
  tono = "neutro",
}: {
  titulo: string;
  valor: string;
  detalle?: ReactNode;
  icono: ReactNode;
  tono?: "neutro" | "marca";
}) {
  return (
    <div
      className={`rounded-xl border p-4 shadow-sm ${tono === "marca" ? "border-marca-908 bg-marca-970" : "border-slate-200 bg-white"}`}
    >
      <p className="flex items-center gap-2 text-xs font-medium tracking-wide text-slate-500 uppercase">
        <span
          aria-hidden
          className="grid size-7 place-items-center rounded-lg bg-white text-teal-600 shadow-sm"
        >
          {icono}
        </span>
        {titulo}
      </p>
      <p
        className={`mt-2 text-2xl font-semibold ${tono === "marca" ? "text-marca-535" : "text-slate-900"}`}
      >
        {valor}
      </p>
      {detalle ? (
        <div className="mt-0.5 text-sm text-slate-500">{detalle}</div>
      ) : null}
    </div>
  );
}

/** Lo comprado en los últimos 12 meses: barras de un solo color. */
export function ComprasPorMes({
  meses,
}: {
  meses: { mes: string; totalMinor: string; compras: number }[];
}) {
  const maximo = Math.max(...meses.map((m) => Number(m.totalMinor)), 1);
  return (
    <>
      <div
        aria-hidden
        className="flex h-40 items-end gap-0.5 border-b border-slate-200"
      >
        {meses.map((m) => {
          const alto = (Number(m.totalMinor) / maximo) * 100;
          return (
            <div
              key={m.mes}
              className="group relative flex h-full flex-1 items-end justify-center px-0.5"
            >
              <div
                className="w-full max-w-9 rounded-t bg-marca-535 transition-opacity group-hover:opacity-80"
                style={{
                  height: `${Number(m.totalMinor) ? Math.max(alto, 2) : 0}%`,
                }}
              />
              <span className="pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-lg bg-slate-900 px-2 py-1 text-xs whitespace-nowrap text-white shadow group-hover:block">
                {mesCorto(m.mes)} {m.mes.slice(0, 4)}: {pesos(m.totalMinor)} ·{" "}
                {m.compras} {m.compras === 1 ? "compra" : "compras"}
              </span>
            </div>
          );
        })}
      </div>
      <div aria-hidden className="mt-1 flex gap-0.5">
        {meses.map((m) => (
          <span
            key={m.mes}
            className="flex-1 text-center text-[11px] text-slate-500"
          >
            {mesCorto(m.mes)}
          </span>
        ))}
      </div>
      {/* Una tabla no respeta el alto de 1 px de sr-only y estiraba la
          página más que el menú lateral: el div la recorta. */}
      <div className="sr-only">
        <table>
          <caption>Compras por mes</caption>
          <tbody>
            {meses.map((m) => (
              <tr key={m.mes}>
                <th>{m.mes}</th>
                <td>{pesos(m.totalMinor)}</td>
                <td>{m.compras} compras</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Cuántas compras se ven en la ficha; el resto, en "Ver historial completo". */
const ULTIMAS_COMPRAS = 8;

type Venta = NonNullable<FichaCliente["ventas"]>["items"][number];

/** El detalle de una compra, en una ventana: datos, productos y total. */
function DetalleDeVenta({
  venta,
  token,
  organizationId,
  onCerrar,
}: {
  venta: Venta;
  token: string;
  organizationId: string;
  onCerrar: () => void;
}) {
  const unidades = venta.renglones.reduce((s, r) => s + r.quantity, 0);
  const pagos = venta.pagos.map((p) => paymentLabels[p] ?? p).join(" + ");
  return (
    <PayableDialog title="Detalle de la compra" onClose={onCerrar}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl bg-marca-970 p-4">
          <div className="min-w-0">
            <p className="text-base font-semibold text-slate-900 first-letter:uppercase">
              {fechaLarga(venta.completedAt)}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {venta.catalogo ? (
                <span className="rounded-md bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700">
                  Pedido del catálogo online
                </span>
              ) : null}
              {venta.devuelta ? (
                <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                  Con devolución
                </span>
              ) : null}
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
              Total
            </p>
            <p className="text-3xl font-semibold text-marca-535">
              {pesos(venta.totalMinor)}
            </p>
          </div>
        </div>

        <dl className="grid gap-3 sm:grid-cols-3">
          <Dato icono={<Store size={16} />} titulo="Sucursal">
            <span className="font-medium text-slate-800">
              {venta.branchName}
            </span>
          </Dato>
          <Dato icono={<Receipt size={16} />} titulo="Comprobante">
            <span className="font-medium text-slate-800">
              {comprobanteDeVenta(venta.documentType)}
            </span>
          </Dato>
          <Dato icono={<Wallet size={16} />} titulo="Pagó con">
            {pagos ? (
              <span className="font-medium text-slate-800">{pagos}</span>
            ) : null}
          </Dato>
        </dl>

        <section aria-label="Productos de la compra">
          <h3 className="mb-2 text-sm font-semibold text-slate-700">
            {venta.renglones.length}{" "}
            {venta.renglones.length === 1 ? "producto" : "productos"} ·{" "}
            {unidades} {unidades === 1 ? "unidad" : "unidades"}
          </h3>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {venta.renglones.map((r, i) => (
              <li
                key={`${r.productId ?? r.name}-${i}`}
                className="flex items-center gap-4 p-3"
              >
                <ProductThumbnail
                  token={token}
                  organizationId={organizationId}
                  name={r.name}
                  preview={false}
                  {...(r.productId ? { productId: r.productId } : {})}
                  {...(r.imageUpdatedAt ? { version: r.imageUpdatedAt } : {})}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900">{r.name}</p>
                  {r.presentation ? (
                    <p className="text-sm text-slate-500">{r.presentation}</p>
                  ) : null}
                </div>
                <p className="text-sm whitespace-nowrap text-slate-500">
                  {r.quantity} ×{" "}
                  {pesos(precioUnitario(r.totalMinor, r.quantity))}
                </p>
                <p className="w-28 text-right font-semibold whitespace-nowrap text-slate-900">
                  {pesos(r.totalMinor)}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <p className="text-lg font-semibold text-slate-900">
            Total {pesos(venta.totalMinor)}
          </p>
          <Boton variante="suave" icono={<X size={15} />} onClick={onCerrar}>
            Cerrar
          </Boton>
        </div>
      </div>
    </PayableDialog>
  );
}

/** Las compras; un click abre su detalle en una ventana. */
function ListaDeCompras({
  ventas,
  token,
  organizationId,
}: {
  ventas: Venta[];
  token: string;
  organizationId: string;
}) {
  const [abierta, setAbierta] = useState<Venta>();
  return (
    <>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {ventas.map((venta) => (
          <li key={venta.id}>
            <button
              type="button"
              aria-label={`Ver el detalle de la compra del ${fechaLarga(venta.completedAt)}`}
              onClick={() => setAbierta(venta)}
              className="group flex w-full flex-wrap items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50"
            >
              <div className="min-w-0 flex-1 basis-40">
                <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                  {new Date(venta.completedAt).toLocaleString("es-AR", {
                    dateStyle: "short",
                    timeStyle: "short",
                    hourCycle: "h23",
                    timeZone: "America/Argentina/Buenos_Aires",
                  })}
                  {venta.catalogo ? (
                    <span className="rounded-md bg-violet-50 px-1.5 py-0.5 text-xs font-medium text-violet-700">
                      Catálogo online
                    </span>
                  ) : null}
                  {venta.devuelta ? (
                    <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-xs font-medium text-amber-700">
                      Con devolución
                    </span>
                  ) : null}
                </p>
                <p className="text-xs text-slate-500">
                  {[
                    venta.branchName,
                    `${venta.renglones.length} ${venta.renglones.length === 1 ? "producto" : "productos"}`,
                    venta.pagos.map((p) => paymentLabels[p] ?? p).join(" + "),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <span className="font-semibold text-slate-900">
                {pesos(venta.totalMinor)}
              </span>
              <ChevronRight
                size={16}
                aria-hidden
                className="shrink-0 text-slate-300 group-hover:text-teal-600"
              />
            </button>
          </li>
        ))}
      </ul>
      {abierta ? (
        <DetalleDeVenta
          venta={abierta}
          token={token}
          organizationId={organizationId}
          onCerrar={() => setAbierta(undefined)}
        />
      ) : null}
    </>
  );
}

/** Todo el historial, paginado, en un diálogo aparte. */
function HistorialCompleto({
  token,
  organizationId,
  cliente,
  primeras,
  onCerrar,
}: {
  token: string;
  organizationId: string;
  cliente: Party;
  /** La primera página ya la trajo la ficha: el diálogo abre completo. */
  primeras: FichaCliente["ventas"];
  onCerrar: () => void;
}) {
  const [pagina, setPagina] = useState(1);
  const [ventas, setVentas] = useState(primeras);
  const [error, setError] = useState("");
  useEffect(() => {
    let activo = true;
    setError("");
    void getFichaCliente(token, organizationId, cliente.id, pagina)
      .then((leida) => {
        if (activo) setVentas(leida.ventas);
      })
      .catch((cause: unknown) => {
        if (activo)
          setError(
            cause instanceof Error ? cause.message : "No se pudo cargar.",
          );
      });
    return () => {
      activo = false;
    };
  }, [token, organizationId, cliente.id, pagina]);
  return (
    <PayableDialog
      amplio
      title={`Historial de compras de ${cliente.name}`}
      onClose={onCerrar}
    >
      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700"
        >
          {error}
        </p>
      ) : !ventas ? (
        <p className="aparece-si-tarda p-6 text-sm text-slate-500">
          Cargando el historial…
        </p>
      ) : (
        <>
          <ListaDeCompras
            key={ventas.pagina}
            ventas={ventas.items}
            token={token}
            organizationId={organizationId}
          />
          {ventas.paginas > 1 ? (
            <div className="mt-3">
              <Pagination
                total={ventas.total}
                currentPage={ventas.pagina}
                totalPages={ventas.paginas}
                pageSize={20}
                noun="compras"
                label="Páginas del historial"
                onChange={setPagina}
              />
            </div>
          ) : null}
        </>
      )}
    </PayableDialog>
  );
}

/** Un dato del cliente con su ícono; vacío se ve apagado. */
export function Dato({
  icono,
  titulo,
  children,
}: {
  icono: ReactNode;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-50 text-slate-500"
      >
        {icono}
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-medium text-slate-500">{titulo}</dt>
        <dd className="truncate text-sm">
          {children || <span className="text-slate-400">Sin cargar</span>}
        </dd>
      </div>
    </div>
  );
}

/**
 * Ficha del cliente (SISTEMA-163): una pantalla propia con sus datos arriba,
 * lo que compró (las últimas y el historial completo aparte), cada cuánto,
 * qué productos repite para hacerle seguimiento, y su cuenta corriente,
 * puntos y pedidos del catálogo. Tenga o no cuenta corriente.
 */
export function FichaClienteVista({
  token,
  organizationId,
  cliente,
  listaDePrecios,
  puntos,
  onVolver,
  onEditar,
  onAviso,
  productos,
  onVerSeguimientos,
  onVerMascota,
  optica,
}: {
  token: string;
  organizationId: string;
  cliente: Party;
  listaDePrecios: string;
  puntos?: { puedeAjustar: boolean };
  onVolver: () => void;
  onEditar: () => void;
  onAviso: (mensaje: string) => void;
  /** Para elegir el producto de un seguimiento nuevo. */
  productos?: CatalogProduct[];
  /** Lleva a la pestaña Seguimientos, filtrada por este cliente. */
  onVerSeguimientos?: () => void;
  /** Con mascotas (una veterinaria, SISTEMA-202): abre la ficha de una. */
  onVerMascota?: (id: string) => void;
  /** Con recetas y trabajos (una óptica, SISTEMA-206). */
  optica?: OpticaEnLaFicha;
}) {
  const [ficha, setFicha] = useState<FichaCliente>();
  const [puntosLeidos, setPuntosLeidos] = useState<PuntosCliente>();
  const [mascotas, setMascotas] = useState<PaginaDeMascotas>();
  const conMascotas = Boolean(onVerMascota);
  const [recetas, setRecetas] = useState<PaginaDeRecetas>();
  const [trabajos, setTrabajos] = useState<PaginaDeTrabajos>();
  const conOptica = Boolean(optica);
  const sucursalDeOptica = optica?.branchId;
  const [error, setError] = useState("");
  const [historial, setHistorial] = useState(false);
  const [edicion, setEdicion] = useState<Edicion>();
  const conSeguimientos = useModulo("SEGUIMIENTOS");
  // Sube después de guardar un seguimiento: vuelve a leer la ficha.
  const [recarga, setRecarga] = useState(0);
  const alCambiarSeguimientos = (mensaje: string) => {
    setEdicion(undefined);
    setRecarga((n) => n + 1);
    onAviso(mensaje);
  };

  const conPuntos = Boolean(puntos);
  useEffect(() => {
    let activo = true;
    setError("");
    // Los puntos, junto con la ficha: si llegan después empujan lo de abajo
    // (SISTEMA-194). Si fallan, su recuadro los vuelve a pedir y lo dice.
    void Promise.all([
      getFichaCliente(token, organizationId, cliente.id),
      conPuntos && !recarga
        ? getPuntosCliente(token, organizationId, cliente.id, 1).catch(
            () => undefined,
          )
        : undefined,
      conMascotas
        ? getMascotas(token, organizationId, { cliente: cliente.id }).catch(
            () => undefined,
          )
        : undefined,
      conOptica
        ? getRecetas(token, organizationId, { cliente: cliente.id }).catch(
            () => undefined,
          )
        : undefined,
      sucursalDeOptica
        ? getTrabajos(token, organizationId, {
            branchId: sucursalDeOptica,
            cliente: cliente.id,
            estado: "TODOS",
          }).catch(() => undefined)
        : undefined,
    ])
      .then(([leida, puntosDelCliente, susMascotas, susRecetas, suyos]) => {
        if (!activo) return;
        if (susRecetas) setRecetas(susRecetas);
        if (suyos) setTrabajos(suyos);
        if (susMascotas) setMascotas(susMascotas);
        if (puntosDelCliente) setPuntosLeidos(puntosDelCliente);
        setFicha(leida);
      })
      .catch((cause: unknown) => {
        if (activo)
          setError(
            cause instanceof Error ? cause.message : "No se pudo cargar.",
          );
      });
    return () => {
      activo = false;
    };
  }, [
    token,
    organizationId,
    cliente.id,
    recarga,
    conPuntos,
    conMascotas,
    conOptica,
    sucursalDeOptica,
  ]);

  // Esc vuelve al listado, salvo que haya un diálogo abierto encima.
  useEffect(() => {
    const alTeclear = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape" || document.querySelector("dialog[open]"))
        return;
      onVolver();
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [onVolver]);

  const resumen = ficha?.resumen;
  const cambio = resumen
    ? variacion(resumen.ultimos12MesesMinor, resumen.anteriores12MesesMinor)
    : null;
  const documento = cliente.billingTaxId || cliente.document;
  const domicilio = [
    cliente.billingAddress,
    cliente.billingCity,
    cliente.billingProvince,
  ]
    .filter(Boolean)
    .join(", ");
  const telefono = cliente.billingPhone || cliente.phone;
  const correo = cliente.billingEmail || cliente.email;
  const whatsapp = whatsappLink(telefono);
  const atrasados = ficha?.productos?.filter((p) => p.atrasado) ?? [];
  // Lo que hay que recordarle va primero: no puede quedar detrás de "Ver más".
  const masLleva = [
    ...atrasados,
    ...(ficha?.productos?.filter((p) => !p.atrasado) ?? []),
  ];
  const ultimas = ficha?.ventas?.items.slice(0, ULTIMAS_COMPRAS) ?? [];
  const hayMas = (ficha?.ventas?.total ?? 0) > ultimas.length;
  const relacion = Boolean(ficha?.cuentaCorriente || ficha?.catalogo || puntos);

  return (
    // Llena el alto que le da la pantalla (Clientes / Proveedores), sin
    // pasarse: así no estira la página más allá del menú lateral.
    <div className="flex flex-1 flex-col gap-4">
      <header className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-4 p-4">
          <Boton icono={<ArrowLeft size={15} />} tecla="Esc" onClick={onVolver}>
            Clientes
          </Boton>
          <span
            aria-hidden
            className="grid size-14 shrink-0 place-items-center rounded-2xl bg-marca-970 text-2xl font-semibold text-marca-535"
          >
            {cliente.name.trim().slice(0, 1).toLocaleUpperCase("es") || "C"}
          </span>
          <div className="min-w-0 flex-1 basis-40">
            <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold text-slate-900">
              {cliente.name}
              {/* En el celular van en su renglón, y también lo de abajo en
                  dos: al llegar la ficha nada baja (SISTEMA-194). */}
              <span className="flex flex-wrap gap-2 max-sm:w-full">
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-medium ${cliente.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
                >
                  {cliente.active ? "Activo" : "Eliminado"}
                </span>
                {ficha?.cuentaCorriente?.habilitada ? (
                  <span className="rounded-md bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">
                    Cuenta corriente
                  </span>
                ) : null}
              </span>
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              <span className="max-sm:block">
                {resumen?.primeraCompra
                  ? `Cliente desde el ${fechaCorta(resumen.primeraCompra)}`
                  : ficha
                    ? "Todavía sin compras"
                    : "\u00a0"}
              </span>
              {resumen ? <span className="max-sm:hidden"> · </span> : null}
              Ficha {cliente.id.slice(0, 8)}
            </p>
          </div>
          {whatsapp ? (
            <a
              href={whatsapp}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
            >
              <MessageCircle size={15} aria-hidden />
              WhatsApp
            </a>
          ) : null}
          <Boton
            variante="suave"
            icono={<Pencil size={15} />}
            onClick={onEditar}
          >
            Editar cliente
          </Boton>
        </div>
        <dl className="grid gap-x-6 gap-y-4 border-t border-slate-100 px-4 py-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          <Dato icono={<FileText size={16} />} titulo="CUIT / CUIL / DNI">
            {documento ? (
              <span className="font-medium text-slate-800">{documento}</span>
            ) : null}
          </Dato>
          <Dato icono={<Landmark size={16} />} titulo="Condición frente al IVA">
            {cliente.billingVatCondition ? (
              <span className="font-medium text-slate-800">
                {cliente.billingVatCondition}
              </span>
            ) : null}
          </Dato>
          <Dato icono={<MapPin size={16} />} titulo="Domicilio">
            {domicilio ? (
              <span className="font-medium text-slate-800" title={domicilio}>
                {domicilio}
              </span>
            ) : null}
          </Dato>
          <Dato icono={<Phone size={16} />} titulo="Teléfono">
            {telefono ? (
              <a
                href={`tel:${telefono.replace(/[^\d+]/g, "")}`}
                className="font-medium text-slate-800 hover:text-teal-700"
              >
                {telefono}
              </a>
            ) : null}
          </Dato>
          <Dato icono={<Mail size={16} />} titulo="Correo">
            {correo ? (
              <a
                href={`mailto:${correo}`}
                className="font-medium text-slate-800 hover:text-teal-700"
                title={correo}
              >
                {correo}
              </a>
            ) : null}
          </Dato>
          <Dato icono={<Tag size={16} />} titulo="Lista de precios">
            <span className="font-medium text-slate-800">{listaDePrecios}</span>
          </Dato>
        </dl>
        {cliente.notes ? (
          <div className="mx-4 mb-4 flex gap-2 rounded-lg border border-amber-100 bg-amber-50/60 px-3 py-2 text-sm text-slate-700">
            <StickyNote
              size={16}
              aria-hidden
              className="mt-0.5 shrink-0 text-amber-600"
            />
            <p className="whitespace-pre-wrap">{cliente.notes}</p>
          </div>
        ) : null}
      </header>

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700"
        >
          {error}
        </p>
      ) : null}
      {!ficha && !error ? (
        <p className="aparece-si-tarda rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Cargando la ficha…
        </p>
      ) : null}

      {ficha && !ficha.puedeVerVentas ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          No tenés permiso para ver ventas: la ficha muestra sólo los datos del
          cliente.
        </p>
      ) : null}

      {resumen ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Indicador
            tono="marca"
            titulo="Comprado en total"
            icono={<ShoppingBag size={15} />}
            valor={pesos(resumen.totalMinor)}
            detalle={
              resumen.compras
                ? `${resumen.compras.toLocaleString("es-AR")} ${resumen.compras === 1 ? "compra" : "compras"} desde ${fechaCorta(resumen.primeraCompra)}`
                : "Todavía no compró"
            }
          />
          <Indicador
            titulo="Últimos 12 meses"
            icono={<CalendarDays size={15} />}
            valor={pesos(resumen.ultimos12MesesMinor)}
            detalle={
              cambio ? (
                <span
                  className={`inline-flex items-center gap-1 font-medium ${cambio.porcentaje >= 0 ? "text-emerald-700" : "text-rose-700"}`}
                >
                  {cambio.porcentaje >= 0 ? (
                    <TrendingUp size={14} aria-hidden />
                  ) : (
                    <TrendingDown size={14} aria-hidden />
                  )}
                  {cambio.texto} contra el año anterior
                </span>
              ) : (
                "Sin compras el año anterior para comparar"
              )
            }
          />
          <Indicador
            titulo="Ticket promedio"
            icono={<Receipt size={15} />}
            valor={pesos(resumen.ticketPromedioMinor)}
            detalle={`${resumen.unidades.toLocaleString("es-AR")} unidades en total`}
          />
          <Indicador
            titulo="Última compra"
            icono={<Repeat size={15} />}
            valor={haceCuanto(resumen.diasDesdeUltima)}
            detalle={
              resumen.frecuenciaDias
                ? `${fechaCorta(resumen.ultimaCompra)} · compra cada ${resumen.frecuenciaDias} días`
                : fechaCorta(resumen.ultimaCompra)
            }
          />
        </div>
      ) : null}

      {ficha ? (
        <div className="grid flex-1 items-stretch gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          {/* El gráfico, ancho arriba; las últimas compras llegan hasta abajo. */}
          <div className="flex min-w-0 flex-col gap-4">
            {ficha.meses && resumen?.compras ? (
              <Tarjeta
                titulo="Compras de los últimos 12 meses"
                icono={<CalendarDays size={17} />}
              >
                <ComprasPorMes meses={ficha.meses} />
              </Tarjeta>
            ) : null}
            {ficha.ventas ? (
              <section className="flex min-w-0 flex-1 flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-base font-semibold text-slate-800">
                    <ShoppingBag
                      size={17}
                      aria-hidden
                      className="text-teal-600"
                    />
                    Últimas compras
                    {ficha.ventas.total ? (
                      <span className="text-sm font-normal text-slate-500">
                        {ultimas.length} de{" "}
                        {ficha.ventas.total.toLocaleString("es-AR")}
                      </span>
                    ) : null}
                  </h3>
                  {ficha.ventas.total ? (
                    <Boton
                      variante="suave"
                      icono={<History size={15} />}
                      onClick={() => setHistorial(true)}
                    >
                      Ver historial completo
                    </Boton>
                  ) : null}
                </div>
                {!ultimas.length ? (
                  <p className="grid flex-1 place-items-center rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                    Todavía no compró. Cuando le vendas eligiéndolo en Ventas,
                    sus compras aparecen acá.
                  </p>
                ) : (
                  <>
                    <ListaDeCompras
                      ventas={ultimas}
                      token={token}
                      organizationId={organizationId}
                    />
                    {hayMas ? (
                      <button
                        type="button"
                        onClick={() => setHistorial(true)}
                        className="mt-3 self-center text-sm font-medium text-teal-700 hover:underline"
                      >
                        Ver las {ficha.ventas.total.toLocaleString("es-AR")}{" "}
                        compras
                      </button>
                    ) : null}
                  </>
                )}
              </section>
            ) : (
              <div className="hidden xl:block" />
            )}
          </div>

          {/* La última tarjeta se estira: las dos columnas terminan parejas. */}
          <div className="flex flex-col gap-4 [&>*:last-child]:flex-1">
            {onVerMascota ? (
              <MascotasDelCliente
                token={token}
                organizationId={organizationId}
                cliente={cliente}
                mascotas={mascotas}
                onVer={onVerMascota}
              />
            ) : null}
            {optica ? (
              <OpticaDelCliente
                token={token}
                organizationId={organizationId}
                cliente={cliente}
                optica={optica}
                recetas={recetas}
                trabajos={trabajos}
                onCambio={(mensaje) => {
                  setRecarga((n) => n + 1);
                  onAviso(mensaje);
                }}
              />
            ) : null}
            {conSeguimientos && ficha.seguimientos?.activos ? (
              <button
                type="button"
                onClick={onVerSeguimientos}
                disabled={!onVerSeguimientos}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition hover:border-teal-200 hover:bg-teal-50/40 disabled:cursor-default"
              >
                <AlarmClock
                  size={17}
                  aria-hidden
                  className="shrink-0 text-teal-600"
                />
                <span className="min-w-0 flex-1 text-sm text-slate-700">
                  <strong className="font-semibold text-slate-900">
                    {ficha.seguimientos.activos}{" "}
                    {ficha.seguimientos.activos === 1
                      ? "seguimiento"
                      : "seguimientos"}
                  </strong>
                  {ficha.seguimientos.paraAvisar ? (
                    <span className="ml-2 rounded-md bg-amber-50 px-1.5 py-0.5 text-xs font-medium text-amber-700">
                      {ficha.seguimientos.paraAvisar} para avisar
                    </span>
                  ) : (
                    <span className="text-slate-500"> · al día</span>
                  )}
                </span>
                {onVerSeguimientos ? (
                  <ChevronRight
                    size={16}
                    aria-hidden
                    className="shrink-0 text-slate-400"
                  />
                ) : null}
              </button>
            ) : null}
            {relacion ? (
              <section
                aria-label="Cuenta, puntos y catálogo"
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                {ficha.cuentaCorriente || ficha.catalogo ? (
                  <div className="grid grid-cols-2 divide-x divide-slate-100">
                    {ficha.cuentaCorriente ? (
                      <div className="p-4">
                        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                          <Wallet
                            size={14}
                            aria-hidden
                            className="text-teal-600"
                          />
                          Cuenta corriente
                        </p>
                        <p
                          className={`mt-1 text-xl font-semibold ${Number(ficha.cuentaCorriente.saldoMinor) > 0 ? "text-rose-700" : "text-slate-900"}`}
                        >
                          {pesos(ficha.cuentaCorriente.saldoMinor)}
                        </p>
                        <p className="text-xs text-slate-500">
                          {Number(ficha.cuentaCorriente.saldoMinor) > 0
                            ? "Debe"
                            : "Al día"}
                          {ficha.cuentaCorriente.habilitada
                            ? ficha.cuentaCorriente.limiteMinor === null
                              ? " · sin límite"
                              : ` · límite ${pesos(ficha.cuentaCorriente.limiteMinor)}`
                            : " · deshabilitada"}
                        </p>
                      </div>
                    ) : null}
                    {ficha.catalogo ? (
                      <div className="p-4">
                        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                          <Store
                            size={14}
                            aria-hidden
                            className="text-violet-600"
                          />
                          Catálogo online
                        </p>
                        <p className="mt-1 text-xl font-semibold text-slate-900">
                          {ficha.catalogo.pedidos}{" "}
                          <span className="text-sm font-normal text-slate-500">
                            {ficha.catalogo.pedidos === 1
                              ? "pedido"
                              : "pedidos"}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {ficha.catalogo.ultimoPedido
                            ? `El último el ${fechaCorta(ficha.catalogo.ultimoPedido)}`
                            : "Todavía sin pedidos"}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {puntos ? (
                  <ClientePuntos
                    token={token}
                    organizationId={organizationId}
                    customerId={cliente.id}
                    inicial={puntosLeidos}
                    puedeAjustar={puntos.puedeAjustar}
                    onAviso={onAviso}
                  />
                ) : null}
              </section>
            ) : null}

            {masLleva.length ? (
              <TarjetaConMas
                titulo="Lo que más lleva"
                tituloCompleto={`Lo que más lleva ${cliente.name}`}
                icono={<Repeat size={17} />}
                {...(atrasados.length
                  ? {
                      accion: (
                        <span className="whitespace-nowrap rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                          {atrasados.length} a recordar
                        </span>
                      ),
                    }
                  : {})}
                items={masLleva}
                claseLista="space-y-2"
                clave={(p) => p.productId}
                renglon={(p) => (
                  <div
                    className={`flex items-center gap-3 rounded-lg border p-2 ${p.atrasado ? "border-amber-200 bg-amber-50/50" : "border-slate-100"}`}
                  >
                    <ProductThumbnail
                      token={token}
                      organizationId={organizationId}
                      productId={p.productId}
                      name={p.name}
                      preview={false}
                      {...(p.imageUpdatedAt
                        ? { version: p.imageUpdatedAt }
                        : {})}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {p.name}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {p.compras} {p.compras === 1 ? "vez" : "veces"}
                        {p.cadaDias ? ` · cada ${p.cadaDias} días` : ""} ·
                        última {fechaCorta(p.ultimaCompra)}
                      </p>
                      {p.atrasado && p.proximaCompra ? (
                        <p className="text-xs font-medium text-amber-700">
                          Le tocaba el {fechaCorta(p.proximaCompra)}: ofrecéselo
                        </p>
                      ) : p.proximaCompra ? (
                        <p className="text-xs text-teal-700">
                          Próxima compra estimada: {fechaCorta(p.proximaCompra)}
                        </p>
                      ) : null}
                    </div>
                    {conSeguimientos &&
                    ficha.puedeCambiarSeguimientos &&
                    !ficha.seguimientos?.productos.includes(p.productId) ? (
                      <button
                        type="button"
                        onClick={() =>
                          setEdicion({
                            tipo: "nuevo",
                            cliente: {
                              id: cliente.id,
                              name: cliente.name,
                              phone: telefono ?? null,
                            },
                            producto: {
                              id: p.productId,
                              name: p.name,
                              presentation: p.presentation,
                            },
                            ...(p.cadaDias ? { everyDays: p.cadaDias } : {}),
                          })
                        }
                        aria-label={`Hacer seguimiento de ${p.name}`}
                        className="shrink-0 rounded-md px-2 py-1 text-xs! font-medium text-teal-700 hover:bg-teal-50"
                      >
                        Seguir
                      </button>
                    ) : null}
                  </div>
                )}
              />
            ) : null}
          </div>
        </div>
      ) : null}

      {edicion ? (
        <EditorDeSeguimiento
          token={token}
          organizationId={organizationId}
          edicion={edicion}
          productos={productos ?? []}
          onCerrar={() => setEdicion(undefined)}
          onGuardado={alCambiarSeguimientos}
        />
      ) : null}
      {historial ? (
        <HistorialCompleto
          token={token}
          organizationId={organizationId}
          cliente={cliente}
          primeras={ficha?.ventas}
          onCerrar={() => setHistorial(false)}
        />
      ) : null}
    </div>
  );
}
