import { useMemo, useState } from "react";
import {
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import {
  PRINCIPALES_SUGERIDOS,
  ROLES,
  avisosDePaleta,
  leerPaleta,
  sugerirPaleta,
  type ClaveDeColor,
  type Paleta,
} from "@gestion/tema";

import { Boton } from "./boton";
import { updatePlatformPaleta } from "./lib/platform-api";
import { PlatformPanel } from "./platform-ui";

const DE_SIEMPRE = PRINCIPALES_SUGERIDOS[0];

/**
 * Colores de la farmacia (SISTEMA-124, viene de DRO-23 de la droguería): el
 * superadmin elige el principal y el sistema sugiere otros 9 que combinan;
 * cualquiera se cambia a mano. Se ven en la gestión, el catálogo, el celular y
 * los documentos impresos.
 */
export function PlatformColores({
  token,
  organizationId,
  paleta,
  onChanged,
  onError,
}: {
  token: string;
  organizationId: string;
  paleta: unknown;
  onChanged: (mensaje: string) => void;
  onError: (mensaje: string) => void;
}) {
  const guardada = useMemo(() => leerPaleta(paleta), [paleta]);
  const [borrador, setBorrador] = useState<Paleta>(
    () => guardada ?? sugerirPaleta(DE_SIEMPRE),
  );
  const [guardando, setGuardando] = useState(false);
  const avisos = avisosDePaleta(borrador);
  const cambiada =
    !guardada || ROLES.some((r) => guardada[r.clave] !== borrador[r.clave]);

  const elegirPrincipal = (hex: string) => setBorrador(sugerirPaleta(hex));
  const cambiar = (clave: ClaveDeColor, hex: string) =>
    setBorrador((actual) => ({ ...actual, [clave]: hex.toLowerCase() }));

  const guardar = async (nueva: Paleta | null) => {
    setGuardando(true);
    try {
      await updatePlatformPaleta(token, organizationId, nueva);
      if (!nueva) setBorrador(sugerirPaleta(DE_SIEMPRE));
      onChanged(
        nueva
          ? "Colores guardados. La empresa los ve al volver a entrar o recargar la página."
          : "Vuelve a los colores de siempre.",
      );
    } catch (causa) {
      onError(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <PlatformPanel
      icon={<Palette size={16} />}
      title="Colores de la empresa"
      description="Se usan en la gestión, la tienda online, el celular y los documentos impresos."
      actions={
        <>
          {guardada ? (
            <Boton
              icono={<RotateCcw size={15} />}
              disabled={guardando}
              onClick={() => void guardar(null)}
            >
              Volver a los de siempre
            </Boton>
          ) : null}
          <Boton
            variante="primario"
            icono={<Save size={15} />}
            disabled={guardando || !cambiada}
            onClick={() => void guardar(borrador)}
          >
            Guardar colores
          </Boton>
        </>
      }
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <div>
            <p className="text-sm font-semibold text-slate-800">
              1. Elegí el color principal
            </p>
            <p className="text-xs text-slate-500">
              Los otros 9 se sugieren solos para que combinen.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {PRINCIPALES_SUGERIDOS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Principal ${hex}`}
                  aria-pressed={borrador.principal === hex}
                  onClick={() => elegirPrincipal(hex)}
                  style={{ backgroundColor: hex }}
                  className={`size-9 rounded-full ring-offset-2 transition-transform hover:scale-110 ${
                    borrador.principal === hex
                      ? "ring-2 ring-slate-900"
                      : "ring-1 ring-slate-900/15"
                  }`}
                />
              ))}
              <label className="ml-1 inline-flex items-center gap-2 text-xs text-slate-600">
                Otro
                <input
                  type="color"
                  aria-label="Elegir otro color principal"
                  value={borrador.principal}
                  onChange={(event) => elegirPrincipal(event.target.value)}
                  className="h-9 w-11 cursor-pointer rounded border border-slate-200 bg-white"
                />
              </label>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  2. Revisá los 10 colores
                </p>
                <p className="text-xs text-slate-500">
                  Tocá un color para cambiarlo a mano.
                </p>
              </div>
              <Boton
                variante="suave"
                icono={<Sparkles size={15} />}
                onClick={() => elegirPrincipal(borrador.principal)}
              >
                Sugerir de nuevo
              </Boton>
            </div>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {ROLES.map((rol) => (
                <li
                  key={rol.clave}
                  className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2"
                >
                  <label
                    className="relative size-11 shrink-0 cursor-pointer overflow-hidden rounded-lg ring-1 ring-slate-900/15"
                    style={{ backgroundColor: borrador[rol.clave] }}
                  >
                    <input
                      type="color"
                      aria-label={`Cambiar ${rol.nombre}`}
                      value={borrador[rol.clave]}
                      onChange={(event) =>
                        cambiar(rol.clave, event.target.value)
                      }
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                  </label>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800">
                      {rol.nombre}{" "}
                      <span className="font-mono text-xs font-normal text-slate-500">
                        {borrador[rol.clave]}
                      </span>
                    </p>
                    <p className="text-xs leading-4 text-slate-500">
                      {rol.uso}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {avisos.length ? (
            <ul className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              {avisos.map((aviso) => (
                <li key={aviso} className="flex gap-2">
                  <TriangleAlert size={14} className="mt-px shrink-0" />
                  {aviso}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <VistaPrevia paleta={borrador} />
      </div>
    </PlatformPanel>
  );
}

/** Cómo se va a ver: encabezado con degradé, botón, acento y gráfico. */
function VistaPrevia({ paleta }: { paleta: Paleta }) {
  const graficos = [
    paleta.grafico1,
    paleta.grafico2,
    paleta.grafico3,
    paleta.grafico4,
    paleta.grafico5,
  ];
  return (
    <div className="tema-claro overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <p className="border-b border-slate-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Vista previa
      </p>
      <div className="space-y-3 p-3">
        <div
          className="rounded-xl p-4 text-white"
          style={{
            backgroundImage: `linear-gradient(135deg, ${paleta.degrade1}, ${paleta.degrade2}, ${paleta.degrade3})`,
          }}
        >
          <p className="text-xs opacity-80">Saldo de tu cuenta</p>
          <p className="text-2xl font-bold">$ 1.149.822,83</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex h-9 items-center rounded-xl px-4 text-sm font-semibold text-white"
            style={{ backgroundColor: paleta.principal }}
          >
            Guardar
          </span>
          <span
            className="inline-flex h-9 items-center rounded-xl border px-4 text-sm font-semibold"
            style={{ borderColor: paleta.principal, color: paleta.principal }}
          >
            Ver remito
          </span>
          <span
            className="rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
            style={{ backgroundColor: paleta.acento }}
          >
            Nuevo
          </span>
        </div>
        <div className="flex h-24 items-end gap-2 rounded-xl bg-slate-50 p-3">
          {graficos.map((color, i) => (
            <span
              key={color + i}
              className="flex-1 rounded-t-md"
              style={{
                backgroundColor: color,
                height: `${[70, 45, 90, 30, 60][i]}%`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
