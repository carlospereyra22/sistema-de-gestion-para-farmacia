import { describe, expect, it } from "vitest";

import type {
  PlatformOrganization,
  PlatformSubscription,
} from "./platform-api";
import {
  contarPorPestana,
  enPestana,
  ordenarFarmacias,
  situacion,
} from "./platform-farmacias";

const HOY = "2026-12-14";

const suscripcion = (
  cambios: Partial<PlatformSubscription>,
): PlatformSubscription => ({
  stage: "ACTIVE",
  access: "FULL",
  daysOverdue: 0,
  nextCut: null,
  exempt: false,
  trialEndsAt: null,
  paidThrough: "2027-01-10",
  extendedUntil: null,
  extendedReason: null,
  extraUsers: 0,
  extraBranches: 0,
  agreedPriceMinor: null,
  contactName: null,
  contactPhone: null,
  contactEmail: null,
  feeMinor: "10000000",
  quota: { users: 3, branches: 1 },
  ...cambios,
});

const farmacia = (
  name: string,
  cambios: Partial<PlatformSubscription> | null,
  extra: Partial<PlatformOrganization> = {},
): PlatformOrganization => ({
  id: name,
  name,
  createdAt: "2026-10-01T12:00:00.000Z",
  balanceMinor: "0",
  activeBranches: 1,
  activeUsers: 1,
  subscription: cambios ? suscripcion(cambios) : null,
  ...extra,
});

const alDia = farmacia("Al día", {});
const porVencer = farmacia("Por vencer", { paidThrough: "2026-12-18" });
const bloqueada = farmacia(
  "Bloqueada",
  {
    stage: "BLOCKED",
    access: "BLOCKED",
    daysOverdue: 36,
    paidThrough: "2026-11-08",
  },
  { balanceMinor: "12000000" },
);
const conDeuda = farmacia(
  "Con deuda",
  { stage: "GRACE", daysOverdue: 3, paidThrough: "2026-12-11" },
  { balanceMinor: "6500000" },
);
const exenta = farmacia("Exenta", { stage: "EXEMPT", paidThrough: null });
const nueva = farmacia(
  "Nueva",
  { stage: "TRIAL", trialEndsAt: "2027-01-10", paidThrough: null },
  { createdAt: "2026-12-10T12:00:00.000Z" },
);

const todas = [alDia, porVencer, bloqueada, conDeuda, exenta, nueva];

describe("pestañas de Farmacias", () => {
  it("cuenta cada pestaña", () => {
    expect(contarPorPestana(todas, HOY)).toEqual({
      deben: 2,
      "por-vencer": 1,
      nuevas: 1,
      "al-dia": 3,
      "no-pagan": 1,
      todas: 6,
    });
  });

  it("una que debe no aparece también como por vencer", () => {
    expect(enPestana(conDeuda, "por-vencer", HOY)).toBe(false);
    expect(enPestana(conDeuda, "deben", HOY)).toBe(true);
  });

  it("en Deben, primero la que más debe", () => {
    expect(
      ordenarFarmacias([conDeuda, bloqueada], "deben", HOY).map(
        ({ name }) => name,
      ),
    ).toEqual(["Bloqueada", "Con deuda"]);
  });

  it("en Todas, primero lo que hay que atender y al final las que no pagan", () => {
    expect(
      ordenarFarmacias(todas, "todas", HOY).map(({ name }) => name),
    ).toEqual([
      "Bloqueada",
      "Con deuda",
      "Por vencer",
      "Al día",
      "Nueva",
      "Exenta",
    ]);
  });
});

describe("situación en palabras", () => {
  it("bloqueada dice hace cuánto venció", () => {
    expect(situacion(bloqueada, HOY)).toEqual({
      titulo: "Bloqueada",
      detalle: "Vencida hace 36 días",
      tono: "danger",
    });
  });

  it("al día dice hasta cuándo pagó", () => {
    expect(situacion(porVencer, HOY).detalle).toBe(
      "Pagado hasta el 18/12 (vence en 4 días)",
    );
  });

  it("en prueba dice cuándo termina", () => {
    expect(situacion(nueva, HOY).detalle).toBe("Termina el 10/01 (en 27 días)");
  });

  it("exenta no paga", () => {
    expect(situacion(exenta, HOY).titulo).toBe("Exenta");
  });
});
