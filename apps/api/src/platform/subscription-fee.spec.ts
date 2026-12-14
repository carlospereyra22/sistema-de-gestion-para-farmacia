import {
  contractedQuota,
  discountedMinor,
  extrasFor,
  feeLines,
  monthlyFeeMinor,
} from "./subscription-fee";

// Importes de ejemplo: los reales se cargan desde el panel.
const plan = {
  baseMinor: 5_500_000n,
  extraUserMinor: 1_000_000n,
  extraBranchMinor: 3_500_000n,
  includedUsers: 1,
  includedBranches: 1,
};
const subscription = {
  exempt: false,
  extraUsers: 0,
  extraBranches: 0,
  agreedPriceMinor: null,
};

describe("monthlyFeeMinor", () => {
  it.each([
    [0, 0, 5_500_000n],
    [1, 0, 6_500_000n],
    [2, 0, 7_500_000n],
    [1, 1, 10_000_000n],
    [4, 1, 13_000_000n],
  ])(
    "con %i usuarios y %i sucursales extra",
    (extraUsers, extraBranches, expected) => {
      expect(
        monthlyFeeMinor(plan, { ...subscription, extraUsers, extraBranches }),
      ).toBe(expected);
    },
  );

  it("el precio acordado reemplaza a la fórmula", () => {
    expect(
      monthlyFeeMinor(plan, {
        ...subscription,
        extraUsers: 3,
        agreedPriceMinor: 4_000_000n,
      }),
    ).toBe(4_000_000n);
  });

  it("también puede acordarse en cero", () => {
    expect(
      monthlyFeeMinor(plan, { ...subscription, agreedPriceMinor: 0n }),
    ).toBe(0n);
  });

  it("una farmacia exenta no paga, aunque tenga precio acordado", () => {
    expect(
      monthlyFeeMinor(plan, {
        ...subscription,
        exempt: true,
        agreedPriceMinor: 4_000_000n,
      }),
    ).toBe(0n);
  });
});

describe("contractedQuota", () => {
  it("suma lo incluido y lo adicional", () => {
    expect(
      contractedQuota(plan, {
        ...subscription,
        extraUsers: 2,
        extraBranches: 1,
      }),
    ).toEqual({ users: 3, branches: 2 });
  });
});

// Planes Farmatec (SISTEMA-152), con los importes del folleto de diciembre 2026.
const intelligence = {
  baseMinor: 23_000_000n,
  extraUserMinor: 1_000_000n,
  extraBranchMinor: 6_000_000n,
  secondBranchMinor: 8_000_000n,
  includedUsers: 3,
  includedBranches: 1,
  usersPerExtraBranch: 3,
};

describe("planes Farmatec", () => {
  it.each([
    [0, 0, 23_000_000n],
    [1, 0, 31_000_000n],
    [2, 0, 37_000_000n],
    [3, 0, 43_000_000n],
    [2, 2, 39_000_000n],
  ])(
    "con %i sucursales extra y %i usuarios extra",
    (extraBranches, extraUsers, expected) => {
      expect(
        monthlyFeeMinor(intelligence, {
          ...subscription,
          extraBranches,
          extraUsers,
        }),
      ).toBe(expected);
    },
  );

  it("separa la 2ª sucursal de la 3ª en adelante", () => {
    expect(
      feeLines(intelligence, { extraBranches: 3, extraUsers: 1 }).map(
        ({ concept, quantity, amountMinor }) => [
          concept,
          quantity,
          amountMinor,
        ],
      ),
    ).toEqual([
      ["BASE", 1, 23_000_000n],
      ["SECOND_BRANCH", 1, 8_000_000n],
      ["EXTRA_BRANCHES", 2, 12_000_000n],
      ["EXTRA_USERS", 1, 1_000_000n],
    ]);
  });

  it("sin precio de 2ª sucursal todas cuestan lo mismo (plan Estándar)", () => {
    expect(
      feeLines(plan, { extraBranches: 2, extraUsers: 0 }).map(
        ({ concept, quantity }) => [concept, quantity],
      ),
    ).toEqual([
      ["BASE", 1],
      ["EXTRA_BRANCHES", 2],
    ]);
  });

  it("cada sucursal contratada trae 3 usuarios", () => {
    expect(
      contractedQuota(intelligence, {
        ...subscription,
        extraBranches: 2,
        extraUsers: 1,
      }),
    ).toEqual({ users: 10, branches: 3 });
  });

  it("calcula los extras para el alta", () => {
    expect(extrasFor(intelligence, { branches: 1, users: 3 })).toEqual({
      extraBranches: 0,
      extraUsers: 0,
    });
    expect(extrasFor(intelligence, { branches: 2, users: 8 })).toEqual({
      extraBranches: 1,
      extraUsers: 2,
    });
    expect(extrasFor(intelligence, { branches: 3, users: 4 })).toEqual({
      extraBranches: 2,
      extraUsers: 0,
    });
  });
});

describe("discountedMinor", () => {
  it.each([
    [10_000_000n, 50, 5_000_000n],
    [10_000_001n, 50, 5_000_000n],
    [10_000_000n, 0, 10_000_000n],
    [10_000_000n, 100, 0n],
  ])("%s con %i%% de descuento", (amount, percent, expected) => {
    expect(discountedMinor(amount, percent)).toBe(expected);
  });
});
