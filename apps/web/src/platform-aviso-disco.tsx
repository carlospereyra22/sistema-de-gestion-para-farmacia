import { HardDrive, MemoryStick, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";

import {
  avisoDeDisco,
  avisoDeMemoria,
  type AvisoDelServidor,
} from "./lib/aviso-disco";
import { getPlatformDisco, type PlatformDisco } from "./lib/platform-api";

/** Franjas del panel cuando el disco o la memoria del servidor pasan el 80 %. */
export function AvisoDisco({ disco }: { disco: PlatformDisco | undefined }) {
  const avisos = [
    { aviso: avisoDeDisco(disco), Icono: HardDrive },
    { aviso: avisoDeMemoria(disco), Icono: MemoryStick },
  ];
  return avisos.map(
    ({ aviso, Icono }) =>
      aviso && <Franja key={aviso.titulo} aviso={aviso} Icono={Icono} />,
  );
}

function Franja({
  aviso,
  Icono,
}: {
  aviso: AvisoDelServidor;
  Icono: LucideIcon;
}) {
  return (
    <div
      role="alert"
      className={`mb-4 flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${aviso.critico ? "border-rose-200 bg-rose-50 text-rose-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}
    >
      <Icono size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-semibold">{aviso.titulo}</p>
        <p className="mt-0.5">{aviso.detalle}</p>
      </div>
    </div>
  );
}

/** Consulta el disco una vez al abrir el panel. Si falla, no muestra nada. */
export function PlatformAvisoDisco({ token }: { token: string }) {
  const [disco, setDisco] = useState<PlatformDisco>();
  useEffect(() => {
    let activo = true;
    getPlatformDisco(token)
      .then((valor) => {
        if (activo) setDisco(valor);
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [token]);
  return <AvisoDisco disco={disco} />;
}
