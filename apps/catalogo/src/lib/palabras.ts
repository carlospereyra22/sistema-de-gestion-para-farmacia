/**
 * Palabras según el rubro (SISTEMA-178). La página es de una sola empresa: lo
 * que dice la portada vale para todo. En un negocio sin medicamentos el
 * laboratorio de un producto es su marca y nadie busca por droga.
 */
let medicamentos = true;

export function fijarRubro(conMedicamentos: boolean) {
  medicamentos = conMedicamentos;
}

export const conMedicamentos = () => medicamentos;

export const palabra = (texto: string) =>
  medicamentos
    ? texto
    : texto
        .replace(/\bdroga, /g, "")
        .replace(/\bLaboratorio/g, "Marca")
        .replace(/\blaboratorio/g, "marca");
