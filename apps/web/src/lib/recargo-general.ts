/**
 * Aumento general de una venta (SISTEMA-184). El ticket no lo informa, así que
 * va adentro del precio de cada producto: se reparte según lo que pesa cada
 * renglón y se devuelve cuánto sube cada unidad, en centavos enteros. Si las
 * cantidades no dejan llegar justo, queda por debajo en unos centavos.
 */
export function repartirRecargo(
  renglones: readonly { netoMinor: number; cantidad: number }[],
  recargoMinor: number,
): number[] {
  if (
    !Number.isSafeInteger(recargoMinor) ||
    recargoMinor <= 0 ||
    !renglones.length
  )
    return renglones.map(() => 0);
  const suma = (pesos: readonly number[]) =>
    pesos.reduce((total, peso) => total + BigInt(peso), 0n);
  let pesos = renglones.map((r) => Math.max(0, r.netoMinor));
  // Todo quedó en cero (una oferta del 100 %): se reparte por unidades.
  if (suma(pesos) === 0n) pesos = renglones.map((r) => r.cantidad);
  const total = suma(pesos);
  const porUnidad = renglones.map((r, i) =>
    Number(
      (BigInt(recargoMinor) * BigInt(pesos[i]!)) / total / BigInt(r.cantidad),
    ),
  );
  let resto =
    recargoMinor -
    renglones.reduce((s, r, i) => s + porUnidad[i]! * r.cantidad, 0);
  // Los centavos que sobran, de la cantidad más grande a la más chica: con un
  // producto de una sola unidad el total queda exacto.
  const orden = renglones
    .map((_, i) => i)
    .filter((i) => pesos[i]! > 0)
    .sort((a, b) => renglones[b]!.cantidad - renglones[a]!.cantidad);
  for (const i of orden) {
    const suma = Math.floor(resto / renglones[i]!.cantidad);
    porUnidad[i]! += suma;
    resto -= suma * renglones[i]!.cantidad;
  }
  return porUnidad;
}
