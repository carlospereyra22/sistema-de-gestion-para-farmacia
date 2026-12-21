import type { Party } from "./api";

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// Texto de búsqueda de cada cliente, armado una vez mientras el cliente no
// cambie (SISTEMA-180): antes se normalizaban todos en cada dibujo, aunque no
// se estuviera buscando nada.
const textos = new WeakMap<Party, string>();
function textoDe(c: Party) {
  let texto = textos.get(c);
  if (texto === undefined) {
    texto = normalize(
      [
        c.name,
        c.document,
        c.billingTaxId,
        c.billingEmail,
        c.billingPhone,
        c.id.slice(0, 8),
      ].join(" "),
    );
    textos.set(c, texto);
  }
  return texto;
}

export function filterCustomers(
  items: Party[],
  query: string,
  listId: string,
  archived: boolean,
  generalId?: string,
) {
  const needle = normalize(query.trim());
  return items.filter(
    (c) =>
      (c.active || archived) &&
      (listId === "all" ||
        (listId === "general"
          ? !c.priceListId || c.priceListId === generalId
          : c.priceListId === listId)) &&
      (!needle || textoDe(c).includes(needle)),
  );
}
