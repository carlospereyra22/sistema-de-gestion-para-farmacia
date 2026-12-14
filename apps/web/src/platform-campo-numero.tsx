import { useState } from "react";
import { textoDeNumero } from "./lib/platform-numero";
import { field } from "./supplier-payables/dialog";

/**
 * Número entero chico del panel (días de prueba, descuento, cobros). Guarda lo
 * que se escribe como texto: con un `<input type="number">` atado al número, al
 * borrar quedaba un 0 y escribir 30 mostraba "030" (SISTEMA-152).
 */
export function CampoNumero({
  value,
  max,
  ariaLabel,
  onChange,
}: {
  value: number;
  max: number;
  ariaLabel: string;
  onChange: (valor: number) => void;
}) {
  const [texto, setTexto] = useState(String(value));
  // Si el valor cambia desde afuera (Descartar), se muestra el nuevo.
  const [anterior, setAnterior] = useState(value);
  if (value !== anterior) {
    setAnterior(value);
    if (Number(texto || 0) !== value) setTexto(String(value));
  }
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={texto}
      aria-label={ariaLabel}
      onChange={(event) => {
        const limpio = textoDeNumero(event.target.value, max);
        setTexto(limpio);
        const numero = Number(limpio || 0);
        setAnterior(numero);
        onChange(numero);
      }}
      // Vacío al salir del campo es 0.
      onBlur={() => setTexto(String(value))}
      className={`${field} tabular-nums`}
    />
  );
}
