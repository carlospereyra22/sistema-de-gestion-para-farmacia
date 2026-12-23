/** Un período con el día en que se eligió. */
export type PeriodoElegido = { desde: string; hasta: string; dia: string };

const EN_MS = 86_400_000;
const aMediodia = (dia: string) => Date.parse(`${dia}T12:00:00Z`);

/**
 * Un período que terminaba «hoy» sigue terminando hoy (SISTEMA-194). La PC del
 * mostrador queda abierta de un día para el otro: con las fechas fijas del día
 * en que se entró, los pedidos nuevos no aparecían en «Todos». Uno elegido del
 * pasado, o sin fecha de fin, queda como está.
 */
export function periodoAlDia<T extends PeriodoElegido>(
  filtro: T,
  hoy: string,
): T {
  if (filtro.dia === hoy || filtro.hasta !== filtro.dia) return filtro;
  const pasaron = aMediodia(hoy) - aMediodia(filtro.dia);
  return {
    ...filtro,
    dia: hoy,
    hasta: hoy,
    desde: filtro.desde
      ? new Date(aMediodia(filtro.desde) + Math.round(pasaron / EN_MS) * EN_MS)
          .toISOString()
          .slice(0, 10)
      : "",
  };
}
