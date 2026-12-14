/**
 * Datos obligatorios del empleado (SISTEMA-152). Al editar una cuenta de antes
 * se pide sólo el nombre, para no frenar a quien todavía no los cargó.
 */
export function faltantesDelUsuario(
  datos: {
    documentNumber: string;
    firstName: string;
    lastName: string;
    username: string;
    email: string;
  },
  editando: boolean,
): string | undefined {
  if (!datos.firstName.trim()) return "Escribí el nombre.";
  if (editando) return undefined;
  if (!datos.lastName.trim()) return "Escribí el apellido.";
  if (!datos.documentNumber.trim()) return "Escribí el documento.";
  if (!/^[a-zA-Z0-9._-]{3,40}$/.test(datos.username.trim()))
    return "El usuario va de 3 a 40 letras, números, punto o guion, sin espacios ni arroba.";
  if (!datos.email.trim()) return "Escribí el correo.";
  return undefined;
}
