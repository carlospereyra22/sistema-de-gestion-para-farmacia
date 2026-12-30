import { CreditCard, Smartphone, type LucideIcon } from "lucide-react";

import type { ClavesDeCobros, ConexionDeCobros } from "./cobros-online-api";
import type { PasoMp } from "./mercado-pago";

// Lógica pura de las cuentas de MODO y de Payway (SISTEMA-225).

type Campo = {
  clave: keyof ClavesDeCobros;
  etiqueta: string;
  ayuda: string;
  /** No se muestra lo que se escribe y nunca vuelve del servidor. */
  secreto?: true;
};

type Proveedor = {
  nombre: string;
  icono: LucideIcon;
  /** Qué se gana conectándolo, en una frase. */
  para: string;
  /** Cómo consigue la empresa sus claves, en orden. */
  comoSePiden: string[];
  campos: Campo[];
};

export const PROVEEDORES_DE_COBRO: Record<
  ConexionDeCobros["proveedor"],
  Proveedor
> = {
  MODO: {
    nombre: "MODO",
    icono: Smartphone,
    para: "Tus clientes pagan en la tienda online con la app de MODO o la de su banco. La plata llega a la empresa por el procesador de pagos que tenga contratado.",
    comoSePiden: [
      "Tener la empresa dada de alta en un procesador de pagos: Payway, Fiserv o Getnet. MODO cobra a través de él.",
      "Completar en la página de MODO para comercios el formulario «MODO en tu tienda online».",
      "En unas 48 horas hábiles MODO manda por correo el usuario, la contraseña y el código de procesador.",
    ],
    campos: [
      {
        clave: "cuenta",
        etiqueta: "Usuario",
        ayuda: "Como lo manda MODO por correo.",
      },
      {
        clave: "clave",
        etiqueta: "Contraseña",
        ayuda: "Se guarda cifrada y no se vuelve a mostrar.",
        secreto: true,
      },
      {
        clave: "procesador",
        etiqueta: "Código de procesador",
        ayuda: "En el correo de MODO figura como «processor_code».",
      },
    ],
  },
  PAYWAY: {
    nombre: "Payway",
    icono: CreditCard,
    para: "Para cobrar con tarjeta en la tienda online con la cuenta de Payway de la empresa.",
    comoSePiden: [
      "Contratar el servicio Ventas Online de Payway.",
      "Pedirle a Payway el Site ID, la clave pública y la clave privada de tu comercio.",
    ],
    campos: [
      {
        clave: "cuenta",
        etiqueta: "Site ID",
        ayuda: "El número de comercio de Ventas Online.",
      },
      {
        clave: "clavePublica",
        etiqueta: "Clave pública",
        ayuda: "En Payway puede figurar como «public API key».",
      },
      {
        clave: "clave",
        etiqueta: "Clave privada",
        ayuda: "Se guarda cifrada y no se vuelve a mostrar.",
        secreto: true,
      },
    ],
  },
};

/** Las cuentas que conecta la empresa en Organización → Medios de cobro. */
export type MedioDeCobro = "MERCADO_PAGO" | ConexionDeCobros["proveedor"];

/** En qué paso está la empresa. Todo sale de lo que informa el servidor. */
export function pasosDeCobro(datos: ConexionDeCobros): {
  titulo: string;
  pasos: [PasoMp, PasoMp, PasoMp];
  /** Qué hacer ahora, en una frase. */
  proximo: string;
} {
  const { nombre } = PROVEEDORES_DE_COBRO[datos.proveedor];
  const { conexion } = datos;
  const conectada = conexion?.estado === "ACTIVA";
  const enTienda = conectada && conexion.catalogo && datos.cobraEnLaTienda;
  const pasos: [PasoMp, PasoMp, PasoMp] = [
    {
      nombre: "Conectar la cuenta",
      estado: conectada ? "completo" : conexion ? "problema" : "pendiente",
      detalle: conexion
        ? `${nombre} rechazó las claves guardadas. Cargalas de nuevo.`
        : `Cargá las claves que te dio ${nombre}. Las probamos sin cobrar nada.`,
    },
    {
      nombre: "Cobrar en la tienda",
      estado: enTienda
        ? "completo"
        : conectada && datos.cobraEnLaTienda
          ? "pendiente"
          : "bloqueado",
      detalle: "Prendé el interruptor «Cobrar en la tienda online».",
    },
    {
      nombre: "Primer cobro",
      estado: datos.primerCobro
        ? "completo"
        : enTienda
          ? "pendiente"
          : "bloqueado",
      detalle: `Prendé ${nombre} en Tienda online → Configuración → Cobros y hacé una compra chica para ver que funciona.`,
    },
  ];
  // Todavía no se cobra con él: se dice desde antes de cargar las claves.
  if (!datos.cobraEnLaTienda)
    return {
      titulo: conectada
        ? `La cuenta de ${nombre} está conectada`
        : `La tienda todavía no cobra con ${nombre}`,
      pasos,
      proximo: conectada
        ? `La tienda online todavía no cobra con ${nombre}. Cuando esté disponible lo vas a poder prender desde acá.`
        : conexion
          ? pasos[0].detalle
          : `Ya podés dejar la cuenta conectada y probada. Cuando esté disponible, prendés el cobro desde acá.`,
    };
  const faltan = pasos.filter(({ estado }) => estado !== "completo").length;
  const sigue = pasos.find(({ estado }) => estado !== "completo");
  return {
    titulo: !faltan
      ? `Tu tienda ya cobra con ${nombre}`
      : `Te ${faltan === 1 ? "falta 1 paso" : `faltan ${faltan} pasos`} para cobrar con ${nombre}`,
    pasos,
    proximo: sigue
      ? `Próximo: ${sigue.nombre}. ${sigue.detalle}`
      : `Los pedidos pagados con ${nombre} entran solos en Tienda online → Pedidos.`,
  };
}

/** Lo que ya está guardado, para no volver a escribirlo. Los secretos, no. */
export const clavesGuardadas = (
  conexion: ConexionDeCobros["conexion"],
): ClavesDeCobros => ({
  cuenta: conexion?.cuenta ?? "",
  clave: "",
  clavePublica: conexion?.clavePublica ?? "",
  procesador: conexion?.procesador ?? "",
});

/**
 * Lo que se manda al servidor: sólo los campos de ese proveedor, sin espacios
 * pegados. El secreto vacío no viaja: queda el guardado.
 */
export function clavesParaEnviar(
  proveedor: ConexionDeCobros["proveedor"],
  escritas: ClavesDeCobros,
): ClavesDeCobros {
  const enviar: ClavesDeCobros = { cuenta: escritas.cuenta.trim() };
  for (const { clave } of PROVEEDORES_DE_COBRO[proveedor].campos) {
    const valor = escritas[clave]?.trim();
    if (clave !== "cuenta" && valor) enviar[clave] = valor;
  }
  return enviar;
}

/** Qué falta escribir; undefined si está completo. */
export function faltaEnClaves(
  proveedor: ConexionDeCobros["proveedor"],
  escritas: ClavesDeCobros,
  conexion: ConexionDeCobros["conexion"],
): string | undefined {
  // Con otra cuenta, la clave guardada no sirve.
  const misma = conexion !== null && conexion.cuenta === escritas.cuenta.trim();
  const falta = PROVEEDORES_DE_COBRO[proveedor].campos.find(
    ({ clave, secreto }) => !escritas[clave]?.trim() && !(secreto && misma),
  );
  return falta && `Completá «${falta.etiqueta}».`;
}
