import {
  MODULO_SOLO_DE,
  MODULOS_DE_GESTION,
  RUBROS,
  type ModuloDeGestion,
  type Rubro,
} from "@gestion/contracts";

/** Módulos de la gestión que se prenden o apagan por empresa (SISTEMA-178). */
export const TEXTO_DEL_MODULO: Record<
  ModuloDeGestion,
  { nombre: string; detalle: string }
> = {
  MEDICAMENTOS: {
    nombre: "Medicamentos",
    detalle: "Receta, droga, laboratorio, genéricos y precios para revisar.",
  },
  MASCOTAS: {
    nombre: "Mascotas",
    detalle:
      "Turnos, ficha de cada mascota, historia clínica, vacunas y avisos a los dueños.",
  },
  OPTICA: {
    nombre: "Recetas y trabajos",
    detalle:
      "Recetas, anteojos encargados al laboratorio, obras sociales, avisos y libro recetario.",
  },
  BASE_PVP: {
    nombre: "Base de medicamentos y PVP",
    detalle:
      "Buscar en la base y vincular productos para que tomen el PVP solos.",
  },
  SEGUIMIENTOS: {
    nombre: "Seguimiento de clientes",
    detalle: "Aviso para reponer los productos que cada cliente repite.",
  },
  OFERTAS: {
    nombre: "Ofertas y promociones",
    detalle:
      "Descuentos, 2x1 y combos en Ventas y en el catálogo. Apagado, las cargadas dejan de aplicarse.",
  },
  COMPRAS: {
    nombre: "Compras y proveedores",
    detalle:
      "Compras, proveedores y cuentas por pagar. Apagado, el stock se carga desde Inventario.",
  },
  TRANSFERENCIAS: {
    nombre: "Transferencias",
    detalle:
      "Pasar mercadería a otra sucursal o a otra empresa del mismo dueño.",
  },
  FINANZAS: {
    nombre: "Finanzas",
    detalle: "Tesorería y Contabilidad, con acceso para el contador.",
  },
};

const datosDelRubro = (codigo: Rubro | undefined) =>
  RUBROS.find((rubro) => rubro.codigo === codigo) ?? RUBROS[0];

export const nombreDelRubro = (codigo: Rubro | undefined) =>
  datosDelRubro(codigo).nombre;

/** Los módulos que existen en ese rubro: los demás no se ofrecen. */
export const modulosQueExisten = (codigo: Rubro): ModuloDeGestion[] =>
  MODULOS_DE_GESTION.filter(
    (modulo) => (MODULO_SOLO_DE[modulo] ?? codigo) === codigo,
  );

/** Con qué módulos arranca una empresa de ese rubro. */
export function modulosDelRubro(codigo: Rubro): ModuloDeGestion[] {
  const apagados: readonly ModuloDeGestion[] = datosDelRubro(codigo).apagados;
  return modulosQueExisten(codigo).filter(
    (modulo) => !apagados.includes(modulo),
  );
}
