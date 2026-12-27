import { useRef, useState, type ReactNode } from "react";
import {
  BadgePercent,
  Check,
  HandCoins,
  Landmark,
  ListChecks,
  Tag,
  Wallet,
  X,
} from "lucide-react";
import type {
  BorradorAsistenteGestion,
  PantallaDelAsistente,
} from "@gestion/contracts";

import { Boton } from "./boton";
import { MoneyInput } from "./money-input";
import { ProductFilterSelect } from "./product-filter-select";
import { SeccionVentana, VentanaPopup } from "./ventana-popup";
import {
  createCustomerAccountReceipt,
  getAccountItems,
  setProductPrice,
} from "./lib/api";
import {
  importeInicial,
  MEDIOS_DE_COBRO,
  MEDIOS_DE_PAGO,
  problemaDelPago,
  tituloDelBorrador,
  VERBO_DE_LA_OFERTA,
} from "./lib/asistente-gestion";
import {
  importeAMinor,
  imputarALoMasViejo,
  pesos,
} from "./lib/importes-asistente";
import { hoyEnArgentina } from "./lib/feriados-chat";
import { accionOferta } from "./lib/ofertas-api";
import { cambiarPrecioGeneral } from "./lib/asistente-gestion-api";
import { cajaInicial } from "./lib/active-cash-register";
import { paySupplier } from "./supplier-payables/api";

/** A qué pantalla se puede ir después de confirmar. */
export type DestinoDelAsistente = PantallaDelAsistente;

export type ResultadoDelBorrador = { texto: string; ir?: DestinoDelAsistente };

type Comunes = {
  token: string;
  organizationId: string;
  branchId: string;
  onCerrar: () => void;
  onListo: (resultado: ResultadoDelBorrador) => void;
};

/** La caja del cobro todavía no se eligió: distinto de «Sin caja». */
const SIN_ELEGIR = "sin-elegir";

const mensajeDe = (causa: unknown) =>
  causa instanceof Error ? causa.message : "No se pudo completar la operación.";

/**
 * Confirmar un borrador del asistente (SISTEMA-135): resumen editable y, al
 * confirmar, la misma llamada que hace la pantalla de cada módulo (con sus
 * permisos y validaciones). Nada se registra hasta acá.
 */
export function ConfirmarBorrador({
  borrador,
  ...comunes
}: Comunes & { borrador: BorradorAsistenteGestion }) {
  switch (borrador.tipo) {
    case "cobrar_cliente":
      return <ConfirmarCobro borrador={borrador} {...comunes} />;
    case "pagar_proveedor":
      return <ConfirmarPago borrador={borrador} {...comunes} />;
    case "cambiar_precio":
      return <ConfirmarPrecio borrador={borrador} {...comunes} />;
    case "cambiar_oferta":
      return <ConfirmarOferta borrador={borrador} {...comunes} />;
    case "crear_venta":
    case "crear_pedido":
    case "crear_oferta":
    case "crear_cliente":
    case "crear_proveedor":
      // Se abren en sus pantallas de siempre (Ventas, Nuevo pedido, Ofertas) o se
      // crean con el botón de la charla (clientes y proveedores): lo maneja
      // el panel.
      return null;
  }
}

/** Ventana común: resumen, error y pie con Cancelar y Confirmar. */
function Ventana({
  titulo,
  subtitulo,
  icono,
  ancho = "640px",
  enviando,
  error,
  puedeConfirmar,
  textoConfirmar,
  onCerrar,
  onConfirmar,
  children,
}: {
  titulo: string;
  subtitulo: string;
  icono: ReactNode;
  ancho?: "640px" | "820px";
  enviando: boolean;
  error: string;
  puedeConfirmar: boolean;
  textoConfirmar: string;
  onCerrar: () => void;
  onConfirmar: () => void;
  children: ReactNode;
}) {
  return (
    <VentanaPopup
      titulo={titulo}
      subtitulo={subtitulo}
      icono={icono}
      ancho={ancho}
      ocupado={enviando}
      onCerrar={onCerrar}
      pie={
        <>
          <Boton
            icono={<X size={15} />}
            tecla="Esc"
            disabled={enviando}
            onClick={onCerrar}
          >
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Check size={15} />}
            disabled={!puedeConfirmar || enviando}
            onClick={onConfirmar}
          >
            {enviando ? "Guardando…" : textoConfirmar}
          </Boton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {children}
        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
          >
            {error}
          </p>
        ) : null}
      </div>
    </VentanaPopup>
  );
}

/** Un envío a la vez y, si falla, se puede reintentar con la misma clave. */
function useEnvio() {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const enCurso = useRef(false);
  const enviar = async (accion: () => Promise<void>) => {
    if (enCurso.current) return;
    enCurso.current = true;
    setEnviando(true);
    setError("");
    try {
      await accion();
    } catch (causa) {
      setError(mensajeDe(causa));
    } finally {
      enCurso.current = false;
      setEnviando(false);
    }
  };
  return { enviando, error, setError, enviar };
}

// ── Cobro de cuenta corriente ──────────────────────────────────────────────

/**
 * Cobro de la cuenta corriente de un cliente: la misma llamada que «Cobrar»
 * en Cuentas corrientes, imputado a las compras más viejas y, en efectivo,
 * en la caja abierta que se elija.
 */
function ConfirmarCobro({
  borrador,
  token,
  organizationId,
  branchId,
  onCerrar,
  onListo,
}: Comunes & {
  borrador: Extract<BorradorAsistenteGestion, { tipo: "cobrar_cliente" }>;
}) {
  const [importe, setImporte] = useState(importeInicial(borrador.amountMinor));
  const [medio, setMedio] = useState(borrador.method);
  const [caja, setCaja] = useState(() =>
    cajaInicial(borrador.cajas, organizationId, branchId),
  );
  const { enviando, error, enviar } = useEnvio();
  const clave = useRef(crypto.randomUUID());
  const minor = importeAMinor(importe);
  const faltaCaja =
    caja === undefined || (borrador.requiereCaja && caja === "");
  return (
    <Ventana
      titulo={tituloDelBorrador(borrador)}
      subtitulo={
        borrador.saldoMinor !== null
          ? `Saldo de la cuenta corriente: ${pesos(borrador.saldoMinor)}. Se imputa a las compras más viejas.`
          : "Se imputa a las compras más viejas."
      }
      icono={<HandCoins size={20} />}
      enviando={enviando}
      error={error}
      puedeConfirmar={Boolean(minor) && !faltaCaja}
      textoConfirmar={minor ? `Cobrar ${pesos(String(minor))}` : "Cobrar"}
      onCerrar={onCerrar}
      onConfirmar={() =>
        void enviar(async () => {
          const pendientes = await getAccountItems(
            token,
            organizationId,
            branchId,
            borrador.customerId,
          );
          const imputaciones = imputarALoMasViejo(pendientes.items, minor!);
          if (!imputaciones)
            throw new Error(
              "El importe supera lo que debe el cliente. Revisalo en Cuentas corrientes.",
            );
          const hecho = await createCustomerAccountReceipt(
            token,
            organizationId,
            branchId,
            borrador.customerId,
            minor!,
            medio,
            undefined,
            caja || undefined,
            clave.current,
            imputaciones,
          );
          onListo({
            texto: `Cobro de ${pesos(hecho.amountMinor)} a ${borrador.customerName} registrado.`,
            ir: "Cuentas corrientes",
          });
        })
      }
    >
      <SeccionVentana titulo="Cobro" icono={<Wallet size={18} />}>
        <div className="grid gap-3 sm:grid-cols-2">
          <MoneyInput
            label="Importe"
            labelClassName="block text-sm"
            value={importe}
            onChange={setImporte}
          />
          <div className="text-sm">
            <p>Medio</p>
            <div className="mt-1">
              <ProductFilterSelect
                compact
                label="Medio de cobro"
                value={medio}
                icon={<Wallet size={16} />}
                options={MEDIOS_DE_COBRO}
                onChange={(valor) => setMedio(valor as typeof medio)}
              />
            </div>
          </div>
          {borrador.cajas.length ? (
            <div className="text-sm sm:col-span-2">
              <p>Caja</p>
              <div className="mt-1">
                <ProductFilterSelect
                  compact
                  label="Caja abierta"
                  value={caja ?? SIN_ELEGIR}
                  icon={<Landmark size={16} />}
                  options={[
                    ...(caja === undefined
                      ? [{ value: SIN_ELEGIR, label: "Elegí la caja" }]
                      : []),
                    ...(borrador.requiereCaja
                      ? []
                      : [{ value: "", label: "Sin caja" }]),
                    ...borrador.cajas.map((c) => ({
                      value: c.id,
                      label: c.nombre,
                    })),
                  ]}
                  onChange={(valor) => {
                    if (valor !== SIN_ELEGIR) setCaja(valor);
                  }}
                />
              </div>
            </div>
          ) : null}
        </div>
      </SeccionVentana>
    </Ventana>
  );
}

// ── Pago a un proveedor ─────────────────────────────────────────────────────

function ConfirmarPago({
  borrador,
  token,
  organizationId,
  branchId,
  onCerrar,
  onListo,
}: Comunes & {
  borrador: Extract<BorradorAsistenteGestion, { tipo: "pagar_proveedor" }>;
}) {
  const [facturaId, setFacturaId] = useState(borrador.invoiceId ?? "");
  const [importe, setImporte] = useState(importeInicial(borrador.amountMinor));
  const [medio, setMedio] = useState(borrador.method);
  const { enviando, error, enviar } = useEnvio();
  const clave = useRef(crypto.randomUUID());
  const factura = borrador.facturas.find((f) => f.id === facturaId);
  const minor = importeAMinor(importe);
  const problema = problemaDelPago(minor, factura?.balanceMinor);
  return (
    <Ventana
      titulo={tituloDelBorrador(borrador)}
      subtitulo="Elegí la factura y revisá el importe. El pago se registra con fecha de hoy."
      icono={<Landmark size={20} />}
      enviando={enviando}
      error={error || (facturaId && importe ? (problema ?? "") : "")}
      puedeConfirmar={!problema}
      textoConfirmar={minor ? `Pagar ${pesos(String(minor))}` : "Pagar"}
      onCerrar={onCerrar}
      onConfirmar={() =>
        void enviar(async () => {
          await paySupplier(
            { token, organizationId, branchId },
            { id: factura!.id, balanceMinor: factura!.balanceMinor },
            {
              operationId: clave.current,
              amountMinor: String(minor),
              expectedBalanceMinor: factura!.balanceMinor,
              paidOn: hoyEnArgentina(),
              method: medio,
            },
          );
          onListo({
            texto: `Pago de ${pesos(String(minor))} a ${borrador.supplierName} registrado.`,
            ir: "Cuentas por pagar",
          });
        })
      }
    >
      <SeccionVentana titulo="Pago" icono={<Wallet size={18} />}>
        <div className="flex flex-col gap-3">
          <div className="text-sm">
            <p>Factura</p>
            <div className="mt-1">
              <ProductFilterSelect
                compact
                label="Factura"
                value={facturaId}
                icon={<ListChecks size={16} />}
                options={[
                  ...(facturaId
                    ? []
                    : [{ value: "", label: "Elegí la factura" }]),
                  ...borrador.facturas.map((f) => ({
                    value: f.id,
                    label: `${f.nombre} · ${f.detalle ?? ""}`,
                  })),
                ]}
                onChange={(id) => {
                  setFacturaId(id);
                  const elegida = borrador.facturas.find((f) => f.id === id);
                  if (!importe && elegida)
                    setImporte(importeInicial(elegida.balanceMinor));
                }}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <MoneyInput
              label="Importe"
              labelClassName="block text-sm"
              value={importe}
              onChange={setImporte}
            />
            <div className="text-sm">
              <p>Medio</p>
              <div className="mt-1">
                <ProductFilterSelect
                  compact
                  label="Medio de pago"
                  value={medio}
                  icon={<Wallet size={16} />}
                  options={MEDIOS_DE_PAGO}
                  onChange={(valor) => setMedio(valor as typeof medio)}
                />
              </div>
            </div>
          </div>
        </div>
      </SeccionVentana>
    </Ventana>
  );
}

// ── Precio ──────────────────────────────────────────────────────────────────

function ConfirmarPrecio({
  borrador,
  token,
  organizationId,
  onCerrar,
  onListo,
}: Comunes & {
  borrador: Extract<BorradorAsistenteGestion, { tipo: "cambiar_precio" }>;
}) {
  const [listaId, setListaId] = useState(borrador.priceListId);
  const [importe, setImporte] = useState(importeInicial(borrador.amountMinor));
  const { enviando, error, enviar } = useEnvio();
  const lista = borrador.listas.find((l) => l.id === listaId);
  const minor = importeAMinor(importe);
  return (
    <Ventana
      titulo={tituloDelBorrador(borrador)}
      subtitulo={
        lista?.amountMinor
          ? `Precio actual en ${lista.name}: ${pesos(lista.amountMinor)}.`
          : `${lista?.name ?? "La lista"} todavía no tiene precio para este producto.`
      }
      icono={<Tag size={20} />}
      enviando={enviando}
      error={error}
      puedeConfirmar={Boolean(minor)}
      textoConfirmar="Guardar precio"
      onCerrar={onCerrar}
      onConfirmar={() =>
        void enviar(async () => {
          // El Precio general se cambia como en Productos; las otras listas,
          // como en Listas de precios.
          if (lista?.general)
            await cambiarPrecioGeneral(
              token,
              organizationId,
              borrador.productId,
              minor!,
            );
          else
            await setProductPrice(
              token,
              organizationId,
              listaId,
              borrador.productId,
              minor!,
            );
          onListo({
            texto: `${borrador.productName}: ${pesos(String(minor))} en ${lista?.name ?? "la lista"}.`,
            ir: lista?.general ? "Productos" : "Listas de precios",
          });
        })
      }
    >
      <SeccionVentana titulo="Precio nuevo" icono={<Tag size={18} />}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="text-sm">
            <p>Lista de precios</p>
            <div className="mt-1">
              <ProductFilterSelect
                compact
                label="Lista de precios"
                value={listaId}
                icon={<ListChecks size={16} />}
                options={borrador.listas.map((l) => ({
                  value: l.id,
                  label: l.amountMinor
                    ? `${l.name} · ${pesos(l.amountMinor)}`
                    : l.name,
                }))}
                onChange={setListaId}
              />
            </div>
          </div>
          <MoneyInput
            label="Precio"
            labelClassName="block text-sm"
            value={importe}
            onChange={setImporte}
          />
        </div>
      </SeccionVentana>
    </Ventana>
  );
}

// ── Estado de una oferta ────────────────────────────────────────────────────

const HECHO = {
  publicar: "publicada",
  pausar: "pausada",
  reanudar: "reanudada",
  finalizar: "finalizada",
} as const;

function ConfirmarOferta({
  borrador,
  token,
  organizationId,
  onCerrar,
  onListo,
}: Comunes & {
  borrador: Extract<BorradorAsistenteGestion, { tipo: "cambiar_oferta" }>;
}) {
  const { enviando, error, enviar } = useEnvio();
  const verbo = VERBO_DE_LA_OFERTA[borrador.accion];
  return (
    <Ventana
      titulo={tituloDelBorrador(borrador)}
      subtitulo="Cambia el estado de la oferta para pedidos y catálogo."
      icono={<BadgePercent size={20} />}
      enviando={enviando}
      error={error}
      puedeConfirmar
      textoConfirmar={verbo}
      onCerrar={onCerrar}
      onConfirmar={() =>
        void enviar(async () => {
          await accionOferta(
            token,
            organizationId,
            borrador.offerId,
            borrador.accion,
          );
          onListo({
            texto: `Oferta «${borrador.offerName}» ${HECHO[borrador.accion]}.`,
            ir: "Ofertas",
          });
        })
      }
    >
      <p className="text-sm text-slate-600">
        ¿{verbo} la oferta <strong>«{borrador.offerName}»</strong>?
      </p>
    </Ventana>
  );
}
