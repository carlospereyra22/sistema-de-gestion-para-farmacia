// Vencimiento de un lote por mes y año (SISTEMA-163): los medicamentos vencen
// "05/2027", sin día. Se guarda el último día de ese mes ("2027-05-31"), el
// mismo texto "AAAA-MM-DD" de siempre, así el resto del sistema no cambia.

export type MesAnio = { anio: number; mes: number };

export const MESES_CORTOS = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

const dosDigitos = (numero: number) => String(numero).padStart(2, "0");

/** "2027-05-31" para mayo de 2027. */
export function ultimoDiaDelMes({ anio, mes }: MesAnio): string {
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return `${anio}-${dosDigitos(mes)}-${dosDigitos(ultimo)}`;
}

/** El mes y año de un "AAAA-MM-DD" (o de una fecha con hora), o null. */
export function mesAnioDe(valor: string | null | undefined): MesAnio | null {
  const partes = /^(\d{4})-(\d{2})/.exec(valor ?? "");
  if (!partes) return null;
  const mes = Number(partes[2]);
  return mes >= 1 && mes <= 12 ? { anio: Number(partes[1]), mes } : null;
}

/** "05/2027", o "" sin vencimiento. */
export function textoMesAnio(valor: string | null | undefined): string {
  const mesAnio = mesAnioDe(valor);
  return mesAnio ? `${dosDigitos(mesAnio.mes)}/${mesAnio.anio}` : "";
}

/**
 * Lo que se va tipeando, ordenado: el mes con dos cifras y la barra.
 * "0527" → "05/27", "2/2027" → "02/2027", "5" → "05", "13" → "01/3".
 */
export function formatearMesAnio(texto: string): string {
  const separado = /^\s*(\d*)\s*[/\-. ]\s*(.*)$/.exec(texto);
  let mes: string;
  let anio: string;
  if (separado) {
    // Con barra: lo de antes es el mes ("2/" es febrero).
    mes = separado[1]!.slice(-2);
    anio = separado[2]!.replace(/\D/g, "");
    if (mes.length === 1) mes = `0${mes}`;
    if (!mes) return "";
  } else {
    const digitos = texto.replace(/\D/g, "");
    // Un mes que no puede empezar así va con un cero adelante: "5" es mayo y
    // "13" es enero del 3...; "1" espera la segunda cifra.
    const conCero =
      digitos && (Number(digitos[0]) > 1 || Number(digitos.slice(0, 2)) > 12)
        ? `0${digitos}`
        : digitos;
    if (conCero.length < 2) return conCero;
    mes = conCero.slice(0, 2);
    anio = conCero.slice(2);
    if (!anio) return mes;
  }
  return `${mes}/${anio.slice(0, 4)}`;
}

/**
 * El mes y año escrito: "05/27", "0527", "5/2027" o "05/2027". El año de dos
 * cifras es del 2000. null si está incompleto o el mes no existe.
 */
export function leerMesAnio(texto: string): MesAnio | null {
  const partes = /^\s*(\d{1,2})\s*[/\-. ]?\s*(\d{2}|\d{4})\s*$/.exec(texto);
  if (!partes) return null;
  const mes = Number(partes[1]);
  const anio =
    partes[2]!.length === 2 ? 2000 + Number(partes[2]) : Number(partes[2]);
  if (mes < 1 || mes > 12 || anio < 2000 || anio > 2099) return null;
  return { anio, mes };
}

/** El mes que sigue o el anterior. */
export function sumarMesesA({ anio, mes }: MesAnio, meses: number): MesAnio {
  const total = anio * 12 + (mes - 1) + meses;
  return { anio: Math.floor(total / 12), mes: (total % 12) + 1 };
}
