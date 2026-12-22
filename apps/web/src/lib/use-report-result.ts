import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Carga de una pestaña. El resultado se guarda con sus filtros: al cambiar un
 * filtro se sigue viendo lo anterior (con "Actualizando…") hasta que
 * llega lo nuevo, y números y gráficos van de lo anterior a lo nuevo. De otra
 * organización o con error nunca se muestra lo viejo (SISTEMA-90).
 */
export function useReportResult<T extends object>({
  active,
  organizationId,
  filtros,
  inicial,
  cargar,
  errorPorDefecto,
}: {
  active: boolean;
  inicial?: { clave: string; datos: T };
  organizationId: string;
  /** Todo lo que cambia la consulta: al cambiar, se vuelve a pedir. */
  filtros: readonly unknown[];
  cargar: () => Promise<T>;
  errorPorDefecto: string;
}) {
  const key = JSON.stringify([organizationId, ...filtros]);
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
      ? result?.data
      : undefined;
  const actualizando = Boolean(data) && !fresh;
  const cargarActual = useRef(cargar);
  cargarActual.current = cargar;
  const load = useCallback(() => {
    let current = true;
    setError(undefined);
    cargarActual
      .current()
      .then((next) => {
        if (current) setResult({ key, organizationId, data: next });
      })
      .catch((cause: unknown) => {
        if (current)
          setError(cause instanceof Error ? cause.message : errorPorDefecto);
      });
    return () => {
      current = false;
    };
  }, [key, organizationId, errorPorDefecto]);
  useEffect(() => {
    if (active) return load();
  }, [active, load]);
  // Al entrar, mostrar importes definitivos y tarjetas visibles en el primer dibujo.
  return { data, error, actualizando, animar: false, load };
}
