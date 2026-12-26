import { useState } from "react";
import { Ban, Eye, Glasses, Pencil, Printer } from "lucide-react";
import type { RecetaDeOptica } from "@gestion/contracts";

import { A4PreviewDialog } from "./a4-preview-dialog";
import { Boton } from "./boton";
import { fechaCorta, fechaYHora } from "./lib/finanzas";
import { nombreDeUso } from "./lib/optica";
import { hojaDeReceta } from "./lib/optica-imprimir";
import {
  AnularReceta,
  EditorDeReceta,
  TablaDeGraduacion,
} from "./optica-receta";
import { EditorDeTrabajo } from "./optica-trabajo-editor";
import { PayableDialog } from "./supplier-payables/dialog";
import type { SesionDeOptica } from "./trabajos-workspace";

/** Una receta con todo lo que se puede hacer con ella. */
export function DetalleDeReceta({
  token,
  organizationId,
  branchId,
  empresa,
  veCostos,
  receta: r,
  puedeCambiar,
  onAbrir,
  onCerrar,
  onCambio,
}: Pick<
  SesionDeOptica,
  "token" | "organizationId" | "empresa" | "veCostos" | "onAbrir"
> & {
  /** Sin sucursal elegida no se puede cargar un trabajo. */
  branchId?: string;
  receta: RecetaDeOptica;
  puedeCambiar: boolean;
  onCerrar: () => void;
  onCambio: (mensaje: string) => Promise<void>;
}) {
  const [que, setQue] = useState<"corregir" | "anular" | "trabajo" | "copia">();
  const sesion = { token, organizationId };
  const cerrar = () => setQue(undefined);
  if (que === "corregir")
    return (
      <EditorDeReceta
        {...sesion}
        receta={r}
        onCerrar={cerrar}
        onGuardada={onCambio}
      />
    );
  if (que === "anular")
    return (
      <AnularReceta
        {...sesion}
        receta={r}
        onCerrar={cerrar}
        onGuardada={onCambio}
      />
    );
  if (que === "copia")
    return (
      <A4PreviewDialog
        title={`Receta de ${r.cliente.name}`}
        html={hojaDeReceta(r, empresa)}
        onClose={cerrar}
      />
    );
  if (que === "trabajo" && branchId)
    return (
      <EditorDeTrabajo
        {...sesion}
        branchId={branchId}
        veCostos={veCostos}
        receta={r}
        onCerrar={cerrar}
        onGuardado={async (mensaje, id) => {
          await onCambio(mensaje);
          onAbrir(id);
        }}
      />
    );
  const vigente = puedeCambiar && !r.anulada;
  return (
    <PayableDialog
      title={`Receta de ${r.cliente.name}`}
      icono={<Eye size={20} />}
      onClose={onCerrar}
    >
      <p className="mb-3 text-sm text-slate-600">
        {[
          nombreDeUso(r.uso),
          `del ${fechaCorta(r.fecha)}`,
          r.medico,
          r.matricula ? `Mat. ${r.matricula}` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {r.anulada ? (
        <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          Anulada el {fechaYHora(r.anulada.fecha)}: {r.anulada.motivo}
        </p>
      ) : null}
      <TablaDeGraduacion graduacion={r.graduacion} uso={r.uso} />
      {r.notas ? (
        <p className="mt-3 text-sm whitespace-pre-wrap break-words text-slate-700">
          {r.notas}
        </p>
      ) : null}
      <p className="mt-3 text-xs text-slate-500">
        La cargó {r.cargadaPor}
        {r.renovarEl ? ` · Próximo control: ${fechaCorta(r.renovarEl)}` : ""}
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
        {vigente ? (
          <Boton
            variante="peligro"
            icono={<Ban size={15} />}
            onClick={() => setQue("anular")}
          >
            Anular
          </Boton>
        ) : null}
        <Boton icono={<Printer size={15} />} onClick={() => setQue("copia")}>
          Imprimir copia
        </Boton>
        {vigente ? (
          <Boton
            icono={<Pencil size={15} />}
            onClick={() => setQue("corregir")}
          >
            Corregir
          </Boton>
        ) : null}
        {vigente && branchId ? (
          <Boton
            variante="primario"
            icono={<Glasses size={15} />}
            onClick={() => setQue("trabajo")}
          >
            Hacer un trabajo
          </Boton>
        ) : null}
      </div>
    </PayableDialog>
  );
}
