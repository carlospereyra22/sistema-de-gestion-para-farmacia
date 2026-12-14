import type { PlatformFeeLine, PlatformPlan } from "./platform-api";

/**
 * Cotización de un plan Farmatec (SISTEMA-152) para el alta, la calculadora de
 * Planes y la ficha. Es sólo una vista previa: el abono real lo calcula la API
 * con la misma fórmula (`subscription-fee.ts`).
 */
export type PlanParaCotizar = Pick<
  PlatformPlan,
  | "name"
  | "baseMinor"
  | "extraUserMinor"
  | "extraBranchMinor"
  | "includedUsers"
  | "includedBranches"
  | "secondBranchMinor"
  | "usersPerExtraBranch"
>;

export type FilaDeCotizacion = {
  concepto: string;
  detalle: string;
  importeMinor: string;
};

export type Cotizacion = {
  sucursales: number;
  usuarios: number;
  sucursalesExtra: number;
  usuariosExtra: number;
  /** Usuarios que entran sin pagar extra con esas sucursales. */
  usuariosIncluidos: number;
  filas: FilaDeCotizacion[];
  totalMinor: string;
};

const plural = (n: number, uno: string, varios: string) =>
  `${n} ${n === 1 ? uno : varios}`;

/** Los mismos renglones que arma la API para el abono de lista. */
export function renglonesDelAbono(
  plan: PlanParaCotizar,
  extras: { extraBranches: number; extraUsers: number },
): PlatformFeeLine[] {
  const base = BigInt(plan.baseMinor);
  const lineas: PlatformFeeLine[] = [
    {
      concept: "BASE",
      quantity: 1,
      unitMinor: base.toString(),
      amountMinor: base.toString(),
    },
  ];
  let sucursales = extras.extraBranches;
  const segunda = plan.secondBranchMinor ?? null;
  if (sucursales > 0 && segunda !== null) {
    lineas.push({
      concept: "SECOND_BRANCH",
      quantity: 1,
      unitMinor: segunda,
      amountMinor: segunda,
    });
    sucursales -= 1;
  }
  if (sucursales > 0)
    lineas.push({
      concept: "EXTRA_BRANCHES",
      quantity: sucursales,
      unitMinor: plan.extraBranchMinor,
      amountMinor: (
        BigInt(plan.extraBranchMinor) * BigInt(sucursales)
      ).toString(),
    });
  if (extras.extraUsers > 0)
    lineas.push({
      concept: "EXTRA_USERS",
      quantity: extras.extraUsers,
      unitMinor: plan.extraUserMinor,
      amountMinor: (
        BigInt(plan.extraUserMinor) * BigInt(extras.extraUsers)
      ).toString(),
    });
  return lineas;
}

/** Texto de cada renglón, como en la planilla de planes. */
export function filaDeRenglon(
  renglon: PlatformFeeLine,
  plan: Pick<PlatformPlan, "name" | "secondBranchMinor">,
): FilaDeCotizacion {
  const fila = (concepto: string, detalle: string) => ({
    concepto,
    detalle,
    importeMinor: renglon.amountMinor,
  });
  switch (renglon.concept) {
    case "BASE":
      return fila(`Plan ${plan.name}`, "1 sucursal incluida");
    case "SECOND_BRANCH":
      return fila("2ª sucursal", "Trae sus usuarios");
    case "EXTRA_BRANCHES":
      return fila(
        plan.secondBranchMinor == null
          ? "Sucursales adicionales"
          : "3ª sucursal en adelante",
        plural(renglon.quantity, "sucursal", "sucursales"),
      );
    case "EXTRA_USERS":
      return fila(
        "Usuarios adicionales",
        plural(renglon.quantity, "usuario", "usuarios"),
      );
  }
}

/** Cuánto paga por mes una farmacia con esas sucursales y usuarios. */
export function cotizar(
  plan: PlanParaCotizar,
  pedido: { sucursales: number; usuarios: number },
): Cotizacion {
  const sucursales = Math.max(pedido.sucursales, plan.includedBranches);
  const sucursalesExtra = sucursales - plan.includedBranches;
  const usuariosIncluidos =
    plan.includedUsers + (plan.usersPerExtraBranch ?? 0) * sucursalesExtra;
  const usuarios = Math.max(pedido.usuarios, 1);
  const usuariosExtra = Math.max(0, usuarios - usuariosIncluidos);
  const renglones = renglonesDelAbono(plan, {
    extraBranches: sucursalesExtra,
    extraUsers: usuariosExtra,
  });
  return {
    sucursales,
    usuarios,
    sucursalesExtra,
    usuariosExtra,
    usuariosIncluidos,
    filas: renglones.map((renglon) => filaDeRenglon(renglon, plan)),
    totalMinor: renglones
      .reduce((suma, { amountMinor }) => suma + BigInt(amountMinor), 0n)
      .toString(),
  };
}

/** Igual que la API: redondea al centavo hacia abajo. */
export function conDescuento(importeMinor: string, porcentaje: number): string {
  if (porcentaje <= 0) return importeMinor;
  if (porcentaje >= 100) return "0";
  return ((BigInt(importeMinor) * BigInt(100 - porcentaje)) / 100n).toString();
}

/** "30 días gratis y 50% menos en el 2º mes", para el resumen del alta. */
export function textoDePromocion(promocion: {
  trialDays: number;
  discountPercent: number;
  discountedCharges: number;
}): string {
  const partes: string[] = [];
  if (promocion.trialDays > 0)
    partes.push(`${plural(promocion.trialDays, "día", "días")} gratis`);
  if (promocion.discountPercent > 0 && promocion.discountedCharges > 0) {
    const primero = promocion.trialDays > 0 ? 2 : 1;
    const meses =
      promocion.discountedCharges === 1
        ? `el ${primero}º mes`
        : `los meses ${primero} a ${primero + promocion.discountedCharges - 1}`;
    partes.push(`${promocion.discountPercent}% menos en ${meses}`);
  }
  return partes.length ? partes.join(" y ") : "Sin promoción";
}
