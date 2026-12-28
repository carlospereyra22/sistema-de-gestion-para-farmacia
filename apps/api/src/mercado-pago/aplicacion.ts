/** La aplicación de Mercado Pago del servidor, o undefined si no está cargada. */
export function aplicacionDeMercadoPago() {
  const id = process.env.MP_APP_ID?.trim();
  const secreto = process.env.MP_CLIENT_SECRET?.trim();
  const vuelta = process.env.MP_REDIRECT_URI?.trim();
  return id && secreto && vuelta ? { id, secreto, vuelta } : undefined;
}

/**
 * Por qué no se puede habilitar Mercado Pago en una empresa, o null. Se
 * habilitaba igual y el cliente veía una pantalla que no andaba (SISTEMA-215).
 */
export function impideHabilitarMercadoPago(
  antes: { mercadoPagoEnabled: boolean },
  pedido: { mercadoPagoEnabled?: boolean },
) {
  if (!pedido.mercadoPagoEnabled || antes.mercadoPagoEnabled) return null;
  return aplicacionDeMercadoPago()
    ? null
    : "Este servidor todavía no tiene cargada la aplicación de Mercado Pago: la empresa vería una pantalla que no anda. Cargala y después habilitalo.";
}
