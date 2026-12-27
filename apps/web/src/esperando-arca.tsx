import { LoaderCircle } from "lucide-react";

/**
 * ARCA puede tardar bastante en contestar (SISTEMA-207): la pantalla lo dice en
 * lugar de quedar con el botón apagado. Si contesta enseguida no se ve.
 */
export const EsperandoArca = () => (
  <p
    role="status"
    className="aparece-si-tarda flex items-center gap-2 text-sm text-slate-500"
  >
    <LoaderCircle
      size={16}
      aria-hidden="true"
      className="gira-si-tarda shrink-0 text-teal-700"
    />
    Preguntándole a ARCA. Puede tardar un minuto…
  </p>
);
