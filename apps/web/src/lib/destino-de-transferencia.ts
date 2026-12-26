import type { EmpresaDestino } from "@gestion/contracts";

type Sucursal = { id: string; name: string };

/**
 * A dónde va la transferencia (SISTEMA-203): a otra sucursal de la empresa en la
 * que se trabaja o a otra empresa del mismo dueño. Sale de lo elegido, sin
 * guardar nada aparte: lo que ya no existe no queda elegido.
 */
export function destinoElegido({
  empresaId,
  sucursalId,
  propias,
  empresas,
}: {
  /** "" es la empresa en la que se trabaja. */
  empresaId: string;
  sucursalId: string;
  /** Las otras sucursales de esta empresa. */
  propias: readonly Sucursal[];
  empresas: readonly EmpresaDestino[];
}): {
  otra: EmpresaDestino | undefined;
  sucursales: readonly Sucursal[];
  sucursal: Sucursal | undefined;
} {
  const otra =
    empresas.find(({ id }) => id === empresaId) ??
    // Con una sola sucursal acá, lo único posible es la otra empresa.
    (!propias.length && empresas.length === 1 ? empresas[0] : undefined);
  const sucursales = otra ? otra.sucursales : propias;
  return {
    otra,
    sucursales,
    sucursal:
      sucursales.find(({ id }) => id === sucursalId) ??
      (otra?.sucursales.length === 1 ? otra.sucursales[0] : undefined),
  };
}
