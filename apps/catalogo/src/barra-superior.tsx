import type { DisenoPublicoCatalogo } from "@gestion/contracts";

import { CintaCorrida, type ElementoDeCinta } from "./cinta-corrida";
import { EnlaceDeDestino } from "./destino-diseno";
import { useAbrirDestino } from "./usar-destino";
import { EnlacesDeRedes } from "./iconos-redes";
import { TAMANO_CINTA } from "./lib/avisos";
import { fondoDeMenu } from "./lib/diseno";
import { hayRedes } from "./lib/redes";

/**
 * Barra fina arriba de todo (SISTEMA-189): un texto fijo a la izquierda, una
 * promo al centro y las redes a la derecha. En el celular entra la promo y las
 * redes (o el texto, si no hay promo). Con movimiento (SISTEMA-198), el texto y
 * la promo pasan en una cinta y las redes quedan fijas. Con la franja de avisos
 * «Arriba de todo» (SISTEMA-200), los avisos pasan en esta misma cinta.
 */
export function BarraSuperior({
  slug,
  diseno,
  ancho,
  avisos = [],
  marcada = false,
}: {
  slug: string;
  diseno: DisenoPublicoCatalogo;
  ancho: string;
  /** Los de la franja, cuando van juntas en una sola cinta. */
  avisos?: readonly string[];
  marcada?: boolean;
}) {
  const barra = diseno.barraSuperior;
  const { abrir, ventana } = useAbrirDestino(slug, diseno.conCatalogo);
  if (!barra?.visible) return null;
  const conRedes = barra.redes && hayRedes(diseno.redes);
  const elementos: ElementoDeCinta[] = [
    { texto: barra.texto },
    { texto: barra.promo, fuerte: true, destino: barra.destino },
    ...avisos.map((texto) => ({ texto })),
  ].filter(({ texto }) => texto.trim());
  if (!elementos.length && !conRedes) return null;
  const pintura = fondoDeMenu(barra.color);
  // Los avisos sólo entran pasando: con ellos la barra va siempre en movimiento.
  const velocidad =
    barra.movimiento ?? (avisos.length ? diseno.avisos?.velocidad : undefined);
  const enMovimiento = elementos.length ? velocidad : undefined;
  return (
    <div
      data-etiqueta={marcada ? "Barra de arriba" : undefined}
      style={pintura.estilo}
      className={`relative ${pintura.clase} ${pintura.oscuro ? "text-white" : "text-slate-800"} ${
        marcada ? "seccion-marcada" : ""
      }`}
    >
      <div
        className={`flex min-h-8 items-center gap-4 ${TAMANO_CINTA[barra.tamano ?? "NORMAL"].letra} ${
          enMovimiento
            ? // Sin redes pasa de punta a punta, como la franja de avisos.
              conRedes
              ? `mx-auto ${ancho} px-4`
              : ""
            : `mx-auto ${ancho} px-4 md:grid md:grid-cols-[1fr_auto_1fr]`
        }`}
      >
        {enMovimiento ? (
          <CintaCorrida
            elementos={elementos}
            separacion={barra.separacion}
            velocidad={enMovimiento}
            tamano={barra.tamano}
            desvanecer={conRedes}
            onAbrir={abrir}
          />
        ) : (
          <>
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
          </>
        )}
        {conRedes ? (
          <span className="ml-auto flex shrink-0 justify-end">
            <EnlacesDeRedes redes={diseno.redes} className="gap-0.5" />
          </span>
        ) : null}
      </div>
      {ventana}
    </div>
  );
}
