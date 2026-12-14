import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { configuracionIaDeGestion } from "../ia/ia-cadena";
import { interpretarConIa } from "./asistente-gestion-ia";
import {
  entenderSinIa,
  siNoQuedoClaro,
  siPreguntaComoSeHace,
  siPreguntaPorPedidos,
} from "./correcciones-sin-base";
import { FRASES_REALES } from "./frases-reales";

/**
 * Las frases reales contra la IA de verdad (SISTEMA-146). No corre en
 * `pnpm test`: necesita internet y las claves. Para correrla, desde apps/api:
 *
 *   $env:PRUEBA_IA_REAL = "1"; pnpm exec jest prueba-ia-real
 *
 * Toma las claves de `.cache/docker-local/asistente-ia.env` (las mismas del
 * Docker local) si no están en el entorno. Muestra cada frase que entendió
 * mal y falla si acierta menos del 97 %.
 */
const ACTIVA = process.env.PRUEBA_IA_REAL === "1";
const MINIMO = 0.97;

function cargarClaves() {
  const archivo = join(
    __dirname,
    "../../../../.cache/docker-local/asistente-ia.env",
  );
  if (!existsSync(archivo)) return;
  for (const linea of readFileSync(archivo, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(linea);
    if (m && process.env[m[1]!] === undefined)
      process.env[m[1]!] = m[2]!.replace(/^["']|["']$/g, "");
  }
}

(ACTIVA ? describe : describe.skip)("frases reales con la IA real", () => {
  jest.setTimeout(30 * 60_000);

  it(`entiende al menos el ${MINIMO * 100} % de las frases`, async () => {
    cargarClaves();
    const configuracion = configuracionIaDeGestion();
    if (!configuracion) throw new Error("No hay claves de IA configuradas.");
    const fallas: string[] = [];
    for (const { frase, esperado } of FRASES_REALES) {
      const motivos: string[] = [];
      const cruda = await interpretarConIa(
        configuracion,
        frase,
        [],
        fetch,
        (motivo) => motivos.push(motivo),
      );
      // Como el servicio: sin IA, las reglas.
      const corregida = siPreguntaComoSeHace(
        siPreguntaPorPedidos(cruda ?? entenderSinIa(frase), frase),
        frase,
      );
      const final = corregida
        ? siNoQuedoClaro(corregida, frase)
        : { intencion: "sin respuesta" };
      const intencion = final === "de_nada" ? "de_nada" : final.intencion;
      if (!esperado.includes(intencion))
        fallas.push(
          `«${frase}» → ${intencion} (IA: ${cruda?.intencion ?? motivos.join(" | ")}; se esperaba ${esperado.join(" o ")})`,
        );
    }
    const aciertos = FRASES_REALES.length - fallas.length;
    console.log(
      `Entendió ${aciertos} de ${FRASES_REALES.length}.\n${fallas.join("\n")}`,
    );
    expect(aciertos / FRASES_REALES.length).toBeGreaterThanOrEqual(MINIMO);
  });
});
