import { useCallback, useEffect, useRef, useState } from "react";

import { useMemoriaDePantallas } from "./memoria-de-pantallas";

/** Consultas de Reportes que se recuerdan mientras se usa la pantalla. */
const RECORDADAS = 24;

/**
 * Carga de una pestaña. El resultado se guarda con sus filtros: al cambiar un
 * filtro se sigue viendo lo anterior (con "Actualizando…") hasta que
 * llega lo nuevo, y números y gráficos van de lo anterior a lo nuevo. De otra
 * organización o con error nunca se muestra lo viejo (SISTEMA-90). Una
 * pestaña o un filtro que ya se vio se dibuja enseguida y se actualiza por
 * detrás, sin volver a los bloques grises (SISTEMA-194).
 */
export function useReportResult<T extends object>({
  nombre,
  active,
  organizationId,
  filtros,
  inicial,
  cargar,
  errorPorDefecto,
}: {
  /** La pestaña: distingue sus consultas de las de otra con los mismos filtros. */
  nombre: string;
  active: boolean;
  inicial?: { clave: string; datos: T };
  organizationId: string;
  /** Todo lo que cambia la consulta: al cambiar, se vuelve a pedir. */
  filtros: readonly unknown[];
  cargar: () => Promise<T>;
  errorPorDefecto: string;
}) {
  const key = JSON.stringify([organizationId, ...filtros]);
  const memoria = useMemoriaDePantallas();
  const recuerdo = `${nombre}:${key}`;
  // La misma pestaña con los mismos filtros devuelve siempre el mismo tipo.
  const vista = memoria?.pestanasDeReporte?.get(recuerdo) as T | undefined;
  const [result, setResult] = useState<
    | {
        key: string;
        organizationId: string;
        data: T;
      }
    | undefined
  >(() =>
    inicial?.clave === key
      ? { key, organizationId, data: inicial.datos }
      : undefined,
  );
  const [error, setError] = useState<string>();
  const fresh = result?.key === key;
  const data =
    !error && result?.organizationId === organizationId
      ? fresh
        ? result.data
        : (vista ?? result.data)
      : error
        ? undefined
        : vista;
  const actualizando = Boolean(data) && !fresh && !vista;
  const cargarActual = useRef(cargar);
  cargarActual.current = cargar;
  const load = useCallback(() => {
    let current = true;
    setError(undefined);
    cargarActual
      .current()
      .then((next) => {
        if (!current) return;
        if (memoria) {
          const vistas = (memoria.pestanasDeReporte ??= new Map());
          vistas.delete(recuerdo);
          vistas.set(recuerdo, next);
          if (vistas.size > RECORDADAS)
            vistas.delete(vistas.keys().next().value!);
        }
        setResult({ key, organizationId, data: next });
      })
      .catch((cause: unknown) => {
        if (current)
          setError(cause instanceof Error ? cause.message : errorPorDefecto);
      });
    return () => {
      current = false;
    };
  }, [key, recuerdo, memoria, organizationId, errorPorDefecto]);
  useEffect(() => {
    if (active) return load();
  }, [active, load]);
  // Al entrar, mostrar importes definitivos y tarjetas visibles en el primer dibujo.
  return { data, error, actualizando, animar: false, load };
}
