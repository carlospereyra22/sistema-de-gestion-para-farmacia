export type FeePlan = {
  baseMinor: bigint;
  extraUserMinor: bigint;
  extraBranchMinor: bigint;
  includedUsers: number;
  includedBranches: number;
  /** Planes Farmatec (SISTEMA-152): la 2ª sucursal; null o ausente = `extraBranchMinor`. */
  secondBranchMinor?: bigint | null;
  /** Usuarios que trae cada sucursal contratada por encima de las incluidas. */
  usersPerExtraBranch?: number;
};

export type FeeSubscription = {
  exempt: boolean;
  extraUsers: number;
  extraBranches: number;
  agreedPriceMinor: bigint | null;
};

export type FeeLine = {
  /** BASE, SECOND_BRANCH, EXTRA_BRANCHES o EXTRA_USERS. */
  concept: "BASE" | "SECOND_BRANCH" | "EXTRA_BRANCHES" | "EXTRA_USERS";
  quantity: number;
  unitMinor: bigint;
  amountMinor: bigint;
};

/**
 * Renglones del abono de lista: plan, 2ª sucursal, 3ª en adelante y usuarios
 * extra. Sin renglones en cero, salvo el plan.
 */
export function feeLines(
  plan: FeePlan,
  subscription: Pick<FeeSubscription, "extraUsers" | "extraBranches">,
): FeeLine[] {
  const lines: FeeLine[] = [
    {
      concept: "BASE",
      quantity: 1,
      unitMinor: plan.baseMinor,
      amountMinor: plan.baseMinor,
    },
  ];
  const second = plan.secondBranchMinor ?? null;
  let branches = subscription.extraBranches;
  if (branches > 0 && second !== null) {
    lines.push({
      concept: "SECOND_BRANCH",
      quantity: 1,
      unitMinor: second,
      amountMinor: second,
    });
    branches -= 1;
  }
  if (branches > 0)
    lines.push({
      concept: "EXTRA_BRANCHES",
      quantity: branches,
      unitMinor: plan.extraBranchMinor,
      amountMinor: plan.extraBranchMinor * BigInt(branches),
    });
  if (subscription.extraUsers > 0)
    lines.push({
      concept: "EXTRA_USERS",
      quantity: subscription.extraUsers,
      unitMinor: plan.extraUserMinor,
      amountMinor: plan.extraUserMinor * BigInt(subscription.extraUsers),
    });
  return lines;
}

/** Un precio acordado reemplaza a la fórmula: no toda farmacia sigue la misma escala. */
export function monthlyFeeMinor(
  plan: FeePlan,
  subscription: FeeSubscription,
): bigint {
  if (subscription.exempt) return 0n;
  if (subscription.agreedPriceMinor !== null)
    return subscription.agreedPriceMinor;
  return feeLines(plan, subscription).reduce(
    (sum, line) => sum + line.amountMinor,
    0n,
  );
}

/** Cada sucursal contratada trae sus usuarios (3 en los planes Farmatec). */
export function contractedQuota(plan: FeePlan, subscription: FeeSubscription) {
  return {
    users:
      plan.includedUsers +
      (plan.usersPerExtraBranch ?? 0) * subscription.extraBranches +
      subscription.extraUsers,
    branches: plan.includedBranches + subscription.extraBranches,
  };
}

/**
 * Cuántas sucursales y usuarios extra hay que contratar para tener `branches`
 * sucursales y `users` usuarios. Lo usa el alta paso a paso.
 */
export function extrasFor(
  plan: FeePlan,
  wanted: { branches: number; users: number },
) {
  const extraBranches = Math.max(0, wanted.branches - plan.includedBranches);
  const included =
    plan.includedUsers + (plan.usersPerExtraBranch ?? 0) * extraBranches;
  return { extraBranches, extraUsers: Math.max(0, wanted.users - included) };
}

/** Cargo con el descuento de la promoción de alta; redondea al centavo hacia abajo. */
export function discountedMinor(amountMinor: bigint, percent: number): bigint {
  if (percent <= 0) return amountMinor;
  if (percent >= 100) return 0n;
  return (amountMinor * BigInt(100 - percent)) / 100n;
}
