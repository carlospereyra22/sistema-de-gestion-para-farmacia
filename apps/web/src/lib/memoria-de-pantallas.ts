import { createContext, useContext, useMemo } from "react";
import type {
  CatalogOptions,
  CustomerAccount,
  Party,
  PriceList,
  RoleListItem,
  UserCreateOptions,
  UserListItem,
  Transfer,
} from "./api";
import type { InicioProductos } from "./pagina-productos";
import type { ResumenTesoreria, Asiento, Pagina } from "../finanzas/api";
import type { InicioPagar } from "../supplier-payables/api";
import type { InicioInventario } from "./pagina-inventario";
import type { SaleCatalogRow } from "../sale-catalog-table";
import type { InicioOfertas } from "./listado-ofertas";
import type { InicioCompras } from "../purchases-workspace";

/** Sólo datos de presentación del contexto activo. Las pantallas revalidan
 * al entrar y conservan como máximo una consulta por apartado. */
export type MemoriaDePantallas = {
  inicio?: import("./inicio-api").ResumenDeInicio;
  inventario: InicioInventario;
  compras: InicioCompras;
  ofertas: InicioOfertas;
  opciones?: CatalogOptions;
  distribucion?: import("./api").DistributionDocument[];
  encabezado?: import("./api").TicketHeaderSettings;
  caja?: {
    gestion: import("./api").CashManagement;
    reglas: import("./api").CashSettings;
  };
  cobros?: import("./api").CashPendingCollection[];
  suscripcion?: import("./subscription-status").SubscriptionStatus;
  mensajes?: import("./mensajes-api").ChatEnBandeja[];
  preventa?: import("./preventa-api").ContextoPreventa;
  pedidosPreventa?: {
    clave: string;
    datos: import("./preventa-api").ListaPedidos;
  };
  pedidos?: {
    clave: string;
    datos: import("./pedidos-api").ListaPedidosUnificados;
  };
  /** Lo último de cada consulta con `useRecordado` (SISTEMA-194). */
  vistas?: Map<string, unknown>;
  /** Lo último de cada pestaña de Reportes y sus filtros (SISTEMA-194). */
  pestanasDeReporte?: Map<string, object>;
  resumenReporte?: {
    clave: string;
    datos: Awaited<
      ReturnType<typeof import("./reports-api").getReportOverview>
    >;
  };
  cuentas?: CustomerAccount[];
  vencimientos?: import("./account-due-dates").AccountDueDates;
  clientes?: Party[];
  listasClientes?: PriceList[];
  proveedores?: Party[];
  reportes?: Awaited<
    ReturnType<typeof import("./reports-api").getReportFilterOptions>
  >;
  pendientes?: import("../finanzas/api").PeriodoPendiente[];
  mostrador?: {
    productos: import("./api").CatalogProduct[];
    lotes: import("./api").StockLot[];
  };
  ventas?: { clave: string; filas: SaleCatalogRow[] };
  productos: InicioProductos;
  tesoreria?: ResumenTesoreria;
  diario?: Pagina<Asiento, "asientos">;
  transferencias?: Transfer[];
  administracion?: {
    usuarios: UserListItem[];
    roles: RoleListItem[];
    opciones: UserCreateOptions;
  };
  pagar: InicioPagar;
};
export const Contexto = createContext<MemoriaDePantallas | null>(null);
export const useMemoriaDePantallas = () => useContext(Contexto);

export function useNuevaMemoria(
  token: string | undefined | null,
  usuario: string,
  empresa: string | undefined | null,
  sucursal: string,
  permisos: readonly string[],
) {
  const clave = JSON.stringify(permisos);
  return useMemo<MemoriaDePantallas>(
    () => ({
      inventario: {},
      compras: {},
      ofertas: {},
      pagar: { pagina: {}, opciones: {} },
      productos: { pagina: {}, metricas: {} },
    }),
    // Los cambios de alcance descartan la memoria anterior.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [token, usuario, empresa, sucursal, clave],
  );
}
