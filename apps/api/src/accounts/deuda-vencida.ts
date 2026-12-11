/**
 * Deuda vencida de un cliente (SISTEMA-137, de DRO-48 de la droguería): lo
 * que queda por pagar de cada venta a cuenta corriente cuyo vencimiento ya
 * pasó. Es la misma cuenta que Cuentas corrientes → Vencimientos: una venta
 * vence el día de su vencimiento y está atrasada desde el día siguiente.
 *
 * Si el cliente no tiene «Permitir seguir comprando con deuda vencida», una
 * venta nueva a cuenta corriente se frena mientras haya deuda vencida.
 */
export type DeudaVencida = { vencidoMinor: bigint; ventas: number };

export function deudaVencida(
  items: readonly { saleId: string; pendingMinor: string }[],
  ventas: readonly { id: string; accountDueDate: Date | null }[],
  /** Hoy en Argentina, AAAA-MM-DD. */
  hoy: string,
): DeudaVencida {
  const pendiente = new Map<string, bigint>();
  for (const item of items)
    pendiente.set(
      item.saleId,
      (pendiente.get(item.saleId) ?? 0n) + BigInt(item.pendingMinor),
    );
  let vencidoMinor = 0n;
  let cuantas = 0;
  for (const venta of ventas) {
    const saldo = pendiente.get(venta.id) ?? 0n;
    if (!venta.accountDueDate || saldo <= 0n) continue;
    if (venta.accountDueDate.toISOString().slice(0, 10) >= hoy) continue;
    vencidoMinor += saldo;
    cuantas += 1;
  }
  return { vencidoMinor, ventas: cuantas };
}

function pesos(minor: bigint) {
  const entero = minor / 100n;
  const centavos = (minor % 100n).toString().padStart(2, "0");
  return `$ ${entero.toLocaleString("es-AR")},${centavos}`;
}

const cuantas = (ventas: number) =>
  ventas === 1
    ? "1 compra a cuenta vencida"
    : `${ventas} compras a cuenta vencidas`;

/** El aviso para quien vende o entrega en la gestión. */
export function avisoDeDeudaVencida(cliente: string, deuda: DeudaVencida) {
  return `${cliente} tiene ${pesos(deuda.vencidoMinor)} de deuda vencida (${cuantas(deuda.ventas)}) y no tiene permitido seguir comprando a cuenta con deuda. Cobrale primero o usá otro medio de pago; para dejarlo comprar igual, activá «Permitir seguir comprando con deuda vencida» en Cuentas corrientes → Configurar crédito.`;
}

/** El aviso para el cliente que pide desde el catálogo online. */
export function avisoDeDeudaVencidaAlPortal(deuda: DeudaVencida) {
  return `Tenés ${pesos(deuda.vencidoMinor)} de deuda vencida (${cuantas(deuda.ventas)}). Para comprar a cuenta corriente primero tenés que pagarla: la ves en Mi cuenta. Podés elegir efectivo o transferencia, o comunicarte con la farmacia.`;
}
