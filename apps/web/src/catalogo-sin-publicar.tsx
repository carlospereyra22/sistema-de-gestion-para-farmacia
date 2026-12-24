import { useState } from "react";
import { Rocket, Store } from "lucide-react";

import { Boton } from "./boton";
import { useUnaVez } from "./lib/una-vez";

/**
 * Lo que se ve en lugar de la vista previa cuando el catálogo no está
 * publicado. Si «Catálogo publicado» quedó prendido sin guardar (por ejemplo,
 * porque el primer intento se rechazó por falta de una forma de pago), lo dice
 * y deja guardarlo desde acá: antes la pantalla mostraba el interruptor
 * prendido y el editor decía que no estaba publicado (SISTEMA-198).
 */
export function CatalogoSinPublicar({
  faltaGuardar,
  onGuardar,
}: {
  /** El interruptor está prendido, pero todavía no se guardó. */
  faltaGuardar: boolean;
  /** Guarda la configuración; devuelve el error, o null si quedó guardada. */
  onGuardar: () => Promise<string | null>;
}) {
  const [error, setError] = useState("");
  const { enviando: guardando, unaVez } = useUnaVez();
  const guardar = () =>
    unaVez(async () => {
      setError("");
      setError((await onGuardar()) ?? "");
    });
  return (
    <div className="flex max-w-md flex-col items-center gap-2 self-center rounded-2xl bg-white px-8 py-7 text-center shadow-sm ring-1 ring-slate-200">
      <span className="grid size-12 place-items-center rounded-2xl bg-marca-970 text-marca-535">
        <Store size={24} aria-hidden />
      </span>
      <p className="text-base font-semibold text-slate-800">
        {faltaGuardar
          ? "Falta guardar para publicar tu catálogo"
          : "Tu catálogo todavía no está publicado"}
      </p>
      <p className="text-sm leading-6 text-slate-600">
        {faltaGuardar
          ? "Prendiste «Catálogo publicado», pero ese cambio no se guardó. Guardalo y lo ves acá."
          : "Podés armar el diseño igual: se guarda solo. Para verlo acá, prendé «Catálogo publicado» en Configuración → General y guardá."}
      </p>
      {error ? (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {faltaGuardar ? (
        <Boton
          variante="primario"
          icono={<Rocket size={15} />}
          disabled={guardando}
          onClick={() => void guardar()}
        >
          {guardando ? "Guardando…" : "Guardar y publicar el catálogo"}
        </Boton>
      ) : null}
    </div>
  );
}
