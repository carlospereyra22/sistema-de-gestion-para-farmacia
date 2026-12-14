/**
 * Red de seguridad para las respuestas JSON (SISTEMA-155): un `BigInt` que
 * llegue a una respuesta sale como texto, igual que los importes que ya
 * convierte cada endpoint con `.toString()`. Sin esto, `JSON.stringify` tira
 * "Do not know how to serialize a BigInt" y la pantalla entera da error 500
 * (pasó con el historial de inventario en preprod).
 *
 * No reemplaza el cuidado de cada endpoint: los costos se siguen ocultando
 * según el permiso donde corresponde.
 */
export function bigintComoTexto(_clave: string, valor: unknown): unknown {
  return typeof valor === "bigint" ? valor.toString() : valor;
}
