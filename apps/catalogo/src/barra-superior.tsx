import type { CSSProperties } from "react";
import type {
  DestinoPublicoDiseno,
  DisenoPublicoCatalogo,
} from "@gestion/contracts";

import { EnlaceDeDestino } from "./destino-diseno";
import { useAbrirDestino } from "./usar-destino";
import { EnlacesDeRedes } from "./iconos-redes";
import {
  duracionDeCinta,
  repeticionesDeCinta,
  type VelocidadAvisos,
} from "./lib/avisos";
import { fondoDeMenu } from "./lib/diseno";
import { hayRedes } from "./lib/redes";

/**
 * Barra fina arriba de todo (SISTEMA-189): un texto fijo a la izquierda, una
 * promo al centro y las redes a la derecha. En el celular entra la promo y las
 * redes (o el texto, si no hay promo). Con movimiento (SISTEMA-198), el texto y
 * la promo pasan en una cinta y las redes quedan fijas.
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
  const enMovimiento =
    barra.movimiento && (barra.texto || barra.promo) ? barra.movimiento : null;
  return (
    <div
      data-etiqueta={marcada ? "Barra de arriba" : undefined}
      style={pintura.estilo}
      className={`relative ${pintura.clase} ${pintura.oscuro ? "text-white" : "text-slate-800"} ${
        marcada ? "seccion-marcada" : ""
      }`}
    >
      <div
        className={`mx-auto flex min-h-8 ${ancho} items-center gap-4 px-4 text-[13px] ${
          enMovimiento ? "" : "md:grid md:grid-cols-[1fr_auto_1fr]"
        }`}
      >
        {enMovimiento ? (
          <CintaDeLaBarra
            texto={barra.texto}
            promo={barra.promo}
            destino={barra.destino}
            velocidad={enMovimiento}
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

/** Los bordes se desvanecen: el texto no aparece ni se corta de golpe. */
const BORDES =
  "linear-gradient(to right, transparent, black 1.5rem, black calc(100% - 1.5rem), transparent)";

/**
 * El texto y la promo en una cinta sin fin, con la misma vuelta que la franja
 * de avisos. Se frena con el mouse encima o el foco adentro, para poder tocar
 * la promo. Se repiten para llenar el ancho: las copias se pueden tocar, pero
 * el teclado y el lector de pantalla pasan una sola vez.
 */
function CintaDeLaBarra({
  texto,
  promo,
  destino,
  velocidad,
  onAbrir,
}: {
  texto: string;
  promo: string;
  destino: DestinoPublicoDiseno;
  velocidad: VelocidadAvisos;
  onAbrir: (destino: DestinoPublicoDiseno) => void;
}) {
  const lista = [texto, promo].filter(Boolean);
  const repeticiones = repeticionesDeCinta(lista);
  const estilo = {
    "--duracion-cinta": `${duracionDeCinta(lista, repeticiones, undefined, velocidad)}s`,
  } as CSSProperties;
  const punto = (
    <span aria-hidden className="size-1 shrink-0 rounded-full bg-current/50" />
  );
  return (
    <div
      className="cinta-marcas-marco min-w-0 flex-1 overflow-hidden"
      style={{ maskImage: BORDES }}
    >
      <div className="cinta-marcas flex w-max" style={estilo}>
        {Array.from({ length: repeticiones * 2 }, (_, vuelta) => (
          <div
            key={vuelta}
            aria-hidden={vuelta > 0 || undefined}
            className="flex shrink-0 items-center gap-12 whitespace-nowrap pr-12"
          >
            {texto ? (
              <>
                <span className="py-1.5">{texto}</span>
                {punto}
              </>
            ) : null}
            {promo ? (
              <>
                <EnlaceDeDestino
                  destino={destino}
                  onAbrir={onAbrir}
                  tabIndex={vuelta > 0 ? -1 : undefined}
                  className={`py-1.5 font-semibold ${
                    destino ? "underline-offset-4 hover:underline" : ""
                  }`}
                >
                  {promo}
                </EnlaceDeDestino>
                {punto}
              </>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
