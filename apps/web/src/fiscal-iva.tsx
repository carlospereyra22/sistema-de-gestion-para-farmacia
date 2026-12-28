import { useEffect } from "react";
import type { IvaDeLosProductos } from "@gestion/contracts";
import { NOMBRE_DE_ALICUOTA } from "@gestion/fiscal";
import { useNavigate } from "react-router-dom";
import { Check, Package } from "lucide-react";
import { Boton } from "./boton";
import { StatusLabel } from "./data-table";
import { Espera } from "./espera";
import type { ContextoFiscal } from "./lib/alta-fiscal";
import { useTextosDelRubro } from "./lib/empresas";
import { fechaDelInstante } from "./lib/finanzas";
import { useRecordado } from "./lib/recordado";
import { useReintento } from "./lib/use-reintento";
import { confirmarIva, getIvaDeProductos } from "./lib/vinculo-arca-api";
import { SinRespuesta } from "./sin-respuesta";

/**
 * Con qué IVA se facturan los productos (SISTEMA-207). Lo confirma una vez la
 * responsable inscripta: sus facturas A y B lo informan a ARCA.
 */
export function IvaDeProductos({
  token,
  organizationId,
  vinculo,
  poner,
  tarea,
}: ContextoFiscal) {
  const navegar = useNavigate();
  const t = useTextosDelRubro();
  const [grupos, setGrupos] =
    useRecordado<IvaDeLosProductos>("iva-de-productos");
  const { fallo, setFallo, intento, reintentar } = useReintento();
  useEffect(() => {
    let activo = true;
    getIvaDeProductos(token, organizationId)
      .then((lista) => {
        if (activo) setGrupos(lista);
      })
      .catch(() => {
        if (activo) setFallo(true);
      });
    return () => {
      activo = false;
    };
  }, [token, organizationId, intento, setGrupos, setFallo]);
  if (!grupos)
    return fallo ? (
      <SinRespuesta
        motivo="No se pudo leer el IVA de los productos."
        onReintentar={reintentar}
      />
    ) : (
      <p className="min-h-40 text-sm text-slate-500">
        <Espera>Leyendo el IVA de los productos…</Espera>
      </p>
    );
  const confirmado = vinculo.iva?.confirmado;
  return (
    <div className="space-y-5">
      {grupos.length ? (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {grupos.map(({ esMedicamento, alicuota, cantidad }) => (
            <li
              key={`${esMedicamento}-${alicuota}`}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 text-sm"
            >
              <span className="min-w-0 flex-1 basis-40 text-slate-700">
                {esMedicamento ? "Medicamentos" : t("Otros productos")}
                <span className="block tabular-nums text-slate-500">
                  {cantidad.toLocaleString("es-AR")}{" "}
                  {cantidad === 1 ? "producto" : "productos"}
                </span>
              </span>
              <span className="text-base font-semibold text-slate-900">
                {alicuota === "EXENTO"
                  ? "Exentos, sin IVA"
                  : NOMBRE_DE_ALICUOTA[alicuota]}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-slate-200 p-4 text-sm text-slate-600">
          {t(
            "Todavía no hay productos. Al cargarlos, los medicamentos quedan exentos y el resto al 21 %.",
          )}
        </p>
      )}
      <div className="max-w-3xl space-y-2 text-sm leading-6 text-slate-600">
        <p>
          Tus precios no cambian: el IVA ya está adentro de lo que cobrás. Esto
          sólo dice cuánto se le informa a ARCA.
        </p>
        <p>
          ¿Algún producto lleva otro IVA? Abrilo en Productos y cambialo. Si
          tenés dudas, mostrale esta lista a tu contador.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {confirmado && (
          <div className="min-w-0 flex-1">
            <StatusLabel large tone="ok">
              Confirmado el {fechaDelInstante(confirmado)}
            </StatusLabel>
          </div>
        )}
        <Boton
          icono={<Package size={15} />}
          onClick={() => void navegar("/?pagina=productos")}
        >
          Ir a Productos
        </Boton>
        {!confirmado && (
          <Boton
            variante="primario"
            icono={<Check size={15} />}
            disabled={tarea.enviando}
            onClick={() =>
              void tarea.hacer(async () => {
                poner(await confirmarIva(token, organizationId));
                return "Confirmaste el IVA de tus productos.";
              })
            }
          >
            Está bien, confirmar
          </Boton>
        )}
      </div>
    </div>
  );
}
