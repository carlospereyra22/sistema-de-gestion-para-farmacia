import type { StatusTone } from "../data-table";
import type { PlatformOrganization } from "./platform-api";

/**
 * Pantalla Farmacias del panel (SISTEMA-152): pestañas para ver de un vistazo
 * quién debe, quién está por vencer y quién es nueva, y la situación de cada
 * farmacia en palabras. Sólo presenta lo que ya calcula la API.
 */
export type Pestana =
  "deben" | "por-vencer" | "nuevas" | "al-dia" | "no-pagan" | "todas";

export const pestanas: { clave: Pestana; etiqueta: string; ayuda: string }[] = [
  {
    clave: "deben",
    etiqueta: "Deben",
    ayuda: "Tienen saldo a pagar o ya están cortadas.",
  },
  {
    clave: "por-vencer",
    etiqueta: "Por vencer",
    ayuda: "Vencen en los próximos 7 días, están en gracia o con prórroga.",
  },
  {
    clave: "nuevas",
    etiqueta: "Nuevas",
    ayuda: "Dadas de alta en los últimos 30 días.",
  },
  {
    clave: "al-dia",
    etiqueta: "Al día",
    ayuda: "Pagaron o están en prueba, sin deuda.",
  },
  {
    clave: "no-pagan",
    etiqueta: "No pagan",
    ayuda: "Exentas o dadas de baja.",
  },
  { clave: "todas", etiqueta: "Todas", ayuda: "Todas las farmacias." },
];

const DIAS_POR_VENCER = 7;
const DIAS_NUEVA = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

type Farmacia = Pick<
  PlatformOrganization,
  "name" | "createdAt" | "balanceMinor" | "subscription"
>;

const dias = (desde: string, hasta: string) =>
  Math.round((Date.parse(hasta) - Date.parse(desde)) / DAY_MS);

const fecha = (valor: string) => {
  const [, mes, dia] = valor.split("-");
  return `${dia}/${mes}`;
};

/** Hasta qué día está cubierta: pago, prueba o prórroga, la más lejana. */
export function cubiertaHasta(
  subscription: NonNullable<Farmacia["subscription"]>,
): string | null {
  return (
    [
      subscription.paidThrough,
      subscription.trialEndsAt,
      subscription.extendedUntil,
    ]
      .flatMap((valor) => valor ?? [])
      .sort()
      .at(-1) ?? null
  );
}

const CORTADAS = ["READ_ONLY", "BLOCKED", "SUSPENDED"];

export const debe = (farmacia: Farmacia) =>
  BigInt(farmacia.balanceMinor) > 0n ||
  CORTADAS.includes(farmacia.subscription?.stage ?? "");

export function porVencer(farmacia: Farmacia, hoy: string): boolean {
  const subscription = farmacia.subscription;
  if (!subscription) return false;
  if (subscription.stage === "GRACE" || subscription.stage === "EXTENDED")
    return true;
  if (subscription.stage !== "ACTIVE" && subscription.stage !== "TRIAL")
    return false;
  const hasta = cubiertaHasta(subscription);
  return !!hasta && dias(hoy, hasta) <= DIAS_POR_VENCER;
}

export const esNueva = (farmacia: Farmacia, hoy: string) =>
  dias(farmacia.createdAt.slice(0, 10), hoy) <= DIAS_NUEVA;

export const noPaga = (farmacia: Farmacia) =>
  farmacia.subscription?.stage === "EXEMPT" ||
  farmacia.subscription?.stage === "CANCELLED";

export function enPestana(
  farmacia: Farmacia,
  pestana: Pestana,
  hoy: string,
): boolean {
  switch (pestana) {
    case "deben":
      return debe(farmacia);
    case "por-vencer":
      return !debe(farmacia) && porVencer(farmacia, hoy);
    case "nuevas":
      return esNueva(farmacia, hoy);
    case "al-dia":
      return (
        !debe(farmacia) &&
        (farmacia.subscription?.stage === "ACTIVE" ||
          farmacia.subscription?.stage === "TRIAL")
      );
    case "no-pagan":
      return noPaga(farmacia);
    case "todas":
      return true;
  }
}

export function contarPorPestana(
  farmacias: readonly Farmacia[],
  hoy: string,
): Record<Pestana, number> {
  return Object.fromEntries(
    pestanas.map(({ clave }) => [
      clave,
      farmacias.filter((farmacia) => enPestana(farmacia, clave, hoy)).length,
    ]),
  ) as Record<Pestana, number>;
}

/** Primero lo que hay que atender: cortadas y con deuda, después por vencer. */
function urgencia(farmacia: Farmacia, hoy: string): number {
  if (CORTADAS.includes(farmacia.subscription?.stage ?? "")) return 0;
  if (debe(farmacia)) return 1;
  if (porVencer(farmacia, hoy)) return 2;
  if (noPaga(farmacia)) return 4;
  return 3;
}

export function ordenarFarmacias<T extends Farmacia>(
  farmacias: readonly T[],
  pestana: Pestana,
  hoy: string,
): T[] {
  const lista = [...farmacias];
  if (pestana === "nuevas")
    return lista.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (pestana === "deben")
    return lista.sort(
      (a, b) =>
        Number(BigInt(b.balanceMinor) - BigInt(a.balanceMinor)) ||
        a.name.localeCompare(b.name, "es-AR"),
    );
  return lista.sort(
    (a, b) =>
      urgencia(a, hoy) - urgencia(b, hoy) ||
      a.name.localeCompare(b.name, "es-AR"),
  );
}

export type Situacion = { titulo: string; detalle: string; tono: StatusTone };

const haceDias = (n: number) =>
  n <= 0 ? "Vence hoy" : `Vencida hace ${n} ${n === 1 ? "día" : "días"}`;

const enDias = (n: number) =>
  n <= 0 ? "hoy" : n === 1 ? "mañana" : `en ${n} días`;

/** La situación de una farmacia en palabras, para la lista. */
export function situacion(farmacia: Farmacia, hoy: string): Situacion {
  const subscription = farmacia.subscription;
  if (!subscription)
    return { titulo: "Sin plan", detalle: "No tiene abono", tono: "muted" };
  const hasta = cubiertaHasta(subscription);
  switch (subscription.stage) {
    case "EXEMPT":
      return { titulo: "Exenta", detalle: "No paga abono", tono: "muted" };
    case "CANCELLED":
      return {
        titulo: "Dada de baja",
        detalle: "No usa el sistema",
        tono: "muted",
      };
    case "SUSPENDED":
      return {
        titulo: "Suspendida",
        detalle: "Suspendida a mano desde el panel",
        tono: "danger",
      };
    case "TRIAL":
      return {
        titulo: "En prueba",
        detalle: hasta
          ? `Termina el ${fecha(hasta)} (${enDias(dias(hoy, hasta))})`
          : "Sin fecha de fin",
        tono: "ok",
      };
    case "ACTIVE":
      return {
        titulo: "Al día",
        detalle: hasta
          ? `Pagado hasta el ${fecha(hasta)} (vence ${enDias(dias(hoy, hasta))})`
          : "Pagado",
        tono: "ok",
      };
    case "EXTENDED":
      return {
        titulo: "Con prórroga",
        detalle: subscription.extendedUntil
          ? `Hasta el ${fecha(subscription.extendedUntil)}`
          : "Sin fecha",
        tono: "warning",
      };
    case "GRACE":
      return {
        titulo: "En gracia",
        detalle: subscription.nextCut
          ? `${haceDias(subscription.daysOverdue)} · solo lectura ${enDias(subscription.nextCut.inDays)}`
          : haceDias(subscription.daysOverdue),
        tono: "warning",
      };
    case "READ_ONLY":
      return {
        titulo: "Solo lectura",
        detalle: subscription.nextCut
          ? `${haceDias(subscription.daysOverdue)} · se bloquea ${enDias(subscription.nextCut.inDays)}`
          : haceDias(subscription.daysOverdue),
        tono: "danger",
      };
    case "BLOCKED":
      return {
        titulo: "Bloqueada",
        detalle: haceDias(subscription.daysOverdue),
        tono: "danger",
      };
  }
}

/** Día de hoy en Argentina ("2026-12-14"), para las cuentas de la lista. */
export const hoyEnArgentina = (ahora = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(ahora);
