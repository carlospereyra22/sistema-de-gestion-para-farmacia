/**
 * Permisos ajustados por persona (SISTEMA-152): la persona sigue siendo de su
 * rol, con lo que se le suma y se le saca. Igual que la API
 * (`roles/permisos-ajustados.ts`); acá sólo para mostrar y armar el pedido.
 */
export function permisosEfectivos(
  base: readonly string[],
  agregados: readonly string[] = [],
  quitados: readonly string[] = [],
): string[] {
  const fuera = new Set(quitados);
  return [...new Set([...base, ...agregados])]
    .filter((codigo) => !fuera.has(codigo))
    .sort();
}

export function ajustesDesde(
  base: readonly string[],
  elegidos: readonly string[],
): { agregados: string[]; quitados: string[] } {
  const enBase = new Set(base);
  const enElegidos = new Set(elegidos);
  return {
    agregados: [...enElegidos].filter((codigo) => !enBase.has(codigo)).sort(),
    quitados: [...enBase].filter((codigo) => !enElegidos.has(codigo)).sort(),
  };
}

/** "Como el rol", o "2 más y 1 menos que el rol". */
export function textoDeAjustes(ajustes: {
  agregados: readonly string[];
  quitados: readonly string[];
}): string {
  const partes = [
    ajustes.agregados.length
      ? `${ajustes.agregados.length} ${ajustes.agregados.length === 1 ? "permiso más" : "permisos más"}`
      : "",
    ajustes.quitados.length
      ? `${ajustes.quitados.length} ${ajustes.quitados.length === 1 ? "permiso menos" : "permisos menos"}`
      : "",
  ].filter(Boolean);
  return partes.length ? `${partes.join(" y ")} que el rol` : "Como el rol";
}
