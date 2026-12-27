import { useRef } from "react";
import { FolderOpen } from "lucide-react";
import { Boton } from "./boton";

/** Elegir un archivo con un botón del sistema, y ver cuál quedó elegido. */
export function CampoDeArchivo({
  etiqueta,
  acepta,
  elegido,
  disabled,
  onElegir,
}: {
  etiqueta: string;
  /** Extensiones, como ".crt,.pem". */
  acepta: string;
  /** Nombre del que ya eligió. */
  elegido: string | undefined;
  disabled: boolean;
  onElegir: (archivo: File) => void;
}) {
  const campo = useRef<HTMLInputElement>(null);
  return (
    <div className="text-sm">
      <p className="font-medium text-slate-700">{etiqueta}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2">
        <input
          ref={campo}
          type="file"
          accept={acepta}
          aria-label={etiqueta}
          disabled={disabled}
          className="sr-only"
          tabIndex={-1}
          onChange={(evento) => {
            const [archivo] = evento.target.files ?? [];
            // Permite volver a elegir el mismo, si se corrigió en el disco.
            evento.target.value = "";
            if (archivo) onElegir(archivo);
          }}
        />
        <Boton
          icono={<FolderOpen size={15} />}
          disabled={disabled}
          onClick={() => campo.current?.click()}
        >
          {elegido ? "Cambiar archivo" : "Elegir archivo"}
        </Boton>
        <span className="min-w-0 break-all text-slate-600">
          {elegido ?? "Todavía no elegiste ninguno."}
        </span>
      </div>
    </div>
  );
}
