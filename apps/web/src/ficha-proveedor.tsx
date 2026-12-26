import { useEffect, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Banknote,
  CalendarDays,
  ChevronRight,
  FileText,
  History,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  ReceiptText,
  Repeat,
  ShoppingBasket,
  ShoppingCart,
  StickyNote,
  TrendingDown,
  TrendingUp,
  UserRound,
  Wallet,
} from "lucide-react";

import { Boton } from "./boton";
import { ComprasPorMes, Dato, Indicador } from "./ficha-cliente";
import type { Party } from "./lib/api";
import { fechaCorta, haceCuanto, variacion } from "./lib/ficha-cliente";
import {
  cambioDeCosto,
  compraMinimaTexto,
  estadosDeCompra,
  movimientosDelProveedor,
  type FiltroDeMovimientos,
  numeroDeComprobante,
  plazoHabitual,
} from "./lib/ficha-proveedor";
import { getFichaProveedor, type FichaProveedor } from "./lib/fichas-api";
import { formatMoneyMinor } from "./lib/report-format";
import { whatsappLink } from "./lib/whatsapp-link";
import { Pagination } from "./pagination";
import { ProductThumbnail } from "./product-image";
import {
  creditReasonLabels,
  documentLabels,
  dueLabels,
  paymentMethods,
} from "./supplier-payables/api";
import { PayableDialog } from "./supplier-payables/dialog";
import { Tarjeta, TarjetaConMas } from "./tarjeta-con-mas";
import { PlazosDeProveedor } from "./plazos-de-proveedor";

const pesos = (minor: string) => formatMoneyMinor(minor);

const tonoDeCompra: Record<string, string> = {
  ORDERED: "bg-sky-50 text-sky-700",
  PARTIALLY_RECEIVED: "bg-amber-50 text-amber-700",
  RECEIVED: "bg-emerald-50 text-emerald-700",
  CANCELLED: "bg-slate-100 text-slate-500",
};
const tonoDeVencimiento: Record<string, string> = {
  PAID: "bg-emerald-50 text-emerald-700",
  OVERDUE: "bg-rose-50 text-rose-700",
  TODAY: "bg-amber-50 text-amber-700",
  SOON: "bg-amber-50 text-amber-700",
  UPCOMING: "bg-sky-50 text-sky-700",
  UNDATED: "bg-slate-100 text-slate-500",
};

function Etiqueta({ tono, children }: { tono: string; children: ReactNode }) {
  return (
    <span
      className={`inline-flex shrink-0 rounded-md px-1.5 py-0.5 text-xs font-medium ${tono}`}
    >
      {children}
    </span>
  );
}

/** Una fila que abre algo en otra pantalla, o un renglón quieto si no puede. */
function Fila({
  onAbrir,
  etiqueta,
  children,
}: {
  onAbrir: (() => void) | undefined;
  etiqueta: string;
  children: ReactNode;
}) {
  const contenido = (
    <>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
        {children}
      </div>
      {onAbrir ? (
        <ChevronRight
          size={16}
          aria-hidden
          className="shrink-0 text-slate-300 group-hover:text-teal-600"
        />
      ) : null}
    </>
  );
  return onAbrir ? (
    <button
      type="button"
      aria-label={etiqueta}
      onClick={onAbrir}
      className="group flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50"
    >
      {contenido}
    </button>
  ) : (
    <div className="flex items-center gap-3 px-3 py-2.5">{contenido}</div>
  );
}

function Vacio({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
      {children}
    </p>
  );
}

/** Cuántos movimientos se ven en la ficha; el resto, en el historial completo. */
const ULTIMOS_MOVIMIENTOS = 10;

type Compra = NonNullable<FichaProveedor["compras"]>["lista"]["items"][number];
type Pago = NonNullable<FichaProveedor["cuenta"]>["pagos"][number];

function FilaDeCompra({
  c,
  onCompra,
}: {
  c: Compra;
  onCompra: ((id: string) => void) | undefined;
}) {
  return (
    <Fila
      etiqueta={`Abrir la compra del ${fechaCorta(c.createdAt)} en Compras`}
      onAbrir={onCompra ? () => onCompra(c.id) : undefined}
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-700"
      >
        <ShoppingCart size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
          Compra
          <span className="text-sm font-normal text-slate-500">
            {fechaCorta(c.createdAt)}
            {c.reference ? ` · Ref. ${c.reference}` : ""}
          </span>
          <Etiqueta
            tono={tonoDeCompra[c.status] ?? "bg-slate-100 text-slate-500"}
          >
            {estadosDeCompra[c.status] ?? c.status}
          </Etiqueta>
        </p>
        <p className="text-xs text-slate-500">
          {c.branchName} · {c.renglones}{" "}
          {c.renglones === 1 ? "producto" : "productos"}
        </p>
      </div>
      <div className="text-right">
        <p className="font-semibold text-slate-900">{pesos(c.recibidoMinor)}</p>
        {c.recibidoMinor !== c.pedidoMinor ? (
          <p className="text-xs text-slate-500">
            de {pesos(c.pedidoMinor)} pedidos
          </p>
        ) : null}
      </div>
    </Fila>
  );
}

function FilaDePago({
  p,
  onDeuda,
}: {
  p: Pago;
  onDeuda: ((id: string) => void) | undefined;
}) {
  return (
    <Fila
      etiqueta={`Abrir la deuda del pago del ${fechaCorta(p.paidOn)}`}
      onAbrir={onDeuda ? () => onDeuda(p.invoiceId) : undefined}
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700"
      >
        <Banknote size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
          Pago
          <span className="text-sm font-normal text-slate-500">
            {fechaCorta(p.paidOn)} · {paymentMethods[p.method] ?? p.method}
          </span>
          {p.voidedAt ? (
            <Etiqueta tono="bg-slate-100 text-slate-500">Anulado</Etiqueta>
          ) : null}
        </p>
        <p className="truncate text-xs text-slate-500">
          {[p.comprobante ? `Factura ${p.comprobante}` : "", p.reference ?? ""]
            .filter(Boolean)
            .join(" · ") || "Sin referencia"}
        </p>
      </div>
      <span
        className={`font-semibold ${p.voidedAt ? "text-slate-400 line-through" : "text-emerald-700"}`}
      >
        − {pesos(p.amountMinor)}
      </span>
    </Fila>
  );
}

/** Botones para ver todo junto, sólo las compras o sólo los pagos. */
function SelectorDeMovimientos({
  valor,
  opciones,
  onCambio,
}: {
  valor: FiltroDeMovimientos;
  opciones: { valor: FiltroDeMovimientos; texto: string }[];
  onCambio: (valor: FiltroDeMovimientos) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Qué movimientos ver"
      className="flex gap-1 rounded-lg bg-slate-50 p-1"
    >
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={valor === o.valor}
          onClick={() => onCambio(o.valor)}
          className={`h-8 rounded-md px-3 text-xs font-medium transition ${valor === o.valor ? "bg-teal-700 text-white shadow-sm" : "text-slate-500 hover:bg-white"}`}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}

/** Todas las compras (paginadas) o todos los pagos, en un diálogo aparte. */
function HistorialCompleto({
  token,
  organizationId,
  proveedor,
  pagos,
  inicial,
  primeras,
  conCompras,
  onCompra,
  onDeuda,
  onCerrar,
}: {
  token: string;
  organizationId: string;
  proveedor: Party;
  pagos: Pago[] | null;
  inicial: "compras" | "pagos";
  /** La primera página ya la trajo la ficha: el diálogo abre completo. */
  primeras: NonNullable<FichaProveedor["compras"]>["lista"] | undefined;
  conCompras: boolean;
  onCompra: ((id: string) => void) | undefined;
  onDeuda: ((id: string) => void) | undefined;
  onCerrar: () => void;
}) {
  const [vista, setVista] = useState<FiltroDeMovimientos>(inicial);
  const [pagina, setPagina] = useState(1);
  const [lista, setLista] = useState(primeras);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!conCompras) return;
    let activo = true;
    setError("");
    void getFichaProveedor(token, organizationId, proveedor.id, pagina)
      .then((leida) => {
        if (activo && leida.compras) setLista(leida.compras.lista);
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
  }, [token, organizationId, proveedor.id, pagina, conCompras]);
  // Abrir una fila lleva a otra pantalla: el diálogo se cierra antes.
  const abrir = (accion: () => void) => {
    onCerrar();
    accion();
  };
  return (
    <PayableDialog
      amplio
      title={`Historial con ${proveedor.name}`}
      onClose={onCerrar}
    >
      {conCompras && pagos ? (
        <div className="mb-3 flex">
          <SelectorDeMovimientos
            valor={vista}
            opciones={[
              { valor: "compras", texto: "Compras" },
              { valor: "pagos", texto: "Pagos" },
            ]}
            onCambio={setVista}
          />
        </div>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700"
        >
          {error}
        </p>
      ) : vista === "pagos" ? (
        !pagos?.length ? (
          <Vacio>Todavía no le registraste pagos.</Vacio>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {pagos.map((p) => (
              <li key={p.id}>
                <FilaDePago
                  p={p}
                  onDeuda={
                    onDeuda ? (id) => abrir(() => onDeuda(id)) : undefined
                  }
                />
              </li>
            ))}
          </ul>
        )
      ) : !lista ? (
        <p className="aparece-si-tarda p-6 text-sm text-slate-500">
          Cargando las compras…
        </p>
      ) : !lista.items.length ? (
        <Vacio>Todavía no le compraste.</Vacio>
      ) : (
        <>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {lista.items.map((c) => (
              <li key={c.id}>
                <FilaDeCompra
                  c={c}
                  onCompra={
                    onCompra ? (id) => abrir(() => onCompra(id)) : undefined
                  }
                />
              </li>
            ))}
          </ul>
          {lista.paginas > 1 ? (
            <div className="mt-3">
              <Pagination
                total={lista.total}
                currentPage={lista.pagina}
                totalPages={lista.paginas}
                pageSize={20}
                noun="compras"
                label="Páginas de compras"
                onChange={setPagina}
              />
            </div>
          ) : null}
        </>
      )}
    </PayableDialog>
  );
}

/**
 * Ficha del proveedor (SISTEMA-163): una pantalla propia con sus datos
 * arriba, lo que le compro y le pago en un solo bloque (todo, sólo compras o
 * sólo pagos), cuánto le debo, las notas de crédito y a qué costo le compro.
 * Cada parte se ve con su permiso (Compras / Cuentas por pagar).
 */
export function FichaProveedorVista({
  token,
  organizationId,
  proveedor,
  puedeEditar,
  onVolver,
  onEditar,
  onPlazosGuardados,
  onCompra,
  onDeuda,
}: {
  token: string;
  organizationId: string;
  proveedor: Party;
  puedeEditar: boolean;
  onVolver: () => void;
  onEditar: () => void;
  /** Vuelve a pedir los proveedores (SISTEMA-204). */
  onPlazosGuardados?: () => void;
  /** Abre la compra en Compras; sin la pantalla, las filas no se abren. */
  onCompra?: (purchaseId: string) => void;
  /** Abre la deuda en Cuentas por pagar. */
  onDeuda?: (invoiceId: string) => void;
}) {
  const [ficha, setFicha] = useState<FichaProveedor>();
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState<FiltroDeMovimientos>("todo");
  const [historial, setHistorial] = useState(false);
  const [plazosAbiertos, setPlazosAbiertos] = useState(false);
  // Plazos por producto (SISTEMA-204): sobre el habitual, y sólo si lo hay.
  const plazosPropios = proveedor.plazos?.length ?? 0;
  const conPlazo =
    proveedor.accountEnabled === true && proveedor.accountTermDays != null;
  const puedePlazos =
    puedeEditar &&
    conPlazo &&
    proveedor.active &&
    !proveedor.porEnviar &&
    proveedor.plazos !== undefined;

  useEffect(() => {
    let activo = true;
    setError("");
    void getFichaProveedor(token, organizationId, proveedor.id)
      .then((leida) => {
        if (activo) setFicha(leida);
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
  }, [token, organizationId, proveedor.id]);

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

  const compras = ficha?.compras ?? null;
  const cuenta = ficha?.cuenta ?? null;
  const resumen = compras?.resumen;
  const cambio = resumen
    ? variacion(resumen.ultimos12MesesMinor, resumen.anteriores12MesesMinor)
    : null;
  const vencido = cuenta ? BigInt(cuenta.vencidoMinor) > 0n : false;
  const whatsapp = whatsappLink(proveedor.phone);
  // Con un solo permiso, el bloque muestra sólo lo que se puede ver.
  const filtroEfectivo: FiltroDeMovimientos = !compras
    ? "pagos"
    : !cuenta
      ? "compras"
      : filtro;
  const ultimos = movimientosDelProveedor(
    compras?.lista.items ?? [],
    cuenta?.pagos ?? [],
    filtroEfectivo,
  ).slice(0, ULTIMOS_MOVIMIENTOS);
  const totalCompras = compras?.lista.total ?? 0;
  const totalPagos = cuenta?.pagos.length ?? 0;

  // Los indicadores que se pueden ver, en orden de importancia: los 4 primeros.
  const indicadores: ReactNode[] = [];
  if (cuenta)
    indicadores.push(
      <Indicador
        key="saldo"
        tono="marca"
        titulo="Le debo"
        icono={<Wallet size={15} />}
        valor={pesos(cuenta.saldoMinor)}
        detalle={
          vencido ? (
            <span className="inline-flex items-center gap-1 font-medium text-rose-700">
              <AlertTriangle size={14} aria-hidden />
              {pesos(cuenta.vencidoMinor)} vencido
            </span>
          ) : cuenta.proximoVencimiento ? (
            `Nada vencido · próximo vence el ${fechaCorta(cuenta.proximoVencimiento)}`
          ) : BigInt(cuenta.saldoMinor) > 0n ? (
            "Nada vencido"
          ) : (
            "Al día"
          )
        }
      />,
    );
  if (resumen)
    indicadores.push(
      <Indicador
        key="anio"
        {...(cuenta ? {} : { tono: "marca" as const })}
        titulo="Comprado en 12 meses"
        icono={<CalendarDays size={15} />}
        valor={pesos(resumen.ultimos12MesesMinor)}
        detalle={
          cambio ? (
            <span className="inline-flex items-center gap-1 font-medium text-slate-600">
              {cambio.porcentaje >= 0 ? (
                <TrendingUp size={14} aria-hidden />
              ) : (
                <TrendingDown size={14} aria-hidden />
              )}
              {cambio.texto} contra el año anterior
            </span>
          ) : (
            `${pesos(resumen.totalMinor)} desde ${fechaCorta(resumen.primeraCompra)}`
          )
        }
      />,
    );
  if (cuenta)
    indicadores.push(
      <Indicador
        key="pagado"
        titulo="Pagado en 12 meses"
        icono={<Banknote size={15} />}
        valor={pesos(cuenta.pagado12MesesMinor)}
        detalle={
          BigInt(cuenta.notasEsperadasMinor) > 0n
            ? `Espero ${pesos(cuenta.notasEsperadasMinor)} en notas de crédito`
            : `${cuenta.deudasAbiertas} ${cuenta.deudasAbiertas === 1 ? "deuda abierta" : "deudas abiertas"}`
        }
      />,
    );
  if (resumen)
    indicadores.push(
      <Indicador
        key="ultima"
        titulo="Última compra"
        icono={<Repeat size={15} />}
        valor={haceCuanto(resumen.diasDesdeUltima)}
        detalle={
          compras?.porRecibir
            ? `${compras.porRecibir} ${compras.porRecibir === 1 ? "pedido" : "pedidos"} por recibir`
            : resumen.frecuenciaDias
              ? `Compro cada ${resumen.frecuenciaDias} días`
              : fechaCorta(resumen.ultimaCompra)
        }
      />,
    );
  if (resumen)
    indicadores.push(
      <Indicador
        key="promedio"
        titulo="Compra promedio"
        icono={<ShoppingCart size={15} />}
        valor={pesos(resumen.ticketPromedioMinor)}
        detalle={`${resumen.compras} ${resumen.compras === 1 ? "compra recibida" : "compras recibidas"}`}
      />,
    );

  return (
    // Llena el alto que le da la pantalla (Clientes / Proveedores), sin
    // pasarse: así no estira la página más allá del menú lateral.
    <div className="flex flex-1 flex-col gap-4">
      {plazosAbiertos ? (
        <PlazosDeProveedor
          token={token}
          organizationId={organizationId}
          proveedor={proveedor}
          onCerrar={() => setPlazosAbiertos(false)}
          onGuardado={() => {
            setPlazosAbiertos(false);
            onPlazosGuardados?.();
          }}
        />
      ) : null}
      <header className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-4 p-4">
          <Boton icono={<ArrowLeft size={15} />} tecla="Esc" onClick={onVolver}>
            Proveedores
          </Boton>
          <span
            aria-hidden
            className="grid size-14 shrink-0 place-items-center rounded-2xl bg-marca-970 text-2xl font-semibold text-marca-535"
          >
            {proveedor.name.trim().slice(0, 1).toLocaleUpperCase("es") || "P"}
          </span>
          <div className="min-w-0 flex-1 max-sm:min-w-[11rem]">
            <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold text-slate-900">
              {proveedor.name}
              <span
                className={`whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ${proveedor.accountEnabled ? "bg-sky-50 text-sky-700" : "bg-slate-100 text-slate-500"}`}
              >
                {proveedor.accountEnabled
                  ? "Cuenta corriente"
                  : "Sin cuenta corriente"}
              </span>
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {resumen?.primeraCompra
                ? `Le compro desde el ${fechaCorta(resumen.primeraCompra)}`
                : ficha
                  ? "Todavía sin compras recibidas"
                  : "\u00a0"}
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
          {puedeEditar ? (
            <Boton
              variante="suave"
              icono={<Pencil size={15} />}
              onClick={onEditar}
            >
              Editar proveedor
            </Boton>
          ) : null}
        </div>
        <dl className="grid gap-x-6 gap-y-4 border-t border-slate-100 px-4 py-4 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
          <Dato icono={<FileText size={16} />} titulo="CUIT / Documento">
            {proveedor.taxId ? (
              <span className="font-medium text-slate-800">
                {proveedor.taxId}
              </span>
            ) : null}
          </Dato>
          <Dato icono={<UserRound size={16} />} titulo="Persona de contacto">
            {proveedor.contactName ? (
              <span className="font-medium text-slate-800">
                {proveedor.contactName}
              </span>
            ) : null}
          </Dato>
          <Dato icono={<Phone size={16} />} titulo="Teléfono">
            {proveedor.phone ? (
              <a
                href={`tel:${proveedor.phone.replace(/[^\d+]/g, "")}`}
                className="font-medium text-slate-800 hover:text-teal-700"
              >
                {proveedor.phone}
              </a>
            ) : null}
          </Dato>
          <Dato icono={<Mail size={16} />} titulo="Correo">
            {proveedor.email ? (
              <a
                href={`mailto:${proveedor.email}`}
                className="font-medium text-slate-800 hover:text-teal-700"
                title={proveedor.email}
              >
                {proveedor.email}
              </a>
            ) : null}
          </Dato>
          <Dato icono={<MapPin size={16} />} titulo="Dirección">
            {proveedor.address ? (
              <span
                className="font-medium text-slate-800"
                title={proveedor.address}
              >
                {proveedor.address}
              </span>
            ) : null}
          </Dato>
          <Dato icono={<CalendarDays size={16} />} titulo="Plazo habitual">
            <span className="font-medium text-slate-800">
              {plazoHabitual(proveedor)}
              {puedePlazos ? (
                <button
                  type="button"
                  onClick={() => setPlazosAbiertos(true)}
                  className="mt-0.5 block whitespace-normal text-left text-xs font-medium text-teal-700 hover:underline"
                >
                  {plazosPropios
                    ? `${plazosPropios} ${plazosPropios === 1 ? "plazo distinto" : "plazos distintos"} por producto`
                    : "Agregar plazos por producto"}
                </button>
              ) : plazosPropios && conPlazo ? (
                <span className="mt-0.5 block whitespace-normal text-xs font-normal text-slate-500">
                  {plazosPropios}{" "}
                  {plazosPropios === 1 ? "plazo distinto" : "plazos distintos"}{" "}
                  por producto
                </span>
              ) : null}
            </span>
          </Dato>
          <Dato icono={<ShoppingBasket size={16} />} titulo="Compra mínima">
            <span className="font-medium text-slate-800">
              {compraMinimaTexto(proveedor)}
            </span>
          </Dato>
        </dl>
        {proveedor.notes ? (
          <div className="mx-4 mb-4 flex gap-2 rounded-lg border border-amber-100 bg-amber-50/60 px-3 py-2 text-sm text-slate-700">
            <StickyNote
              size={16}
              aria-hidden
              className="mt-0.5 shrink-0 text-amber-600"
            />
            <p className="whitespace-pre-wrap">{proveedor.notes}</p>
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
      {ficha && (!ficha.puedeVerCompras || !ficha.puedeVerCuenta) ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {!ficha.puedeVerCompras && !ficha.puedeVerCuenta
            ? "No tenés permiso para ver compras ni cuentas por pagar: la ficha muestra sólo los datos del proveedor."
            : !ficha.puedeVerCompras
              ? "No tenés permiso para ver compras: la ficha muestra sólo su cuenta."
              : "No tenés permiso para ver cuentas por pagar: la ficha muestra sólo las compras."}
        </p>
      ) : null}

      {indicadores.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {indicadores.slice(0, 4)}
        </div>
      ) : null}

      {ficha && (compras || cuenta) ? (
        <div className="grid flex-1 items-stretch gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          {/* El gráfico, ancho arriba; compras y pagos llegan hasta abajo. */}
          <div className="flex min-w-0 flex-col gap-4">
            {compras && resumen?.compras ? (
              <Tarjeta
                titulo="Lo recibido en los últimos 12 meses"
                icono={<CalendarDays size={17} />}
              >
                <ComprasPorMes meses={compras.meses} />
              </Tarjeta>
            ) : null}
            <section className="flex min-w-0 flex-1 flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <h3 className="flex flex-1 items-center gap-2 text-base font-semibold text-slate-800">
                  <ArrowLeftRight
                    size={17}
                    aria-hidden
                    className="text-teal-600"
                  />
                  {compras && cuenta
                    ? "Compras y pagos"
                    : compras
                      ? "Compras"
                      : "Pagos"}
                </h3>
                {compras && cuenta ? (
                  <SelectorDeMovimientos
                    valor={filtro}
                    opciones={[
                      { valor: "todo", texto: "Todo" },
                      { valor: "compras", texto: `Compras (${totalCompras})` },
                      { valor: "pagos", texto: `Pagos (${totalPagos})` },
                    ]}
                    onCambio={setFiltro}
                  />
                ) : null}
                {totalCompras + totalPagos ? (
                  <Boton
                    variante="suave"
                    icono={<History size={15} />}
                    onClick={() => setHistorial(true)}
                  >
                    Ver historial completo
                  </Boton>
                ) : null}
              </div>
              {!ultimos.length ? (
                <p className="grid flex-1 place-items-center rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                  {filtroEfectivo === "pagos"
                    ? "Todavía no le registraste pagos. Se cargan desde Cuentas por pagar."
                    : filtroEfectivo === "compras"
                      ? "Todavía no le compraste. Las compras que le hagas desde Compras aparecen acá."
                      : "Todavía no hay compras ni pagos con este proveedor."}
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {ultimos.map((m) => (
                    <li key={m.tipo === "compra" ? m.compra.id : m.pago.id}>
                      {m.tipo === "compra" ? (
                        <FilaDeCompra c={m.compra} onCompra={onCompra} />
                      ) : (
                        <FilaDePago p={m.pago} onDeuda={onDeuda} />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* La última tarjeta se estira: las dos columnas terminan parejas. */}
          <div className="flex flex-col gap-4 [&>*:last-child]:flex-1">
            {cuenta ? (
              cuenta.deudas.length ? (
                <TarjetaConMas
                  titulo="Deudas"
                  tituloCompleto={`Deudas con ${proveedor.name}`}
                  icono={<ReceiptText size={17} />}
                  accion={
                    cuenta.deudasAbiertas ? (
                      <span className="text-sm text-slate-500">
                        {cuenta.deudasAbiertas}{" "}
                        {cuenta.deudasAbiertas === 1 ? "abierta" : "abiertas"}
                      </span>
                    ) : undefined
                  }
                  items={cuenta.deudas}
                  claseLista="divide-y divide-slate-100 rounded-xl border border-slate-200"
                  clave={(d) => d.id}
                  renglon={(d, cerrar) => (
                    <Fila
                      etiqueta={`Abrir la deuda ${numeroDeComprobante(d.pointOfSale, d.documentNumber)} en Cuentas por pagar`}
                      onAbrir={
                        onDeuda
                          ? () => {
                              cerrar();
                              onDeuda(d.id);
                            }
                          : undefined
                      }
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {documentLabels[d.documentType] ?? d.documentType}{" "}
                          {numeroDeComprobante(d.pointOfSale, d.documentNumber)}
                        </p>
                        <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          {fechaCorta(d.issuedOn)}
                          <Etiqueta
                            tono={
                              tonoDeVencimiento[d.dueStatus] ??
                              "bg-slate-100 text-slate-500"
                            }
                          >
                            {dueLabels[d.dueStatus] ?? d.dueStatus}
                            {d.nextDueOn && d.balanceMinor !== "0"
                              ? ` · ${fechaCorta(d.nextDueOn)}`
                              : ""}
                          </Etiqueta>
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold text-slate-900">
                          {pesos(d.balanceMinor)}
                        </p>
                        <p className="text-xs text-slate-500">
                          de {pesos(d.amountMinor)}
                        </p>
                      </div>
                    </Fila>
                  )}
                />
              ) : (
                <Tarjeta titulo="Deudas" icono={<ReceiptText size={17} />}>
                  <Vacio>No tiene deudas registradas.</Vacio>
                </Tarjeta>
              )
            ) : null}

            {cuenta?.notas.length ? (
              <TarjetaConMas
                titulo="Notas de crédito"
                tituloCompleto={`Notas de crédito de ${proveedor.name}`}
                icono={<FileText size={17} />}
                items={cuenta.notas}
                claseLista="divide-y divide-slate-100 rounded-xl border border-slate-200"
                clave={(n) => n.id}
                renglon={(n, cerrar) => (
                  <Fila
                    etiqueta="Abrir la deuda de la nota de crédito"
                    onAbrir={
                      onDeuda
                        ? () => {
                            cerrar();
                            onDeuda(n.invoiceId);
                          }
                        : undefined
                    }
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                        {creditReasonLabels[
                          n.reason as keyof typeof creditReasonLabels
                        ] ?? n.reason}
                        {n.voidedAt ? (
                          <Etiqueta tono="bg-slate-100 text-slate-500">
                            Anulada
                          </Etiqueta>
                        ) : n.status === "EXPECTED" ? (
                          <Etiqueta tono="bg-amber-50 text-amber-700">
                            La espero
                          </Etiqueta>
                        ) : (
                          <Etiqueta tono="bg-emerald-50 text-emerald-700">
                            Recibida
                          </Etiqueta>
                        )}
                      </p>
                      <p className="text-xs text-slate-500">
                        {n.issuedOn
                          ? `${fechaCorta(n.issuedOn)}${n.documentNumber ? ` · N° ${n.documentNumber}` : ""}`
                          : `Cargada el ${fechaCorta(n.createdAt)}`}
                      </p>
                    </div>
                    <span
                      className={`text-sm font-semibold ${n.voidedAt ? "text-slate-400 line-through" : "text-slate-900"}`}
                    >
                      {pesos(n.amountMinor)}
                    </span>
                  </Fila>
                )}
              />
            ) : null}

            {compras?.productos.length ? (
              <TarjetaConMas
                titulo="Lo que más le compro"
                tituloCompleto={`Lo que más le compro a ${proveedor.name}`}
                icono={<Package size={17} />}
                items={compras.productos}
                claseLista="space-y-2"
                clave={(p) => p.productId}
                renglon={(p) => {
                  const costo = cambioDeCosto(p.cambioCostoPorcentaje);
                  return (
                    <div className="flex items-center gap-3 rounded-lg border border-slate-100 p-2">
                      <ProductThumbnail
                        token={token}
                        organizationId={organizationId}
                        productId={p.productId}
                        name={p.productName}
                        preview={false}
                        {...(p.imageUpdatedAt
                          ? { version: p.imageUpdatedAt }
                          : {})}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {p.productName}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {p.unidades.toLocaleString("es-AR")} u. · última{" "}
                          {fechaCorta(p.ultimaCompra)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold text-slate-900">
                          {pesos(p.ultimoCostoMinor)}
                        </p>
                        {costo ? (
                          <p
                            className={`inline-flex items-center gap-0.5 text-xs font-medium ${costo.tono === "sube" ? "text-rose-700" : costo.tono === "baja" ? "text-emerald-700" : "text-slate-500"}`}
                          >
                            {costo.tono === "sube" ? (
                              <TrendingUp size={12} aria-hidden />
                            ) : costo.tono === "baja" ? (
                              <TrendingDown size={12} aria-hidden />
                            ) : null}
                            {costo.texto}
                          </p>
                        ) : (
                          <p className="text-xs text-slate-400">último costo</p>
                        )}
                      </div>
                    </div>
                  );
                }}
              />
            ) : null}
          </div>
        </div>
      ) : null}

      {historial ? (
        <HistorialCompleto
          token={token}
          organizationId={organizationId}
          proveedor={proveedor}
          pagos={cuenta?.pagos ?? null}
          inicial={filtroEfectivo === "pagos" ? "pagos" : "compras"}
          primeras={compras?.lista}
          conCompras={Boolean(compras)}
          onCompra={onCompra}
          onDeuda={onDeuda}
          onCerrar={() => setHistorial(false)}
        />
      ) : null}
    </div>
  );
}
