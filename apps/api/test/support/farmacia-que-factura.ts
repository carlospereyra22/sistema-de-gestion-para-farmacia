import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { AlicuotaIva } from "@gestion/fiscal";
import { AccountsService } from "../../src/accounts/accounts.service";
import { AuditService } from "../../src/audit/audit.service";
import type { ArcaConnectionService } from "../../src/fiscal/arca-connection.service";
import { ArcaSoap } from "../../src/fiscal/arca-soap";
import { ColaFiscalService } from "../../src/fiscal/cola-fiscal.service";
import { ConfiguracionFiscalService } from "../../src/fiscal/configuracion-fiscal.service";
import type { CredentialVault } from "../../src/fiscal/credential-vault";
import { EmisionFiscalService } from "../../src/fiscal/emision-fiscal.service";
import type { FiscalEnvironment } from "../../src/fiscal/fiscal-environment";
import { NotasFiscalesService } from "../../src/fiscal/notas-fiscales.service";
import type { CondicionIva } from "../../src/fiscal/puntos-arca";
import { OrganizationsService } from "../../src/organizations/organizations.service";
import { NotasCreditoService } from "../../src/sales/notas-credito.service";
import { SalesService, type SaleInput } from "../../src/sales/sales.service";
import {
  arcaSimulada,
  dentroDeLaTransaccion,
  puntoHabilitado,
} from "./arca-simulada";

const PERMISOS = [
  "SALE_MANAGE",
  "SALE_DISCOUNT",
  "SALE_PRICE_OVERRIDE",
  "SALE_MANUAL_ITEM",
  "SALE_ACCOUNT",
  "SALE_CANCEL",
  "SALE_RETURN",
  "SALE_READ",
  "CASH_READ",
];

/**
 * Una farmacia con caja abierta y todo lo necesario para facturar contra su
 * propia ARCA simulada. Vive dentro de la transacción del test, que se deshace.
 */
export async function farmaciaQueFactura(
  tx: Prisma.TransactionClient,
  datos: {
    cuit: string;
    punto: number;
    ambiente?: FiscalEnvironment;
    condicionIva?: CondicionIva;
    /** Inscripta con la A «Operación sujeta a retención». */
    aConRetencion?: boolean;
  },
) {
  const {
    cuit,
    punto,
    ambiente = "PRODUCTION",
    condicionIva = "MONOTAX",
    aConRetencion,
  } = datos;
  const real = ambiente === "PRODUCTION";
  const perfil = {
    legalName: "Farmacia de prueba",
    cuit,
    vatCondition: condicionIva,
    ...(aConRetencion ? { aConRetencion } : {}),
    address: "Calle 123",
    city: "Posadas",
    province: "Misiones",
    activityStart: "2020-01-01",
    grossIncomeId: cuit,
  };
  const org = await tx.organization.create({
    data: {
      name: `Farmacia ${cuit}`,
      fiscalProfile: perfil,
      vatConfirmedAt: condicionIva === "REGISTERED" ? new Date() : null,
    },
  });
  const branch = await tx.branch.create({
    data: { organizationId: org.id, name: "Central", code: "CEN" },
  });
  const usuario = async (codigos: string[]) => {
    const user = await tx.user.create({
      data: {
        email: `${randomUUID()}@example.invalid`,
        passwordHash: "no-es-una-clave",
      },
    });
    const permisos = await tx.permission.findMany({
      where: { code: { in: codigos } },
    });
    const rol = await tx.role.create({
      data: {
        organizationId: org.id,
        name: "Rol de prueba",
        code: randomUUID().slice(0, 8),
        permissions: {
          create: permisos.map(({ id }) => ({ permissionId: id })),
        },
      },
    });
    await tx.userOrganization.create({
      data: {
        organizationId: org.id,
        userId: user.id,
        displayName: "Ana",
        roles: { create: { roleId: rol.id } },
      },
    });
    await tx.userBranch.create({
      data: { userId: user.id, branchId: branch.id },
    });
    return user;
  };
  const user = await usuario(PERMISOS);
  await tx.fiscalCredential.create({
    data: {
      organizationId: org.id,
      environment: ambiente,
      holderCuit: cuit,
      representedCuit: cuit,
      encryptedPrivateKey: "no-es-una-clave",
      certificate: "no-es-un-certificado",
      expiresAt: new Date("2099-01-01"),
      verifiedAt: new Date(),
    },
  });
  if (real)
    await tx.fiscalProductionConfiguration.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        point: punto,
        issuerCuit: cuit,
        credentialVersion: 1,
        enabled: true,
        exclusiveConfirmed: true,
        activatedAt: new Date(),
      },
    });
  else
    await tx.fiscalPoint.create({
      data: { organizationId: org.id, branchId: branch.id, number: punto },
    });
  const priceList = await tx.priceList.create({
    data: { organizationId: org.id, name: "Precio general" },
  });
  /** Un producto con stock y precio; sin alícuota vale la de su tipo. */
  const producto = async (
    datosDelProducto: {
      name: string;
      vatRate?: AlicuotaIva;
      isMedication?: boolean;
    },
    amountMinor = 10000n,
  ) => {
    const product = await tx.product.create({
      data: { organizationId: org.id, ...datosDelProducto },
    });
    await tx.productPrice.create({
      data: { productId: product.id, priceListId: priceList.id, amountMinor },
    });
    const lot = await tx.productLot.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        productId: product.id,
        number: "L1",
        quantity: 100,
        unitCostMinor: 4000n,
      },
    });
    return { product, lot };
  };
  const { product, lot } = await producto({ name: "Ibuprofeno 400" });
  const caja = await tx.cashRegister.create({
    data: { branchId: branch.id, name: "Caja" },
  });
  const sesion = await tx.cashSession.create({
    data: {
      cashRegisterId: caja.id,
      openedById: user.id,
      openingAmountMinor: 0n,
    },
  });

  const db = dentroDeLaTransaccion(tx);
  const arca = arcaSimulada(cuit, punto);
  const soap = new ArcaSoap();
  const llamadas = jest.spyOn(soap, "call").mockImplementation(arca.call);
  const connection = {
    access: jest.fn(
      async (_actor: unknown, _org: string, _para: string, pedido: string) => ({
        environment: pedido,
        token: "ficha-secreta",
        sign: "firma-secreta",
        cuit,
        version: 1,
      }),
    ),
    points: jest.fn(async () => [puntoHabilitado(punto, condicionIva)]),
  };
  const organizations = new OrganizationsService(db);
  const configuracion = new ConfiguracionFiscalService(
    db,
    organizations,
    connection as unknown as ArcaConnectionService,
    { provider: () => "AES256_GCM" } as CredentialVault,
  );
  const emision = new EmisionFiscalService(
    db,
    configuracion,
    connection as unknown as ArcaConnectionService,
    soap,
    organizations,
  );
  const audit = new AuditService(db);
  const accounts = new AccountsService(db, audit);
  const sales = new SalesService(db, audit, emision, configuracion, accounts);
  const notas = new NotasCreditoService(
    db,
    audit,
    sales,
    accounts,
    emision,
    new NotasFiscalesService(db, configuracion, organizations, accounts),
  );

  /** Vende un producto de $100 en efectivo, con factura. */
  const vender = (cambios: Partial<SaleInput> = {}) =>
    sales.complete(user.id, org.id, branch.id, {
      documentType: "INVOICE",
      fiscalEnvironment: ambiente,
      ...(real ? { confirmProduction: true } : { confirmHomologation: true }),
      clientOperationId: randomUUID(),
      fiscalOptions: { recipient: "FINAL_CONSUMER", voucherType: 11 },
      items: [{ productId: product.id, quantity: 1 }],
      payments: [
        { method: "CASH", amountMinor: 10000, cashSessionId: sesion.id },
      ],
      ...cambios,
    });
  const factura = (saleId: string) =>
    tx.fiscalDocument.findFirstOrThrow({
      where: { sourceSaleId: saleId, environment: ambiente, kind: "INVOICE" },
    });
  const intentos = (documentId: string) =>
    tx.fiscalAttempt.findMany({
      where: { documentId },
      orderBy: { sequence: "asc" },
    });
  /** Avanza un comprobante, como «Consultar ARCA» o la cola. */
  const procesar = (saleId: string, documentId?: string) =>
    emision.process(user.id, org.id, branch.id, saleId, documentId);
  return {
    org,
    branch,
    user,
    usuario,
    product,
    producto,
    lot,
    sesion,
    arca,
    llamadas,
    connection,
    emision,
    sales,
    notas,
    cola: new ColaFiscalService(db, emision),
    vender,
    factura,
    intentos,
    procesar,
    /** Cuántas veces se le pidió un CAE a ARCA. */
    envios: () =>
      llamadas.mock.calls.filter(([, op]) => op === "FECAESolicitar").length,
  };
}
export type FarmaciaQueFactura = Awaited<ReturnType<typeof farmaciaQueFactura>>;
