// La ruedita del mouse sobre un campo numérico con foco cambia el número
// (SISTEMA-161): al bajar hasta «Guardar» un margen de 2050 % se guardó como
// 2080 %. Al girar la rueda sobre el campo con foco se le saca el foco: la
// página se desplaza y el número queda como se escribió.

type Objetivo = { tagName?: string; type?: string; blur?: () => void };

/** Si la rueda gira sobre el campo numérico que tiene el foco, lo suelta. */
export function soltarNumeroConRueda(
  objetivo: Objetivo | null,
  activo: Objetivo | null,
) {
  if (
    objetivo &&
    objetivo === activo &&
    objetivo.tagName === "INPUT" &&
    objetivo.type === "number"
  )
    objetivo.blur?.();
}

export function protegerNumerosDeLaRueda(documento: Document) {
  documento.addEventListener(
    "wheel",
    (evento) =>
      soltarNumeroConRueda(
        evento.target as Objetivo | null,
        documento.activeElement as Objetivo | null,
      ),
    { passive: true, capture: true },
  );
}
