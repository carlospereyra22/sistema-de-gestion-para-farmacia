import { Sparkles, TriangleAlert } from "lucide-react";
import type { ColoresDiseno, ColorPropioDiseno } from "@gestion/contracts";
import {
  avisosDePaleta,
  PRINCIPALES_SUGERIDOS,
  sugerirPaleta,
  type Paleta,
} from "@gestion/tema";

import { Boton } from "./boton";
import { Llave, OtroColor, Rotulo } from "./catalogo-diseno-piezas";
import { paletaActiva } from "./lib/paleta-activa";

/** Los colores del catálogo que se pueden cambiar, con su uso. */
const ROLES: { clave: keyof ColoresDiseno; nombre: string; uso: string }[] = [
  {
    clave: "principal",
    nombre: "Principal",
    uso: "Botones, enlaces, menú y todo lo que dice “Color principal”.",
  },
  {
    clave: "degrade1",
    nombre: "Degradé 1",
    uso: "Comienzo de los degradés (banners, tarjetas, franjas).",
  },
  { clave: "degrade2", nombre: "Degradé 2", uso: "Medio de los degradés." },
  { clave: "degrade3", nombre: "Degradé 3", uso: "Final de los degradés." },
  {
    clave: "acento",
    nombre: "Ofertas",
    uso: "Etiquetas y precios de ofertas, “Color de ofertas”.",
  },
];

const PRINCIPAL_DE_SIEMPRE = "#0f766e";

/** Los cinco colores del catálogo sacados de una paleta completa. */
const deLaPaleta = (paleta: Paleta): ColoresDiseno => ({
  principal: paleta.principal as ColorPropioDiseno,
  degrade1: paleta.degrade1 as ColorPropioDiseno,
  degrade2: paleta.degrade2 as ColorPropioDiseno,
  degrade3: paleta.degrade3 as ColorPropioDiseno,
  acento: paleta.acento as ColorPropioDiseno,
});

/**
 * Colores del catálogo (SISTEMA-140, pedido del usuario: "libertad completa
 * en el catálogo"). Por defecto, los de la farmacia (los que elige el
 * superadmin). Apagando la llave, la farmacia elige los suyos sólo para el
 * catálogo: arranca con los de la farmacia, elige un principal y el resto se
 * sugiere solo, y cualquiera se cambia a mano. La gestión no cambia.
 */
export function ColoresDelCatalogo({
  colores,
  onCambiar,
}: {
  colores: ColoresDiseno | null;
  onCambiar: (colores: ColoresDiseno | null) => void;
}) {
  const sugeridos = (principal: string) => deLaPaleta(sugerirPaleta(principal));
  const avisos = colores
    ? avisosDePaleta({ ...sugerirPaleta(colores.principal), ...colores })
    : [];
  return (
    <>
      <Llave
        etiqueta="Usar los colores de la farmacia"
        explica="Prendido, el catálogo usa los colores de tu farmacia (los mismos de la gestión). Apagado, elegís colores propios sólo para el catálogo."
        ayuda={
          colores
            ? "Apagado: el catálogo usa los colores de abajo."
            : "Los mismos de la gestión."
        }
        valor={!colores}
        onCambiar={(deLaFarmacia) =>
          onCambiar(
            deLaFarmacia
              ? null
              : deLaPaleta(
                  paletaActiva() ?? sugerirPaleta(PRINCIPAL_DE_SIEMPRE),
                ),
          )
        }
      />
      {colores ? (
        <>
          <div className="text-sm font-medium text-slate-700">
            <Rotulo
              etiqueta="Color principal"
              explica="Elegí uno y los demás se sugieren solos para que combinen. Después cambiás cualquiera a mano."
            />
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {PRINCIPALES_SUGERIDOS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Principal ${hex}`}
                  aria-pressed={colores.principal === hex}
                  onClick={() => onCambiar(sugeridos(hex))}
                  // Muestras de color: van en línea, son colores para elegir.
                  style={{ backgroundColor: hex }}
                  className={`size-7 rounded-full ${
                    colores.principal === hex
                      ? "outline-2 outline-offset-2 outline-teal-600"
                      : "ring-1 ring-black/10"
                  }`}
                />
              ))}
              <OtroColor
                valor={
                  (PRINCIPALES_SUGERIDOS as readonly string[]).includes(
                    colores.principal,
                  )
                    ? null
                    : colores.principal
                }
                onCambiar={(hex) => onCambiar(sugeridos(hex))}
                etiqueta="Otro color principal"
                className="size-7 rounded-full"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <Rotulo
                etiqueta="Los colores del catálogo"
                explica="Tocá un color para cambiarlo. “Sugerir de nuevo” vuelve a calcular los demás a partir del principal."
              />
              <Boton
                variante="suave"
                icono={<Sparkles size={15} />}
                onClick={() => onCambiar(sugeridos(colores.principal))}
              >
                Sugerir de nuevo
              </Boton>
            </div>
            <ul className="mt-2 flex flex-col gap-2">
              {ROLES.map((rol) => (
                <li
                  key={rol.clave}
                  className="flex items-center gap-3 rounded-xl p-2 ring-1 ring-slate-200"
                >
                  <OtroColor
                    valor={colores[rol.clave]}
                    onCambiar={(hex) =>
                      onCambiar({ ...colores, [rol.clave]: hex })
                    }
                    etiqueta={`Cambiar ${rol.nombre}`}
                    className="h-9 w-11 rounded-lg"
                  />
                  <span className="min-w-0">
                    <span className="flex items-baseline gap-2 text-sm font-semibold text-slate-800">
                      {rol.nombre}
                      <span className="font-mono text-xs font-normal text-slate-500">
                        {colores[rol.clave]}
                      </span>
                    </span>
                    <span className="block text-xs leading-4 text-slate-500">
                      {rol.uso}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <MuestraDeColores colores={colores} />

          {avisos.length ? (
            <ul className="flex flex-col gap-1 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
              {avisos.map((aviso) => (
                <li key={aviso} className="flex gap-2">
                  <TriangleAlert size={14} aria-hidden className="mt-px" />
                  {aviso}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
    </>
  );
}

/** Cómo quedan: el degradé, un botón y una etiqueta de oferta. */
function MuestraDeColores({ colores }: { colores: ColoresDiseno }) {
  return (
    <div
      aria-hidden
      className="overflow-hidden rounded-xl ring-1 ring-slate-200"
    >
      <div
        className="flex h-14 items-end p-2"
        style={{
          backgroundImage: `linear-gradient(to right, ${colores.degrade1}, ${colores.degrade2}, ${colores.degrade3})`,
        }}
      >
        <span className="h-2 w-24 rounded-full bg-white/80" />
      </div>
      <div className="flex items-center gap-2 bg-white p-2">
        <span
          className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
          style={{ backgroundColor: colores.principal }}
        >
          Agregar
        </span>
        <span
          className="rounded-md px-1.5 py-0.5 text-[11px] font-bold text-white"
          style={{ backgroundColor: colores.acento }}
        >
          -20%
        </span>
        <span className="text-sm font-bold" style={{ color: colores.acento }}>
          $ 3.416
        </span>
      </div>
    </div>
  );
}
