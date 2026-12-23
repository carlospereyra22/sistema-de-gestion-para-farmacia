import { useEffect, useState } from "react";
import { Landmark } from "lucide-react";
import { Boton } from "../boton";
import { useRecordado } from "../lib/recordado";
import { obtenerAvisoFiscal, type NivelMonotributo } from "./api";
import { Aviso } from "./piezas";

/**
 * Aviso del monotributo arriba de Inicio, Ventas y Contabilidad (SISTEMA-151):
 * cuando lo facturado o vendido en 12 meses se acerca al tope de la categoría,
 * lo pasa o llega a la exclusión. Se cierra por sesión del navegador.
 */

const CLAVE = "aviso-fiscal-cerrado";

export function AvisoFiscal({
  token,
  organizationId,
  permissionCodes,
  enLinea,
  onVer,
}: {
  token: string;
  organizationId: string;
  permissionCodes: readonly string[];
  enLinea: boolean;
  onVer?: () => void;
}) {
  // Recordado: al volver a Inicio ya está puesto y no empuja la pantalla.
  const [aviso, setAviso] = useRecordado<{
    nivel: NivelMonotributo;
    mensaje: string;
  } | null>("aviso-fiscal");
  const [cerrado, setCerrado] = useState(
    () => sessionStorage.getItem(CLAVE) === organizationId,
  );
  const puedeVer =
    permissionCodes.includes("ACCOUNTING_READ") ||
    permissionCodes.includes("ACCOUNTING_MANAGE");
  useEffect(() => {
    if (!puedeVer || !enLinea || !token || !organizationId) return;
    let vigente = true;
    obtenerAvisoFiscal({ token, organizationId })
      .then((datos) => {
        if (!vigente) return;
        setAviso(
          datos.nivel !== "OK" && datos.mensaje
            ? { nivel: datos.nivel, mensaje: datos.mensaje }
            : null,
        );
      })
      // Un aviso que no se pudo consultar no debe molestar al vender: queda el
      // que estaba, si había.
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [puedeVer, enLinea, token, organizationId, setAviso]);
  if (!aviso || cerrado) return null;
  return (
    <div className="mb-3">
      <Aviso
        tono={aviso.nivel === "ATENCION" ? "atencion" : "error"}
        titulo="Monotributo: cuidado con el tope"
        acciones={
          onVer && (
            <Boton
              variante="suave"
              icono={<Landmark size={14} />}
              onClick={onVer}
            >
              Ver impuestos
            </Boton>
          )
        }
        onCerrar={() => {
          sessionStorage.setItem(CLAVE, organizationId);
          setCerrado(true);
        }}
      >
        {aviso.mensaje}
      </Aviso>
    </div>
  );
}
