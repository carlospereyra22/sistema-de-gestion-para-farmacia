/**
 * Para la píldora chica de la tarjeta (SISTEMA-133): "Llevando 12: -10%" pasa a
 * "x12: -10%" y entra en una línea en el celular sin tapar la foto. El
 * detalle completo queda en el precio y en la ficha.
 */
export function cortaParaTarjeta(corta: string): string {
  const porCantidad = /^Llevando (\d+): (.+)$/.exec(corta);
  return porCantidad ? `x${porCantidad[1]}: ${porCantidad[2]}` : corta;
}
