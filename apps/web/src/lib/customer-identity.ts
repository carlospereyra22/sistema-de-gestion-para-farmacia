export type CustomerIdentity = {
  id: string;
  name: string;
  active?: boolean;
  document?: string | null;
  billingTaxId?: string | null;
  billingPhone?: string | null;
};
export const normalizedCustomerName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("es-AR");
export const customerIdentityDetail = (customer: CustomerIdentity) =>
  [customer.billingTaxId || customer.document, customer.billingPhone]
    .filter(Boolean)
    .join(" · ");
/** CUIT/DNI comparable, igual que el servidor: sin espacios, puntos ni guiones. */
export const normalizedCustomerDocument = (value?: string | null) =>
  (value ?? "").replace(/[\s.-]/g, "").toUpperCase();
/** Clientes (también eliminados) que ya tienen ese CUIT/DNI. */
export const matchingCustomerDocuments = (
  customers: CustomerIdentity[],
  document: string | null | undefined,
  excludeId?: string,
) => {
  const key = normalizedCustomerDocument(document);
  return key
    ? customers.filter(
        (customer) =>
          customer.id !== excludeId &&
          [customer.document, customer.billingTaxId].some(
            (value) => normalizedCustomerDocument(value) === key,
          ),
      )
    : [];
};
/**
 * Nombres (normalizados) que comparten dos o más clientes, en una sola pasada
 * (SISTEMA-180). Para marcar "Ficha …" en una lista no hay que comparar cada
 * cliente contra todos: con 3.000 clientes eso trababa Ventas 30 segundos.
 */
export const nombresRepetidos = (customers: readonly CustomerIdentity[]) => {
  const vistos = new Set<string>();
  const repetidos = new Set<string>();
  for (const customer of customers) {
    const nombre = normalizedCustomerName(customer.name);
    if (!nombre) continue;
    if (vistos.has(nombre)) repetidos.add(nombre);
    else vistos.add(nombre);
  }
  return repetidos;
};
export const matchingCustomerNames = (
  customers: CustomerIdentity[],
  name: string,
  excludeId?: string,
) => {
  const normalized = normalizedCustomerName(name);
  return normalized
    ? customers.filter(
        (customer) =>
          customer.id !== excludeId &&
          normalizedCustomerName(customer.name) === normalized,
      )
    : [];
};
