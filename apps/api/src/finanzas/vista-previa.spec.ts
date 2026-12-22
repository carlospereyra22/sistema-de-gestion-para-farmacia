import { ForbiddenException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { escalaMonotributo } from "./impuestos-datos";
import {
  ESCALA_MONOTRIBUTO_INICIAL,
  ESCALA_MONOTRIBUTO_VIGENTE_DESDE,
} from "./impuestos-reglas";
import type { AuditService } from "../audit/audit.service";
import type { MercadoPagoLiquidacionesService } from "../mercado-pago/liquidaciones.service";
import type { PrismaService } from "../prisma/prisma.service";
import { ContabilidadService } from "./contabilidad.service";
import { TesoreriaService } from "./tesoreria.service";

function servicios(codigo: string) {
  const permisos = [{ permission: { code: codigo } }];
  const configuracion = jest.fn().mockResolvedValue(null);
  const tx = jest.fn();
  const prisma = {
    userOrganization: {
      findUnique: jest.fn().mockResolvedValue({
        active: true,
        user: { active: true, email: "persona" },
        roles: [{ role: { permissions: permisos } }],
      }),
    },
    userBranch: { findMany: jest.fn().mockResolvedValue([]) },
    finanzasConfig: { findUnique: configuracion },
    $transaction: tx,
  } as unknown as PrismaService;
  const audit = {} as AuditService;
  const liquidaciones = { vista: jest.fn(), actualizar: jest.fn() };
  return {
    tesoreria: new TesoreriaService(
      prisma,
      audit,
      liquidaciones as unknown as MercadoPagoLiquidacionesService,
    ),
    liquidaciones,
    contabilidad: new ContabilidadService(prisma, audit),
    configuracion,
    tx,
  };
}
it("la vista de Tesorería no activa ni sincroniza una empresa nueva", async () => {
  const { tesoreria, contabilidad, configuracion, tx, liquidaciones } =
    servicios("TREASURY_READ");
  await expect(
    contabilidad.vistaPrevia("usuario", "org"),
  ).rejects.toBeInstanceOf(ForbiddenException);
  expect(configuracion).not.toHaveBeenCalled();
  expect(await tesoreria.vistaPrevia("usuario", "org")).toEqual({
    resumen: null,
  });
  expect(configuracion).toHaveBeenCalledWith(
    expect.objectContaining({ where: { organizationId: "org" } }),
  );
  expect(liquidaciones.vista).not.toHaveBeenCalled();
  expect(liquidaciones.actualizar).not.toHaveBeenCalled();
  expect(tx).not.toHaveBeenCalled();
});
it("la vista del diario no crea el plan y exige un permiso independiente de Tesorería", async () => {
  const { tesoreria, contabilidad, configuracion, tx } =
    servicios("ACCOUNTING_MANAGE");
  await expect(tesoreria.vistaPrevia("usuario", "org")).rejects.toBeInstanceOf(
    ForbiddenException,
  );
  expect(configuracion).not.toHaveBeenCalled();
  expect(await contabilidad.vistaPrevia("usuario", "org")).toEqual({
    diario: null,
    periodos: [],
  });
  expect(tx).not.toHaveBeenCalled();
});

it("Inicio y la vista contable consultan la escala sin insertar ni sustituir los valores guardados", async () => {
  const propia = {
    categoria: "A",
    topeMinor: 123n,
    cuotaMinor: 5n,
    vigenteDesde: "2026-02-01",
  };
  const findMany = jest
    .fn()
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([
      { ...propia, vigenteDesde: new Date(propia.vigenteDesde) },
    ]);
  const createMany = jest.fn();
  const tx = {
    categoriaMonotributo: { findMany, createMany },
  } as unknown as Prisma.TransactionClient;
  expect(await escalaMonotributo(tx, "empresa", "soloLectura")).toEqual(
    ESCALA_MONOTRIBUTO_INICIAL.map((item) => ({
      ...item,
      vigenteDesde: ESCALA_MONOTRIBUTO_VIGENTE_DESDE,
    })),
  );
  expect(await escalaMonotributo(tx, "empresa", "soloLectura")).toEqual([
    propia,
  ]);
  expect(createMany).not.toHaveBeenCalled();
});
