// Permisos en cascada (SISTEMA-163): marcar uno marca lo que necesita para
// funcionar y sacarlo saca lo que dependía de él. Así un rol no queda a medias
// (con Compras pero sin ver productos, y cada pantalla diciendo "no tenés
// permiso"). La API sigue controlando cada permiso por separado.

/** Lo que necesita cada permiso, sin contar lo que a su vez necesitan esos. */
export const NECESITA: Readonly<Record<string, readonly string[]>> = {
  SALE_MANAGE: ["SALE_READ", "CATALOG_READ", "CASH_READ"],
  SALE_DISCOUNT: ["SALE_MANAGE"],
  SALE_PRICE_OVERRIDE: ["SALE_MANAGE"],
  SALE_MANUAL_ITEM: ["SALE_MANAGE"],
  SALE_ACCOUNT: ["SALE_MANAGE", "ACCOUNT_READ"],
  SALE_CANCEL: ["SALE_READ"],
  SALE_RETURN: ["SALE_READ"],
  CASH_MANAGE: ["CASH_READ"],
  CASH_MOVEMENT: ["CASH_MANAGE"],
  CASH_CONFIGURE: ["CASH_READ"],
  CATALOG_MANAGE: ["CATALOG_READ"],
  CATALOG_PRICE: ["CATALOG_READ"],
  COST_READ: ["CATALOG_READ"],
  OFFER_READ: ["CATALOG_READ"],
  OFFER_MANAGE: ["OFFER_READ"],
  INVENTORY_READ: ["CATALOG_READ"],
  INVENTORY_MANAGE: ["INVENTORY_READ"],
  INVENTORY_ADJUST: ["INVENTORY_READ"],
  PURCHASE_READ: ["CATALOG_READ", "PARTY_READ"],
  PURCHASE_MANAGE: ["PURCHASE_READ"],
  // Recibir no pide "Ver compras y sus costos": quien recibe puede no verlos.
  PURCHASE_RECEIVE: ["INVENTORY_READ", "PARTY_READ"],
  REPORT_PROFIT_READ: ["REPORT_READ"],
  REPORT_EXPORT: ["REPORT_READ"],
  PARTY_MANAGE: ["PARTY_READ"],
  SUPPLIER_MANAGE: ["PARTY_READ"],
  ACCOUNT_READ: ["PARTY_READ"],
  ACCOUNT_COLLECT: ["ACCOUNT_READ", "CASH_READ"],
  ACCOUNT_MANAGE: ["ACCOUNT_READ"],
  PAYABLE_READ: ["PARTY_READ"],
  PAYABLE_MANAGE: ["PAYABLE_READ"],
  PAYABLE_PAY: ["PAYABLE_READ"],
  POINTS_MANAGE: ["PARTY_READ"],
  TREASURY_MANAGE: ["TREASURY_READ"],
  ACCOUNTING_MANAGE: ["ACCOUNTING_READ"],
  USER_MANAGE: ["USER_READ", "ROLE_READ"],
  ROLE_MANAGE: ["ROLE_READ"],
  ORGANIZATION_MANAGE: ["ORGANIZATION_READ"],
  // Se configuran dentro de Organización: solos no abrían nada (SISTEMA-216).
  FISCAL_MANAGE: ["ORGANIZATION_READ"],
  MERCADO_PAGO_MANAGE: ["ORGANIZATION_READ"],
  // Configurarlo usa productos, ofertas y clientes (SISTEMA-216).
  CATALOGO_ONLINE_MANAGE: ["OFFER_READ", "PARTY_READ"],
};

/** El permiso y todo lo que necesita, también lo indirecto. */
function conLoQueNecesita(codigo: string): Set<string> {
  const todos = new Set<string>();
  const pendientes = [codigo];
  while (pendientes.length) {
    const actual = pendientes.pop()!;
    if (todos.has(actual)) continue;
    todos.add(actual);
    pendientes.push(...(NECESITA[actual] ?? []));
  }
  return todos;
}

/** El permiso y todo lo que depende de él, también lo indirecto. */
function conLoQueDepende(codigo: string): Set<string> {
  const todos = new Set<string>([codigo]);
  let creció = true;
  while (creció) {
    creció = false;
    for (const [permiso, necesita] of Object.entries(NECESITA))
      if (!todos.has(permiso) && necesita.some((n) => todos.has(n))) {
        todos.add(permiso);
        creció = true;
      }
  }
  return todos;
}

export type CambioDePermiso = {
  codigos: string[];
  /** Lo que se marcó solo porque el elegido lo necesita. */
  agregados: string[];
  /** Lo que se sacó solo porque dependía del que se sacó. */
  quitados: string[];
};

/** Marca o saca un permiso con lo que lo acompaña. */
export function cambiarPermiso(
  actuales: readonly string[],
  codigo: string,
  activo: boolean,
): CambioDePermiso {
  const antes = new Set(actuales);
  if (activo) {
    const agregados = [...conLoQueNecesita(codigo)].filter(
      (c) => c !== codigo && !antes.has(c),
    );
    return {
      codigos: [...new Set([...actuales, codigo, ...agregados])],
      agregados,
      quitados: [],
    };
  }
  const salen = conLoQueDepende(codigo);
  return {
    codigos: actuales.filter((c) => !salen.has(c)),
    agregados: [],
    quitados: [...salen].filter((c) => c !== codigo && antes.has(c)),
  };
}

/** "También se marcó: Ver ventas e historial y Ver caja." */
export function textoDeLaCascada(
  cambio: Pick<CambioDePermiso, "agregados" | "quitados">,
  nombre: (codigo: string) => string,
): string {
  const lista = (codigos: string[]) => {
    const nombres = codigos.map(nombre);
    return nombres.length > 1
      ? `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}`
      : (nombres[0] ?? "");
  };
  if (cambio.agregados.length)
    return `También se ${cambio.agregados.length > 1 ? "marcaron" : "marcó"}, porque lo necesita: ${lista(cambio.agregados)}.`;
  if (cambio.quitados.length)
    return `También se ${cambio.quitados.length > 1 ? "sacaron" : "sacó"}, porque dependía de ese: ${lista(cambio.quitados)}.`;
  return "";
}
