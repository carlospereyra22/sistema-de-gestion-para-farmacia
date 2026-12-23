import { RefreshCw } from "lucide-react";

import { Boton } from "./boton";

/**
 * La consulta falló y no hay nada anterior para mostrar (SISTEMA-194). Va en
 * lugar de «No hay…»: sin respuesta del servidor no se sabe si está vacío. El
 * motivo lo da el aviso de error de cada pantalla, o `motivo` si no tiene.
 */
export function SinRespuesta({
  motivo = "No se pudo traer la información.",
  onReintentar,
}: {
  motivo?: string;
  onReintentar?: () => void;
}) {
  return (
    <span
      role="status"
      className="inline-flex flex-col items-center gap-3 text-sm text-slate-500"
    >
      {motivo}
      {onReintentar ? (
        <Boton
          variante="suave"
          icono={<RefreshCw size={15} />}
          onClick={onReintentar}
        >
          Reintentar
        </Boton>
      ) : null}
    </span>
  );
}
