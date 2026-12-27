import { readdirSync } from "node:fs";
import { join } from "node:path";
import { RequestMethod } from "@nestjs/common";
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";

import { SUBSCRIPTION_RULE, type SubscriptionRule } from "./subscription-gate";

type Route = { method: string; path: string; rule?: SubscriptionRule };

/** Recorre todos los controllers con sus metadatos, sin levantar la API. */
async function routes(): Promise<Route[]> {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }))
      if (entry.isDirectory()) walk(join(dir, entry.name));
      else if (entry.name.endsWith(".controller.ts"))
        files.push(join(dir, entry.name));
  };
  walk(join(__dirname, ".."));
  const found: Route[] = [];
  const clean = (value: unknown) =>
    (Array.isArray(value) ? String(value[0] ?? "") : String(value ?? ""))
      .split("/")
      .filter(Boolean);
  for (const file of files)
    for (const exported of Object.values(
      (await import(file)) as Record<string, unknown>,
    )) {
      if (typeof exported !== "function") continue;
      if (Reflect.getMetadata(PATH_METADATA, exported) === undefined) continue;
      const base = clean(Reflect.getMetadata(PATH_METADATA, exported));
      const prototype = exported.prototype as Record<string, unknown>;
      for (const name of Object.getOwnPropertyNames(prototype)) {
        const handler = prototype[name];
        if (typeof handler !== "function" || name === "constructor") continue;
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as
          RequestMethod | undefined;
        if (method === undefined) continue;
        found.push({
          method: RequestMethod[method],
          path: [
            ...base,
            ...clean(Reflect.getMetadata(PATH_METADATA, handler)),
          ].join("/"),
          rule:
            (Reflect.getMetadata(SUBSCRIPTION_RULE, handler) as
              SubscriptionRule | undefined) ??
            (Reflect.getMetadata(SUBSCRIPTION_RULE, exported) as
              SubscriptionRule | undefined),
        });
      }
    }
  return found;
}

/**
 * Rutas sin farmacia: el corte no las alcanza, a propósito. El catálogo público
 * (SISTEMA-107) va por dirección pública y aplica el corte él mismo: sólo se ofrece
 * con acceso completo.
 */
const GLOBAL_PREFIXES = [
  "auth/",
  "health",
  "platform/",
  "print-gateway/",
  "catalogo/",
  // Avisos firmados de Mercado Pago (SISTEMA-136).
  "mercado-pago/",
  // Link del contador (SISTEMA-151): sin sesión; aplica el corte él mismo.
  "invitaciones-contador/",
  // Reporte de todas las empresas de la persona (SISTEMA-178): es de lectura y
  // deja afuera él mismo las bloqueadas por falta de pago.
  "reports/empresas",
];

const sales = "organizations/:organizationId/branches/:branchId/sales";
const cash = "organizations/:organizationId/branches/:branchId/cash";

/**
 * Las únicas excepciones al corte. Cambiar esta lista es una decisión comercial: lo que
 * sigue andando en solo lectura evita dejar algo a medias, y lo del dueño bloqueado le
 * deja ver sus comprobantes.
 */
const EXCEPTIONS = [
  `ALWAYS GET organizations/:organizationId/subscription/status`,
  `OWNER_WHEN_BLOCKED GET organizations/:organizationId/branches`,
  `OWNER_WHEN_BLOCKED GET ${sales}`,
  `OWNER_WHEN_BLOCKED GET ${sales}/history`,
  `OWNER_WHEN_BLOCKED GET ${sales}/notas-credito`,
  `OWNER_WHEN_BLOCKED GET ${sales}/:saleId/credits/:documentId/settlement`,
  `OWNER_WHEN_BLOCKED GET ${sales}/:saleId/invoice`,
  // Notas de crédito de una venta (SISTEMA-110): consultar, como la factura.
  `OWNER_WHEN_BLOCKED GET ${sales}/:saleId/notas-credito`,
  // Las de débito, igual: sólo consultarlas (SISTEMA-207).
  `OWNER_WHEN_BLOCKED GET ${sales}/:saleId/notas-debito`,
  `OWNER_WHEN_BLOCKED GET ${sales}/:saleId/ticket`,
  `READ_ONLY PATCH organizations/:organizationId/users/:userId`,
  `READ_ONLY PATCH organizations/:organizationId/users/:userId/password`,
  // Cortarle el acceso a un empleado (SISTEMA-93), como darlo de baja.
  `READ_ONLY DELETE organizations/:organizationId/users/:userId/sessions/:sessionId`,
  `READ_ONLY POST organizations/:organizationId/users/:userId/sessions/close-all`,
  `READ_ONLY POST ${cash}/pending-collections/:collectionId/assign`,
  `READ_ONLY POST ${cash}/pending-collections/:collectionId/destination`,
  `READ_ONLY POST ${cash}/pending-collections/:collectionId/destination/clear`,
  `READ_ONLY POST ${cash}/sessions/:sessionId/close`,
  `READ_ONLY POST ${sales}/:saleId/credits/:documentId/process`,
  `READ_ONLY POST ${sales}/:saleId/credits/:documentId/settlement`,
  `READ_ONLY POST ${sales}/:saleId/invoice/process`,
  // Volver a emitir la factura de una venta ya hecha, igual que invoice/process (07/11/2026).
  `READ_ONLY POST ${sales}/:saleId/invoice/reencolar`,
  // Enviar o volver a emitir la nota de una devolución ya hecha (SISTEMA-110).
  `READ_ONLY POST ${sales}/:saleId/notas-credito/:notaId/procesar`,
  `READ_ONLY POST ${sales}/:saleId/notas-credito/:notaId/reencolar`,
  // Ventas hechas sin conexión: se deciden con el estado que tenía la farmacia
  // cuando ocurrieron; marcar un aviso como revisado termina algo pendiente (SISTEMA-63).
  `OFFLINE_SYNC POST ${sales}/offline`,
  // Venta sin conexión de otro usuario de la PC (SISTEMA-66).
  `OFFLINE_SYNC POST ${sales}/offline/firmada`,
  // Caja sin conexión (SISTEMA-67).
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/cash/offline`,
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/cash/offline/firmada`,
  // Compras sin conexión (SISTEMA-69).
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/purchases/offline`,
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/purchases/offline/firmada`,
  // Cuenta corriente y alta de clientes sin conexión (SISTEMA-70).
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/customer-accounts/offline`,
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/customer-accounts/offline/firmada`,
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/customers/offline`,
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/customers/offline/firmada`,
  // Transferencias sin conexión (SISTEMA-71).
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/transfers/offline`,
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/transfers/offline/firmada`,
  // Proveedores y cuentas por pagar sin conexión (SISTEMA-73).
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/suppliers/offline`,
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/suppliers/offline/firmada`,
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/supplier-payables/offline`,
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/supplier-payables/offline/firmada`,
  // Productos e inventario sin conexión (SISTEMA-79): se deciden con la hora real.
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/catalog/offline`,
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/catalog/offline/firmada`,
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/inventory/offline`,
  `OFFLINE_SYNC POST organizations/:organizationId/branches/:branchId/inventory/offline/firmada`,
  // Cobros de Mercado Pago ya empezados (SISTEMA-136): no dejar plata del
  // cliente sin resolver.
  `READ_ONLY POST organizations/:organizationId/branches/:branchId/mercado-pago/cobros/:cobroId/cancelar`,
  `READ_ONLY POST organizations/:organizationId/branches/:branchId/mercado-pago/cobros/:cobroId/registrar`,
  `READ_ONLY POST organizations/:organizationId/branches/:branchId/mercado-pago/cobros/:cobroId/devolver`,
  `READ_ONLY POST organizations/:organizationId/branches/:branchId/mercado-pago/devoluciones/:devolucionId/reintentar`,
  `READ_ONLY POST ${sales}/offline-issues/:issueId/resolve`,
  `READ_ONLY POST organizations/:organizationId/branches/:branchId/printing/jobs/:id/retry`,
  `READ_ONLY POST organizations/:organizationId/branches/:branchId/transfers/:id/receive`,
  // Cancelar devuelve al stock lo que quedó en camino (SISTEMA-203).
  `READ_ONLY POST organizations/:organizationId/branches/:branchId/transfers/:id/cancel`,
  `READ_ONLY POST organizations/:organizationId/catalog/default-categories`,
  `READ_ONLY POST organizations/:organizationId/catalog/price-lists/:priceListId/preview`,
  // Reconocer renglones de una factura (SISTEMA-177): sólo busca, no guarda.
  `READ_ONLY POST organizations/:organizationId/catalog/products/reconocer`,
  // Vista previa del ajuste masivo (SISTEMA-175): sólo calcula, no guarda.
  `READ_ONLY POST organizations/:organizationId/catalog/price-lists/:priceListId/ajuste/vista-previa`,
  `READ_ONLY POST organizations/:organizationId/fiscal-testing/trials/:id/reconcile`,
  // Un comprobante que quedó en revisión (SISTEMA-207): termina algo pendiente.
  `READ_ONLY POST organizations/:organizationId/comprobantes/:documentId/revisar`,
];

describe("rutas frente al corte", () => {
  let all: Route[] = [];

  beforeAll(async () => {
    all = await routes();
  });

  it("encuentra los controllers", () => {
    expect(all.length).toBeGreaterThan(150);
  });

  it("toda ruta es de una farmacia o está en la lista de rutas globales", () => {
    const unclassified = all
      .filter(
        ({ path }) =>
          !path.startsWith("organizations/:organizationId") &&
          !GLOBAL_PREFIXES.some((prefix) => path.startsWith(prefix)),
      )
      .map(({ method, path }) => `${method} ${path}`);

    expect(unclassified).toEqual([]);
  });

  it("las excepciones al corte son exactamente las decididas", () => {
    expect(
      all
        .filter(({ rule }) => rule)
        .map(({ rule, method, path }) => `${rule} ${method} ${path}`)
        .sort(),
    ).toEqual([...EXCEPTIONS].sort());
  });

  it("lo que conserva el dueño bloqueado son solo lecturas", () => {
    expect(
      all.filter(
        ({ rule, method }) => rule === "OWNER_WHEN_BLOCKED" && method !== "GET",
      ),
    ).toEqual([]);
  });

  it("marcar una lectura para solo lectura no hace falta: ya pasa", () => {
    expect(
      all.filter(
        ({ rule, method }) => rule === "READ_ONLY" && method === "GET",
      ),
    ).toEqual([]);
  });
});
