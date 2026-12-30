import { useState } from "react";
import {
  Bot,
  Dices,
  Gift,
  MessagesSquare,
  Puzzle,
  Route,
  Store,
} from "lucide-react";

import { IconoMercadoPago } from "./icono-mercado-pago";
import { PROVEEDORES_DE_COBRO } from "./lib/cobros-online";
import { updatePlatformModules } from "./lib/platform-api";
import { PlatformPanel } from "./platform-ui";

type Modulo =
  | "catalogEnabled"
  | "preventaEnabled"
  | "pointsEnabled"
  | "juegosEnabled"
  | "iaCatalogoEnabled"
  | "iaGestionEnabled"
  | "mercadoPagoEnabled"
  | "modoEnabled"
  | "paywayEnabled";

const MODULOS: {
  clave: Modulo;
  nombre: string;
  detalle: string;
  icono: typeof Store | typeof IconoMercadoPago;
}[] = [
  {
    clave: "catalogEnabled",
    nombre: "Tienda online",
    detalle:
      "Página para que sus clientes pidan, pedidos y ofertas online. Al apagarla no se borra nada.",
    icono: Store,
  },
  {
    clave: "preventaEnabled",
    nombre: "App preventista",
    detalle:
      "Pedidos de preventistas desde el celular, reparto con mapa, cobros y comisiones. Al prenderlo se crean los roles Preventista y Repartidor.",
    icono: Route,
  },
  {
    clave: "pointsEnabled",
    nombre: "Puntos de clientes",
    detalle:
      "Los clientes suman puntos con sus compras y los usan como descuento, en el local y en la tienda. Al apagarlo los saldos quedan guardados.",
    icono: Gift,
  },
  {
    clave: "juegosEnabled",
    nombre: "Juegos",
    detalle:
      "Ruleta, raspadita y cajas en la tienda online: tickets por compra y premios que se canjean en el local. Al apagarlo no se borra nada.",
    icono: Dices,
  },
  {
    clave: "iaCatalogoEnabled",
    nombre: "IA de la tienda",
    detalle:
      "El asistente del chat de la tienda contesta a los clientes. Además la empresa lo prende en la configuración de la tienda.",
    icono: MessagesSquare,
  },
  {
    clave: "iaGestionEnabled",
    nombre: "IA de la gestión",
    detalle:
      "Asistente para consultar y armar ventas, cobros, pagos, precios y ofertas desde un chat, siempre con confirmación. Además la empresa lo prende en Organización.",
    icono: Bot,
  },
  {
    clave: "mercadoPagoEnabled",
    nombre: "Mercado Pago",
    detalle:
      "Cobrar en Ventas con un QR que entra en la cuenta de la empresa. La conecta el dueño en Organización. Al apagarlo no se borra nada.",
    icono: IconoMercadoPago,
  },
  {
    clave: "modoEnabled",
    nombre: "MODO",
    detalle:
      "Cobrar en la tienda online con MODO y las apps de los bancos. El dueño carga las claves de su cuenta en Organización. Al apagarlo no se borra nada.",
    icono: PROVEEDORES_DE_COBRO.MODO.icono,
  },
  {
    clave: "paywayEnabled",
    nombre: "Payway",
    detalle:
      "Conectar la cuenta de Payway de la empresa. Por ahora sólo se prueba la conexión: la tienda online todavía no cobra con Payway.",
    icono: PROVEEDORES_DE_COBRO.PAYWAY.icono,
  },
];

/**
 * Módulos que se contratan aparte (catálogo online SISTEMA-107, preventa
 * SISTEMA-108, puntos SISTEMA-129, juegos SISTEMA-133). Apagado no se borra nada: vuelve como
 * estaba al prenderlo.
 */
export function PlatformModulos({
  token,
  organizationId,
  catalogEnabled,
  preventaEnabled = false,
  pointsEnabled = false,
  juegosEnabled = false,
  iaCatalogoEnabled = false,
  iaGestionEnabled = false,
  mercadoPagoEnabled = false,
  modoEnabled = false,
  paywayEnabled = false,
  plan,
  onChanged,
  onError,
}: {
  token: string;
  organizationId: string;
  catalogEnabled: boolean;
  preventaEnabled?: boolean;
  pointsEnabled?: boolean;
  juegosEnabled?: boolean;
  iaCatalogoEnabled?: boolean;
  iaGestionEnabled?: boolean;
  mercadoPagoEnabled?: boolean;
  modoEnabled?: boolean;
  paywayEnabled?: boolean;
  /**
   * Plan de la farmacia (SISTEMA-152): el catálogo y la IA vienen con el plan.
   * Sin plan o exenta, todos se prenden libremente.
   */
  plan?: { name: string; catalogIncluded: boolean; iaIncluded: boolean };
  onChanged: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [guardando, setGuardando] = useState<Modulo | null>(null);
  const estado: Record<Modulo, boolean> = {
    catalogEnabled,
    preventaEnabled,
    pointsEnabled,
    juegosEnabled,
    iaCatalogoEnabled,
    iaGestionEnabled,
    mercadoPagoEnabled,
    modoEnabled,
    paywayEnabled,
  };
  // Lo que el plan no incluye no se puede prender; apagar siempre se puede.
  const fueraDelPlan = (clave: Modulo) =>
    !!plan &&
    ((clave === "catalogEnabled" && !plan.catalogIncluded) ||
      ((clave === "iaCatalogoEnabled" || clave === "iaGestionEnabled") &&
        !plan.iaIncluded));
  const cambiar = async (clave: Modulo, nombre: string) => {
    // "IA del catálogo habilitada", "App preventista habilitada", "Catálogo online habilitado".
    const a = clave.startsWith("ia") || clave === "preventaEnabled" ? "a" : "o";
    setGuardando(clave);
    try {
      const respuesta = await updatePlatformModules(token, organizationId, {
        [clave]: !estado[clave],
      });
      onChanged(
        respuesta[clave]
          ? `${nombre} habilitad${a}.`
          : `${nombre} deshabilitad${a}. No se borró nada de lo cargado.`,
      );
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setGuardando(null);
    }
  };
  return (
    <PlatformPanel
      icon={<Puzzle size={16} />}
      title="Módulos"
      description={
        plan
          ? `La tienda online y la IA vienen con el plan (${plan.name}). Los demás se prenden aparte.`
          : "Funciones que se contratan aparte del abono."
      }
    >
      <ul className="divide-y divide-slate-100">
        {MODULOS.map(({ clave, nombre, detalle, icono: Icono }) => (
          <li
            key={clave}
            className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
          >
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535">
                <Icono size={18} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-800">{nombre}</p>
                <p className="text-xs text-slate-500">{detalle}</p>
                {fueraDelPlan(clave) && (
                  <p className="mt-1 text-xs font-medium text-amber-700">
                    No viene con el plan {plan?.name}: pasala a un plan que lo
                    incluya.
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={estado[clave]}
              aria-label={nombre}
              disabled={
                guardando !== null || (fueraDelPlan(clave) && !estado[clave])
              }
              onClick={() => void cambiar(clave, nombre)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${
                estado[clave] ? "bg-teal-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`absolute top-0.5 size-5 rounded-full bg-blanco shadow transition-all ${
                  estado[clave] ? "left-[22px]" : "left-0.5"
                }`}
              />
            </button>
          </li>
        ))}
      </ul>
    </PlatformPanel>
  );
}
