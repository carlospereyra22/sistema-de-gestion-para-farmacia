import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { configuracionIaDeGestion } from "../ia/ia-cadena";
import { interpretarConIa } from "./asistente-gestion-ia";
import {
  entenderSinIa,
  siDebenLosClientes,
  siNoQuedoClaro,
  siPreguntaComoSeHace,
  siPreguntaPorPedidos,
} from "./correcciones-sin-base";
import { FRASES_REALES, type FraseReal } from "./frases-reales";

/**
 * Las frases reales contra la IA de verdad (SISTEMA-146). No corre en
 * `pnpm test`: necesita internet y las claves. Para correrla, desde apps/api:
 *
 *   $env:PRUEBA_IA_REAL = "1"; pnpm exec jest prueba-ia-real
 *
 * Por partes: `PRUEBA_IA_PARTE="2/3"` corre sólo la segunda de tres.
 *
 * Toma las claves de `.cache/docker-local/asistente-ia.env` (las mismas del
 * Docker local) si no están en el entorno. Muestra cada frase que entendió
 * mal y falla si acierta menos del 97 %.
 */
const ACTIVA = process.env.PRUEBA_IA_REAL === "1";
const MINIMO = 0.97;
/** Mensajes a la vez: con 3, los servicios gratuitos cortan por límite. */
const A_LA_VEZ = 2;
/** Lo que se espera antes de repetir las que nadie contestó. */
const PAUSA_MS = 15_000;

function frasesDeLaParte() {
  const [parte, partes] = (process.env.PRUEBA_IA_PARTE ?? "1/1")
    .split("/")
    .map(Number);
  return FRASES_REALES.filter((_, i) => i % partes! === parte! - 1);
}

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
    const frases = frasesDeLaParte();
    let sinIa = 0;
    const sinRespuesta: FraseReal[] = [];
    const probar = async (una: FraseReal, repetida = false) => {
      const { frase, esperado } = una;
      const motivos: string[] = [];
      const cruda = await interpretarConIa(
        configuracion,
        frase,
        [],
        fetch,
        (motivo) => motivos.push(motivo),
      );
      // El límite del servicio no mide si entiende: se repite una vez.
      if (!cruda && !repetida) {
        sinRespuesta.push(una);
        return;
      }
      if (!cruda) sinIa++;
      // Como el servicio: sin IA, las reglas.
      const corregida = siPreguntaComoSeHace(
        siDebenLosClientes(
          siPreguntaPorPedidos(cruda ?? entenderSinIa(frase), frase),
          frase,
        ),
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
    };
    const pendientes = [...frases];
    await Promise.all(
      Array.from({ length: A_LA_VEZ }, async () => {
        for (let f = pendientes.shift(); f; f = pendientes.shift())
          await probar(f);
      }),
    );
    if (sinRespuesta.length) await new Promise((r) => setTimeout(r, PAUSA_MS));
    for (const una of sinRespuesta) await probar(una, true);
    const aciertos = frases.length - fallas.length;
    console.log(
      `Entendió ${aciertos} de ${frases.length} (${sinIa} sin respuesta de la IA, leídas con reglas).\n${fallas.join("\n")}`,
    );
    expect(aciertos / frases.length).toBeGreaterThanOrEqual(MINIMO);
  });
});
