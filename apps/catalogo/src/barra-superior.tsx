import type { DisenoPublicoCatalogo } from "@gestion/contracts";

import { EnlaceDeDestino } from "./destino-diseno";
import { useAbrirDestino } from "./usar-destino";
import { EnlacesDeRedes } from "./iconos-redes";
import { fondoDeMenu } from "./lib/diseno";
import { hayRedes } from "./lib/redes";

/**
 * Barra fina arriba de todo (SISTEMA-189): un texto fijo a la izquierda, una
 * promo al centro y las redes a la derecha. A diferencia de la franja de
 * avisos, no se mueve. En el celular entra la promo y las redes (o el texto,
 * si no hay promo).
 */
export function BarraSuperior({
  slug,
  diseno,
  ancho,
  marcada = false,
}: {
  slug: string;
  diseno: DisenoPublicoCatalogo;
  ancho: string;
  marcada?: boolean;
}) {
  const barra = diseno.barraSuperior;
  const { abrir, ventana } = useAbrirDestino(slug, diseno.conCatalogo);
  if (!barra?.visible) return null;
  const conRedes = barra.redes && hayRedes(diseno.redes);
  if (!barra.texto && !barra.promo && !conRedes) return null;
  const pintura = fondoDeMenu(barra.color);
  return (
    <div
      data-etiqueta={marcada ? "Barra de arriba" : undefined}
      style={pintura.estilo}
      className={`relative ${pintura.clase} ${pintura.oscuro ? "text-white" : "text-slate-800"} ${
        marcada ? "seccion-marcada" : ""
      }`}
    >
      <div
        className={`mx-auto flex min-h-8 ${ancho} items-center gap-4 px-4 text-[13px] md:grid md:grid-cols-[1fr_auto_1fr]`}
      >
        <span
          className={`min-w-0 truncate ${barra.promo ? "hidden md:block" : ""}`}
        >
          {barra.texto}
        </span>
        {barra.promo ? (
          <EnlaceDeDestino
            destino={barra.destino}
            onAbrir={abrir}
            className={`min-w-0 truncate py-1.5 font-semibold ${
              barra.destino ? "underline-offset-4 hover:underline" : ""
            }`}
          >
            {barra.promo}
          </EnlaceDeDestino>
        ) : (
          <span className="hidden md:block" />
        )}
        <span className="ml-auto flex shrink-0 justify-end">
          {conRedes ? (
            <EnlacesDeRedes redes={diseno.redes} className="gap-0.5" />
          ) : null}
        </span>
      </div>
      {ventana}
    </div>
  );
}
