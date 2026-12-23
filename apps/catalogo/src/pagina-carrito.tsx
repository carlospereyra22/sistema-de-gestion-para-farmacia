import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowLeftRight,
  BadgePercent,
  Banknote,
  CreditCard,
  PartyPopper,
  LogIn,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Wallet,
  WalletCards,
} from "lucide-react";

import { useQueda, useSeguirComprando } from "./lib/al-volver";
import { conAviso } from "./lib/aviso";
import { claveDeRecuerdo } from "./lib/recuerdo";
import { BarraMinimo } from "./barra-minimo";
import { CarritoPuntos } from "./carrito-puntos";
import type { ContextoCatalogo } from "./catalogo";
import { FotoConFicha } from "./foto-con-ficha";
import {
  cotizarCarrito,
  enviarPedido,
  getProductosCatalogo,
  IngresoRequeridoError,
  type Entrega,
  type FormaDePago,
  type OfertaDelProducto,
  type PuntosDelCarrito,
} from "./lib/api";
import {
  AYUDA_FORMA,
  avisoDeTransferencia,
  despuesDeConfirmar,
  formaInicial,
  NOMBRE_FORMA,
  opcionesDePago,
} from "./lib/formas-de-pago";
import {
  actualizarPrecios,
  avanceAlMinimo,
  minimoParaEntrega,
  cambiarCantidad,
  pesos,
  totalEstimado,
  unidadesEnCarrito,
  type RenglonCarrito,
} from "./lib/carrito";
import { faltaEnLaEntrega } from "./lib/sucursal";

const nuevoId = () => crypto.randomUUID();

const ICONO_FORMA: Record<FormaDePago, typeof Banknote> = {
  CARD: CreditCard,
  MERCADO_PAGO: WalletCards,
  CASH: Banknote,
  TRANSFER: ArrowLeftRight,
  ACCOUNT: Wallet,
};

/** La farmacia no prendió ninguna forma de pago (SISTEMA-179). */
const SIN_FORMAS_DE_PAGO =
  "El local todavía no configuró cómo cobrar en el catálogo. Consultale cómo pagar.";

/** Carrito y confirmación del pedido (SISTEMA-107). */
export function CatalogoPublicoCarrito({
  contexto,
}: {
  contexto: ContextoCatalogo;
}) {
  const { slug, portada, carrito, setCarrito, recargar, cotizacion } = contexto;
  const navigate = useNavigate();
  const seguir = useSeguirComprando(slug, contexto.rutaCatalogo);
  // Lo que se fue eligiendo y escribiendo sigue al ir a mirar otro producto y
  // volver (SISTEMA-194).
  const mio = (dato: string) =>
    claveDeRecuerdo(slug, portada.user?.email, "carrito", dato);
  const [entregaElegida, setEntregaPropia] = useQueda<Entrega | "">(
    mio("entrega"),
    "",
  );
  // Con una sola forma de entrega, ya está elegida.
  const entregaPropia =
    portada.pickupEnabled !== portada.deliveryEnabled
      ? portada.pickupEnabled
        ? "PICKUP"
        : "DELIVERY"
      : entregaElegida;
  const [direccionPropia, setDireccion] = useQueda(mio("direccion"), "");
  // Varias sucursales (SISTEMA-173): retiro o envío y la dirección salen de
  // lo que eligió en "¿Cómo querés recibir tu pedido?".
  const variasSucursales = contexto.entrega.modo === "VARIAS";
  const eleccion = contexto.entrega.eleccion;
  const entrega: Entrega | "" = variasSucursales
    ? (eleccion?.entrega ?? "")
    : entregaPropia;
  const direccion = variasSucursales
    ? (eleccion?.direccion ?? "")
    : direccionPropia;
  const setEntrega = (valor: Entrega) =>
    variasSucursales ? contexto.entrega.abrir(valor) : setEntregaPropia(valor);
  const [notas, setNotas] = useQueda(mio("notas"), "");
  // Cómo paga (SISTEMA-129): con eso la farmacia registra la venta al
  // entregarlo. Cuenta corriente, sólo si la tiene habilitada. Las demás,
  // sólo las que acepta la farmacia (SISTEMA-179); con una sola, ya elegida.
  const conCuentaCorriente = Boolean(portada.user?.cuentaCorrienteHabilitada);
  const opciones = opcionesDePago(
    portada.formasDePago?.disponibles,
    conCuentaCorriente,
    entrega,
    portada.formasDePago?.efectivo,
  );
  const [formaElegida, setFormaDePago] = useQueda<FormaDePago | "">(
    mio("pago"),
    "",
  );
  const formaDePago =
    formaElegida && opciones.includes(formaElegida)
      ? formaElegida
      : formaInicial(opciones);
  // Las cuentas para transferir se muestran al confirmar, en el pedido
  // (pedido del usuario: acá alargaban demasiado el carrito).
  const cuentas = portada.formasDePago?.cuentas ?? [];
  const [sinStock, setSinStock] = useQueda<Set<string>>(
    mio("sin-stock"),
    () => new Set(),
  );
  // Venta bajo receta (SISTEMA-127): se piden y se avisa que lleve la receta.
  const [conReceta, setConReceta] = useQueda<Set<string>>(
    mio("con-receta"),
    () => new Set(),
  );
  // Con algo bajo receta y sin envío para ellos, sólo retiro (SISTEMA-127).
  const recetaSinEnvio =
    portada.recetaConEnvio === false &&
    carrito.some((r) => conReceta.has(r.productId));
  const [noDisponibles, setNoDisponibles] = useQueda<Set<string>>(
    mio("no-disponibles"),
    () => new Set(),
  );
  // Hasta cuánto se puede pedir de cada uno (SISTEMA-127; vacío si se deja pedir
  // sin stock).
  const [maximos, setMaximos] = useQueda<Map<string, number>>(
    mio("maximos"),
    () => new Map(),
  );
  const [enviando, setEnviando] = useState(false);
  const [vaciando, setVaciando] = useState(false);
  const [falla, setFalla] = useState("");
  // Un mismo intento conserva su id: si se corta la red, reenviar no duplica.
  const intento = useRef<{ id: string; firma: string } | undefined>(undefined);

  // Precios y disponibilidad del momento, desde la API.
  const ids = carrito.map((r) => r.productId).join(",");
  useEffect(() => {
    if (!ids) return;
    void getProductosCatalogo(slug, { ids: ids.split(",") })
      .then(({ items }) => {
        const vigentes = new Map(items.map((p) => [p.id, p]));
        setNoDisponibles(
          new Set(ids.split(",").filter((id) => !vigentes.has(id))),
        );
        setSinStock(new Set(items.filter((p) => !p.inStock).map((p) => p.id)));
        setConReceta(new Set(items.filter((p) => p.receta).map((p) => p.id)));
        setMaximos(
          new Map(
            items.flatMap((p) =>
              p.disponible != null ? [[p.id, p.disponible] as const] : [],
            ),
          ),
        );
        setCarrito(
          actualizarPrecios(
            carrito,
            new Map(items.map((p) => [p.id, p.priceMinor])),
          ).map((r) => {
            const vigente = vigentes.get(r.productId);
            return vigente
              ? {
                  ...r,
                  hasImage: vigente.hasImage,
                  imageVersion: vigente.imageVersion,
                }
              : r;
          }),
        );
      })
      .catch(() => undefined);
    // Sólo cuando cambia qué productos hay, no la cantidad.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, ids, portada.user]);

  // Con ofertas, el total y cada renglón los calcula el servidor.
  const total = cotizacion?.totalMinor ?? totalEstimado(carrito);
  const deRenglon = (productId: string) =>
    cotizacion?.items.find((item) => item.productId === productId);
  const ahorro = cotizacion?.ahorroMinor ?? "0";
  // Puntos (SISTEMA-129): con puntos a usar, el servidor recalcula cuánto
  // descuentan y cuántos suma la compra.
  const [usarPuntos, setUsarPuntos] = useQueda(mio("puntos"), 0);
  const [conCanje, setConCanje] = useQueda<PuntosDelCarrito | null>(
    mio("canje"),
    null,
  );
  const claveCanje = `${usarPuntos}|${carrito
    .map((r) => `${r.productId}:${r.quantity}`)
    .join(",")}`;
  useEffect(() => {
    if (!usarPuntos || !cotizacion?.puntos) {
      setConCanje(null);
      return;
    }
    let vigente = true;
    void cotizarCarrito(
      slug,
      carrito.map(({ productId, quantity }) => ({ productId, quantity })),
      usarPuntos,
    )
      .then((resultado) => {
        if (vigente) setConCanje(resultado.puntos ?? null);
      })
      .catch(() => {
        if (vigente) setConCanje(null);
      });
    return () => {
      vigente = false;
    };
    // El carrito entra por su clave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, claveCanje, Boolean(cotizacion?.puntos)]);
  const puntos = conCanje ?? cotizacion?.puntos ?? null;
  // Enviado o vaciado: el próximo pedido arranca limpio.
  const vacio = !carrito.length;
  useEffect(() => {
    if (!vacio) return;
    setDireccion("");
    setNotas("");
    setFormaDePago("");
    setUsarPuntos(0);
    setConCanje(null);
  }, [
    vacio,
    setDireccion,
    setNotas,
    setFormaDePago,
    setUsarPuntos,
    setConCanje,
  ]);
  // Si el carrito bajó y ya no alcanza, se ajusta a lo que se puede usar.
  useEffect(() => {
    if (cotizacion?.puntos && usarPuntos > cotizacion.puntos.maximo)
      setUsarPuntos(cotizacion.puntos.maximo);
  }, [cotizacion?.puntos, usarPuntos, setUsarPuntos]);
  const descuentoPuntos =
    usarPuntos && puntos?.canje ? puntos.canje.descuentoMinor : null;
  const aPagar =
    total !== null && descuentoPuntos
      ? String(BigInt(total) - BigInt(descuentoPuntos))
      : total;
  // Los avisos de "agregá N más" van debajo del producto al que se refieren.
  const sugerenciasDe = (productId: string) =>
    (cotizacion?.sugerencias ?? []).filter(
      (s) =>
        s.productIds.includes(productId) &&
        !cotizacion?.ofertasDeLaCompra.some((o) => o.id === s.offerId),
    );
  const cotizacionAlDia =
    cotizacion !== null &&
    carrito.every(
      (r) =>
        cotizacion.items.find((i) => i.productId === r.productId)?.quantity ===
        r.quantity,
    );
  const unidades = unidadesEnCarrito(carrito);

  if (!carrito.length)
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <span className="flex size-16 items-center justify-center rounded-3xl bg-teal-50 text-teal-700">
          <ShoppingBag size={30} aria-hidden />
        </span>
        <p className="text-lg font-semibold">Tu carrito está vacío</p>
        <p className="text-sm text-slate-500">
          Agregá productos desde el catálogo.
        </p>
        <Link
          {...seguir}
          className="mt-2 inline-flex h-11 items-center rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800"
        >
          Ver el catálogo
        </Link>
      </div>
    );

  const confirmar = async () => {
    setFalla("");
    if (!entrega) {
      setFalla("Elegí si retirás en el local o preferís envío.");
      return;
    }
    if (!opciones.length) {
      setFalla(SIN_FORMAS_DE_PAGO);
      return;
    }
    if (!formaDePago) {
      setFalla("Elegí cómo vas a pagar.");
      return;
    }
    if (entrega === "DELIVERY" && recetaSinEnvio) {
      setFalla(
        "Los medicamentos bajo receta se retiran en el local. Elegí retiro o sacalos del pedido.",
      );
      return;
    }
    if (entrega === "DELIVERY" && !direccion.trim()) {
      setFalla("Escribí la dirección de entrega.");
      return;
    }
    const falta = faltaEnLaEntrega(contexto.entrega.modo, eleccion, entrega);
    if (falta) {
      setFalla(falta);
      contexto.entrega.abrir(entrega);
      return;
    }
    const pedido = {
      items: carrito.map(({ productId, quantity }) => ({
        productId,
        quantity,
      })),
      delivery: entrega,
      deliveryAddress: entrega === "DELIVERY" ? direccion : undefined,
      // El punto de la dirección (SISTEMA-173): la API revisa el radio.
      ...(entrega === "DELIVERY" &&
      eleccion?.latitud != null &&
      eleccion.longitud != null
        ? {
            deliveryLatitude: eleccion.latitud,
            deliveryLongitude: eleccion.longitud,
          }
        : {}),
      notes: notas || undefined,
      paymentMethod: formaDePago,
      // Sólo si la cotización corresponde a este carrito (puede estar llegando).
      expectedTotalMinor: cotizacionAlDia ? (total ?? undefined) : undefined,
      ...(descuentoPuntos ? { pointsToRedeem: usarPuntos } : {}),
    };
    const firma = JSON.stringify(pedido);
    if (intento.current?.firma !== firma)
      intento.current = { id: nuevoId(), firma };
    setEnviando(true);
    try {
      const creado = await enviarPedido(slug, {
        requestId: intento.current.id,
        ...pedido,
      });
      intento.current = undefined;
      setCarrito([]);
      navigate(`/${slug}/pedidos/${creado.id}?enviado=1`);
    } catch (cause) {
      if (cause instanceof IngresoRequeridoError) await recargar();
      setFalla(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setEnviando(false);
    }
  };

  const opcion = (activa: boolean) =>
    `flex flex-1 items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${
      activa
        ? "border-teal-600 bg-teal-50 ring-1 ring-teal-600"
        : "border-slate-200 bg-white hover:border-slate-300"
    }`;
  // Sin stock para la cantidad pedida, cuando la farmacia no deja pedir
  // sin stock (SISTEMA-127). Lo dice el servidor al cotizar.
  const faltaStock = new Set(cotizacion?.faltaStock ?? []);
  const maximo = (productId: string) => maximos.get(productId);
  const pasado = (productId: string, cantidad: number) => {
    const tope = maximo(productId);
    return tope !== undefined && cantidad > tope;
  };
  const noSePide = (productId: string) =>
    pasado(
      productId,
      carrito.find((r) => r.productId === productId)?.quantity ?? 0,
    ) ||
    faltaStock.has(productId) ||
    (portada.pedirSinStock === false && sinStock.has(productId));
  const puedeConfirmar =
    Boolean(portada.user) &&
    noDisponibles.size === 0 &&
    !carrito.some((r) => noSePide(r.productId));
  // Pedido mínimo de la farmacia (SISTEMA-124): sin llegar, no se confirma (la
  // API también lo rechaza). Puede valer sólo para el envío a domicilio
  // (SISTEMA-125): con retiro no se pide y hasta elegir la entrega se informa sin
  // frenar.
  const soloEnvio = portada.minimumOrderScope === "DELIVERY";
  const minimo = minimoParaEntrega(
    portada.minimumOrderMinor,
    portada.minimumOrderScope,
    entrega,
  );
  const faltaMinimo = avanceAlMinimo(total, minimo)?.alcanzado === false;
  // La barra: con retiro y mínimo sólo para envío, no se muestra.
  const minimoDeLaBarra =
    soloEnvio && entrega === "PICKUP" ? null : portada.minimumOrderMinor;
  const subtotal =
    total !== null ? (BigInt(total) + BigInt(ahorro)).toString() : null;

  // Aviso de por qué un renglón no se puede pedir.
  const avisoDe = (r: RenglonCarrito) =>
    noDisponibles.has(r.productId) ? (
      <p className="text-xs font-medium text-rose-700">
        Ya no está disponible: quitalo para seguir.
      </p>
    ) : noSePide(r.productId) ? (
      <p className="text-xs font-medium text-rose-700">
        {sinStock.has(r.productId)
          ? "Sin stock: quitalo para seguir."
          : maximo(r.productId) !== undefined
            ? `Sólo hay ${maximo(r.productId)} disponible${maximo(r.productId) === 1 ? "" : "s"}: bajá la cantidad para seguir.`
            : "No hay stock para esa cantidad: bajala para seguir."}
      </p>
    ) : sinStock.has(r.productId) ? (
      <p className="text-xs font-medium text-amber-700">
        Sin stock: el local te confirma si lo consigue.
      </p>
    ) : r.quantity === maximo(r.productId) ? (
      <p className="text-xs font-medium text-amber-700">
        No hay más disponibles.
      </p>
    ) : conReceta.has(r.productId) ? (
      <p className="text-xs font-medium text-sky-700">
        Bajo receta: presentala al retirar o recibir el pedido.
      </p>
    ) : null;

  const boton = (
    <BotonConfirmar
      slug={slug}
      conUsuario={Boolean(portada.user)}
      habilitado={puedeConfirmar && !faltaMinimo && !enviando}
      enviando={enviando}
      // Tarjeta y Mercado Pago (SISTEMA-179): el pedido se manda al pagar.
      alPago={formaDePago === "CARD" || formaDePago === "MERCADO_PAGO"}
      onConfirmar={() => void confirmar()}
    />
  );

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 pb-28 lg:pb-0">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          {...seguir}
          aria-label="Seguir comprando"
          className="flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft size={18} aria-hidden />
        </Link>
        <div className="min-w-0 flex-1 basis-40">
          <h1 className="text-xl font-bold sm:text-2xl">Tu carrito</h1>
          <p className="text-xs text-slate-500">
            {unidades === 1 ? "1 unidad" : `${unidades} unidades`} ·{" "}
            {carrito.length === 1
              ? "1 producto"
              : `${carrito.length} productos`}
          </p>
        </div>
        <Link
          {...seguir}
          className="hidden h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 sm:inline-flex"
        >
          <Store size={16} aria-hidden /> Seguir comprando
        </Link>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_440px] xl:gap-6">
        <div className="flex min-w-0 flex-col gap-3">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {/* Encabezado de columnas: sólo en pantallas anchas. */}
            <div className="hidden grid-cols-[minmax(0,1fr)_8rem_8.5rem_8.5rem_2.5rem] items-center gap-4 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500 md:grid">
              <span>Producto</span>
              <span className="text-right">Precio unitario</span>
              <span className="text-center">Cantidad</span>
              <span className="text-right">Subtotal</span>
              <span />
            </div>
            <ul className="divide-y divide-slate-100">
              {carrito.map((r) => {
                const renglon = deRenglon(r.productId);
                const conDescuento =
                  renglon !== undefined && renglon.discountMinor !== "0";
                const tope = r.quantity >= (maximo(r.productId) ?? Infinity);
                const importe = renglon
                  ? pesos(renglon.totalMinor)
                  : r.priceMinor !== null
                    ? pesos(BigInt(r.priceMinor) * BigInt(r.quantity))
                    : "";
                return (
                  <li
                    key={r.productId}
                    className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 p-3 sm:p-4 md:grid-cols-[minmax(0,1fr)_8rem_8.5rem_8.5rem_2.5rem] md:items-center md:gap-4 md:px-5"
                  >
                    <div className="contents md:flex md:min-w-0 md:items-center md:gap-4">
                      <FotoConFicha
                        contexto={contexto}
                        productId={r.productId}
                        name={r.name}
                        hasImage={r.hasImage}
                        version={r.imageVersion}
                        className="row-span-2 size-[4.5rem] shrink-0 overflow-hidden rounded-xl border border-slate-100 md:row-span-1 md:size-20"
                      />
                      <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex items-start gap-2">
                          <p className="line-clamp-2 flex-1 text-sm font-medium leading-snug text-slate-800 md:text-[15px]">
                            {r.name}
                          </p>
                          <button
                            type="button"
                            aria-label={`Quitar ${r.name} del carrito`}
                            onClick={() =>
                              setCarrito(
                                cambiarCantidad(carrito, r.productId, 0),
                              )
                            }
                            className="-mr-1 -mt-1 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 md:hidden"
                          >
                            <Trash2 size={16} aria-hidden />
                          </button>
                        </div>
                        {r.presentation ? (
                          <p className="truncate text-xs text-slate-500">
                            {r.presentation}
                          </p>
                        ) : null}
                        {r.priceMinor !== null ? (
                          <p className="text-xs text-slate-500 md:hidden">
                            {pesos(r.priceMinor)} c/u
                          </p>
                        ) : null}
                        {renglon?.labels.length ? (
                          <p className="flex flex-wrap gap-1">
                            {renglon.labels.map((label) => (
                              <span
                                key={label}
                                className="rounded-full bg-oferta-100 px-2 py-0.5 text-[11px] font-bold text-oferta-700 ring-1 ring-oferta-200"
                              >
                                {label}
                              </span>
                            ))}
                          </p>
                        ) : null}
                        {sugerenciasDe(r.productId).map((sugerencia) => (
                          <p
                            key={sugerencia.offerId}
                            className="flex items-center gap-1.5 text-xs font-semibold text-oferta-700"
                          >
                            <Sparkles
                              size={14}
                              className="shrink-0"
                              aria-hidden
                            />
                            {sugerencia.mensaje}
                          </p>
                        ))}
                        {avisoDe(r)}
                      </div>
                    </div>

                    <p className="hidden text-right text-sm tabular-nums text-slate-600 md:block">
                      {r.priceMinor !== null ? pesos(r.priceMinor) : "—"}
                    </p>

                    <div className="col-start-2 flex items-center justify-between gap-2 md:col-start-auto md:justify-center">
                      <div className="flex h-9 items-center rounded-xl bg-slate-100">
                        <button
                          type="button"
                          aria-label={`Quitar uno de ${r.name}`}
                          onClick={() =>
                            setCarrito(
                              cambiarCantidad(
                                carrito,
                                r.productId,
                                r.quantity - 1,
                              ),
                            )
                          }
                          className="flex h-full w-9 items-center justify-center rounded-l-xl text-slate-700 hover:bg-slate-200 active:bg-slate-200"
                        >
                          <Minus size={15} aria-hidden />
                        </button>
                        <span className="min-w-8 text-center text-sm font-bold tabular-nums">
                          {r.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Agregar uno de ${r.name}`}
                          {...conAviso(
                            tope ? "No hay más disponibles" : undefined,
                          )}
                          disabled={tope}
                          onClick={() =>
                            setCarrito(
                              cambiarCantidad(
                                carrito,
                                r.productId,
                                r.quantity + 1,
                              ),
                            )
                          }
                          className="flex h-full w-9 items-center justify-center rounded-r-xl text-slate-700 hover:bg-slate-200 active:bg-slate-200 disabled:text-slate-300 disabled:hover:bg-transparent"
                        >
                          <Plus size={15} aria-hidden />
                        </button>
                      </div>
                      {/* En el celular el subtotal va al lado de la cantidad. */}
                      <p className="text-right tabular-nums md:hidden">
                        {conDescuento ? (
                          <span className="block text-xs text-slate-400 line-through">
                            {pesos(
                              BigInt(renglon.totalMinor) +
                                BigInt(renglon.discountMinor),
                            )}
                          </span>
                        ) : null}
                        <span className="text-base font-bold">{importe}</span>
                      </p>
                    </div>

                    <p className="hidden text-right tabular-nums md:block">
                      {conDescuento ? (
                        <span className="block text-xs text-slate-400 line-through">
                          {pesos(
                            BigInt(renglon.totalMinor) +
                              BigInt(renglon.discountMinor),
                          )}
                        </span>
                      ) : null}
                      <span className="text-base font-bold text-slate-900">
                        {importe}
                      </span>
                    </p>

                    <button
                      type="button"
                      aria-label={`Quitar ${r.name} del carrito`}
                      onClick={() =>
                        setCarrito(cambiarCantidad(carrito, r.productId, 0))
                      }
                      className="hidden size-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 md:flex"
                    >
                      <Trash2 size={17} aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:px-5">
              <Link
                {...seguir}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:text-teal-800"
              >
                <ArrowLeft size={15} aria-hidden /> Agregar más productos
              </Link>
              {vaciando ? (
                <span className="flex items-center gap-3 text-sm">
                  <span className="text-slate-600">¿Vaciás el carrito?</span>
                  <button
                    type="button"
                    onClick={() => setVaciando(false)}
                    className="font-medium text-slate-600 hover:text-slate-900"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    onClick={() => setCarrito([])}
                    className="font-semibold text-rose-700 hover:text-rose-800"
                  >
                    Sí, vaciar
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setVaciando(true)}
                  className="text-sm font-medium text-slate-500 underline-offset-4 hover:text-slate-800 hover:underline"
                >
                  Vaciar carrito
                </button>
              )}
            </div>
          </section>

          {cotizacion?.ofertasDeLaCompra.length ? (
            <ul className="flex flex-col gap-3">
              {cotizacion.ofertasDeLaCompra.map((oferta) => (
                <MetaDeCompra
                  key={oferta.id}
                  oferta={oferta}
                  totalMinor={cotizacion.totalMinor}
                  ahorroMinor={
                    cotizacion.aplicadas.find((a) => a.offerId === oferta.id)
                      ?.discountMinor ?? null
                  }
                />
              ))}
            </ul>
          ) : null}
          {/* Forma de pago y notas, a la izquierda: a la derecha quedan entrega y
              resumen, así «Confirmar pedido» se ve sin bajar (SISTEMA-179). */}
          <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-2">
              <h2 className="text-base font-bold">Forma de pago</h2>
              {opciones.length ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {opciones.map((valor) => {
                    const Icono = ICONO_FORMA[valor];
                    return (
                      <button
                        key={valor}
                        type="button"
                        aria-pressed={formaDePago === valor}
                        onClick={() => setFormaDePago(valor)}
                        className={opcion(formaDePago === valor)}
                      >
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-teal-700 ring-1 ring-slate-200">
                          <Icono size={19} aria-hidden />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold">
                            {NOMBRE_FORMA[valor]}
                          </span>
                          <span className="block text-xs text-slate-500">
                            {AYUDA_FORMA[valor]}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                  {SIN_FORMAS_DE_PAGO}
                </p>
              )}
              {formaDePago === "TRANSFER" ? (
                <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                  {avisoDeTransferencia(cuentas)}
                </p>
              ) : null}
            </div>
            <label className="text-sm font-semibold">
              Notas{" "}
              <span className="font-normal text-slate-500">(opcional)</span>
              <textarea
                value={notas}
                maxLength={500}
                rows={2}
                onChange={(event) => setNotas(event.target.value)}
                placeholder="Horario, referencias…"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[15px] font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
              />
            </label>
          </section>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <h2 className="text-base font-bold">Entrega</h2>
            <div className="flex flex-col gap-2 sm:flex-row lg:flex-col">
              {portada.pickupEnabled ? (
                <button
                  type="button"
                  aria-pressed={entrega === "PICKUP"}
                  onClick={() => setEntrega("PICKUP")}
                  className={opcion(entrega === "PICKUP")}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-teal-700 ring-1 ring-slate-200">
                    <Store size={19} aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      Retiro en el local
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {variasSucursales
                        ? entrega === "PICKUP" && contexto.entrega.sucursal
                          ? `${contexto.entrega.sucursal.nombre} · ${contexto.entrega.sucursal.direccion}`
                          : "Elegí la sucursal"
                        : portada.address || "Pasás a buscarlo"}
                    </span>
                  </span>
                </button>
              ) : null}
              {portada.deliveryEnabled ? (
                <button
                  type="button"
                  aria-pressed={entrega === "DELIVERY"}
                  disabled={recetaSinEnvio}
                  onClick={() => setEntrega("DELIVERY")}
                  className={`${opcion(entrega === "DELIVERY")} disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-teal-700 ring-1 ring-slate-200">
                    <Truck size={19} aria-hidden />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">
                      Envío a domicilio
                    </span>
                    <span className="block text-xs text-slate-500">
                      {recetaSinEnvio
                        ? "Los medicamentos bajo receta se retiran en el local"
                        : variasSucursales &&
                            entrega === "DELIVERY" &&
                            contexto.entrega.sucursal
                          ? `Desde ${contexto.entrega.sucursal.nombre}`
                          : "Te lo llevan a tu dirección"}
                    </span>
                  </span>
                </button>
              ) : null}
            </div>
            {variasSucursales && entrega ? (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block text-xs text-slate-500">
                    {entrega === "DELIVERY"
                      ? "Dirección de entrega"
                      : "Retirás en"}
                  </span>
                  <span className="block truncate font-semibold">
                    {entrega === "DELIVERY"
                      ? direccion || "Falta marcar tu dirección"
                      : (contexto.entrega.sucursal?.nombre ??
                        "Falta elegir la sucursal")}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => contexto.entrega.abrir(entrega)}
                  className="shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-teal-700 hover:bg-teal-50"
                >
                  Cambiar
                </button>
              </div>
            ) : null}
            {entrega === "DELIVERY" && !variasSucursales ? (
              <label className="text-sm font-semibold">
                Dirección de entrega
                <input
                  value={direccion}
                  maxLength={200}
                  autoComplete="street-address"
                  onChange={(event) => setDireccion(event.target.value)}
                  placeholder="Calle, número, piso"
                  className="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-[15px] font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                />
              </label>
            ) : null}
          </section>

          <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <h2 className="text-base font-bold">Resumen del pedido</h2>
            <BarraMinimo
              totalMinor={total}
              minimoMinor={minimoDeLaBarra}
              soloEnvio={soloEnvio}
            />
            <dl className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <dt>
                  Subtotal (
                  {unidades === 1 ? "1 unidad" : `${unidades} unidades`})
                </dt>
                <dd className="tabular-nums">
                  {subtotal !== null ? pesos(subtotal) : "—"}
                </dd>
              </div>
              {ahorro !== "0" ? (
                <div className="flex justify-between font-medium text-emerald-700">
                  <dt>Ahorro por ofertas</dt>
                  <dd className="tabular-nums">-{pesos(ahorro)}</dd>
                </div>
              ) : null}
              {descuentoPuntos ? (
                <div className="flex justify-between font-medium text-teal-700">
                  <dt>Puntos ({usarPuntos.toLocaleString("es-AR")})</dt>
                  <dd className="tabular-nums">-{pesos(descuentoPuntos)}</dd>
                </div>
              ) : null}
              <div className="mt-1 flex items-baseline justify-between border-t border-slate-100 pt-3">
                <dt className="font-semibold text-slate-900">Total</dt>
                <dd className="text-2xl font-bold tabular-nums">
                  {aPagar !== null ? pesos(aPagar) : "—"}
                </dd>
              </div>
            </dl>
            {puntos ? (
              <CarritoPuntos
                puntos={puntos}
                usar={usarPuntos}
                onUsar={setUsarPuntos}
              />
            ) : null}
            {falla ? (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800"
              >
                {falla}
              </p>
            ) : null}
            <div className="hidden lg:block">{boton}</div>
            <p className="text-xs text-slate-500">
              {faltaMinimo
                ? soloEnvio
                  ? "Sumá productos hasta el mínimo para envío a domicilio, o elegí retirarlo en el local."
                  : "Sumá productos hasta llegar al pedido mínimo para confirmarlo."
                : despuesDeConfirmar(formaDePago)}
            </p>
          </section>
        </aside>
      </div>

      {/* En el celular el botón queda siempre a mano, sobre la barra de abajo;
          en la tableta esa barra no está y va pegado al borde (SISTEMA-194). */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 md:bottom-0 border-t border-slate-200 bg-white/95 p-3 backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-md flex-col gap-2">
          {faltaMinimo ? (
            <BarraMinimo
              totalMinor={total}
              minimoMinor={minimo}
              soloEnvio={soloEnvio}
              compacta
            />
          ) : null}
          <div className="flex items-center gap-3">
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Total</p>
              <p className="text-lg font-bold tabular-nums">
                {aPagar !== null ? pesos(aPagar) : "—"}
              </p>
            </div>
            <div className="flex-1">{boton}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function BotonConfirmar({
  slug,
  conUsuario,
  habilitado,
  enviando,
  alPago = false,
  onConfirmar,
}: {
  slug: string;
  conUsuario: boolean;
  habilitado: boolean;
  enviando: boolean;
  /** Se paga online: el botón lleva al pago, que es lo que manda el pedido. */
  alPago?: boolean;
  onConfirmar: () => void;
}) {
  if (!conUsuario)
    return (
      <Link
        to={`/${slug}/ingresar?volver=carrito`}
        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-[15px] font-semibold text-white hover:bg-teal-800"
      >
        <LogIn size={18} aria-hidden /> Ingresá para pedir
      </Link>
    );
  return (
    <button
      type="button"
      disabled={!habilitado}
      onClick={onConfirmar}
      className="h-12 w-full rounded-xl bg-teal-700 px-4 text-[15px] font-semibold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.99] disabled:opacity-60"
    >
      {enviando
        ? "Enviando…"
        : alPago
          ? "Continuar al pago"
          : "Confirmar pedido"}
    </button>
  );
}

/**
 * Oferta de toda la compra ("desde $X") contada con este carrito: cuánto
 * falta, con una barra de avance, o lo que ya ahorra si lo alcanzó.
 */
function MetaDeCompra({
  oferta,
  totalMinor,
  ahorroMinor,
}: {
  oferta: OfertaDelProducto;
  totalMinor: string;
  /** Lo que descuenta esta oferta en el carrito (null: todavía no aplica). */
  ahorroMinor: string | null;
}) {
  const minimo = BigInt(oferta.minimoMinor ?? "0");
  if (minimo <= 0n) return null;
  // El mínimo se mide sobre la compra antes de este descuento.
  const compra = BigInt(totalMinor) + BigInt(ahorroMinor ?? "0");
  const alcanzada = ahorroMinor !== null && compra >= minimo;
  const avance = Math.min(100, Number((compra * 100n) / minimo));
  return (
    <li
      className={`flex flex-col gap-2 rounded-2xl border p-3.5 ${
        alcanzada
          ? "border-emerald-200 bg-emerald-50"
          : "border-oferta-200 bg-oferta-50"
      }`}
    >
      <p
        className={`flex items-start gap-2 text-sm ${
          alcanzada ? "text-emerald-900" : "text-oferta-900"
        }`}
      >
        {alcanzada ? (
          <PartyPopper size={18} className="mt-0.5 shrink-0" aria-hidden />
        ) : (
          <BadgePercent size={18} className="mt-0.5 shrink-0" aria-hidden />
        )}
        {alcanzada ? (
          <span>
            <b>¡Lograste {oferta.beneficio} en toda tu compra!</b> Ahorrás{" "}
            {pesos(ahorroMinor ?? "0")}.
          </span>
        ) : (
          <span>
            Te faltan <b>{pesos((minimo - compra).toString())}</b> para llevarte{" "}
            <b>{oferta.beneficio}</b> en toda tu compra.
          </span>
        )}
      </p>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={avance}
        aria-label="Avance hacia el descuento por compra"
        className="h-2 overflow-hidden rounded-full bg-white"
      >
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            alcanzada ? "bg-emerald-500" : "bg-oferta-500"
          }`}
          style={{ width: `${avance}%` }}
        />
      </div>
      {!alcanzada ? (
        <p className="text-xs text-oferta-800">
          Llevás {pesos(compra.toString())} de {pesos(minimo.toString())}.
        </p>
      ) : null}
    </li>
  );
}
