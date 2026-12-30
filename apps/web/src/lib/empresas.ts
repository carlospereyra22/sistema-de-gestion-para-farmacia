import { createContext, useCallback, useContext } from "react";
import {
  MODULO_SOLO_DE,
  type ModuloDeGestion,
  type Rubro,
} from "@gestion/contracts";
import type { CurrentUserProfile } from "./api";
import type { ProveedorDeCobros } from "./cobros-online-api";
import type { WorkspaceView } from "./workspace-location";

/**
 * Varias empresas por persona (SISTEMA-178): la misma cuenta entra a todas, y en
 * cada una con su rol, sus sucursales y sus módulos. Se trabaja en una por vez.
 */
export type Membresia = CurrentUserProfile["organizations"][number];

export type EmpresaDelUsuario = {
  id: string;
  nombre: string;
  /** Entra a los reportes de esa empresa. */
  veReportes: boolean;
  /** Para ver sus reportes con sus palabras sin pasarse a ella. */
  modulosApagados: readonly string[];
  rubro?: Rubro;
};

/** Las empresas donde sigue activo; si no quedó ninguna, las que haya. */
export function membresiasActivas(
  perfil: Pick<CurrentUserProfile, "organizations">,
): Membresia[] {
  const activas = perfil.organizations.filter(({ active }) => active !== false);
  return activas.length ? activas : perfil.organizations;
}

export const nombreDeEmpresa = (membresia: Membresia | undefined) =>
  membresia?.organization?.ticketHeader?.name || membresia?.organization?.name;

const permisosDe = (membresia: Membresia | undefined): string[] =>
  membresia?.roles?.flatMap(({ role }) =>
    role.permissions.map(({ permission }) => permission.code),
  ) ?? [];

export function empresasDelPerfil(
  perfil: Pick<CurrentUserProfile, "organizations">,
): EmpresaDelUsuario[] {
  return membresiasActivas(perfil)
    .map((membresia) => ({
      id: membresia.organizationId,
      nombre: nombreDeEmpresa(membresia) ?? "Empresa",
      veReportes: permisosDe(membresia).includes("REPORT_READ"),
      modulosApagados: membresia.organization?.modulosApagados ?? [],
      rubro: membresia.organization?.rubro,
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es-AR"));
}

/** La empresa elegida si todavía entra a ella; si no, la primera. */
export function membresiaElegida(
  perfil: Pick<CurrentUserProfile, "organizations">,
  empresaId?: string | null,
): Membresia | undefined {
  const activas = membresiasActivas(perfil);
  return (
    activas.find(({ organizationId }) => organizationId === empresaId) ??
    activas[0]
  );
}

/**
 * Los módulos aparte que tiene prendidos la empresa, como los pide la pantalla.
 * Los usan la sesión del usuario y la de soporte: antes el soporte no los
 * pasaba y no veía Catálogo online, Preventa, Puntos ni Juegos (SISTEMA-199).
 */
export const modulosAparte = (membresia: Membresia | undefined) => ({
  catalogoHabilitado: Boolean(membresia?.organization?.catalogEnabled),
  preventaHabilitada: Boolean(membresia?.organization?.preventaEnabled),
  pedidosUnificados: Boolean(membresia?.organization?.unifiedOrders),
  puntosHabilitados: Boolean(membresia?.organization?.pointsEnabled),
  juegosHabilitados: Boolean(membresia?.organization?.juegosEnabled),
  cobrosHabilitados: cobrosHabilitados(membresia),
});

/** Con quiénes puede conectar su cuenta para cobrar (SISTEMA-225). */
function cobrosHabilitados(
  membresia: Membresia | undefined,
): ProveedorDeCobros[] {
  const empresa = membresia?.organization;
  return [
    ...(empresa?.modoEnabled ? (["MODO"] as const) : []),
    ...(empresa?.paywayEnabled ? (["PAYWAY"] as const) : []),
  ];
}

/** Permisos que no tienen sentido con su módulo apagado. */
const PERMISOS_DEL_MODULO: Partial<Record<ModuloDeGestion, readonly string[]>> =
  {
    OFERTAS: ["OFFER_READ", "OFFER_MANAGE"],
    COMPRAS: [
      "PURCHASE_READ",
      "PURCHASE_MANAGE",
      "PURCHASE_RECEIVE",
      "PAYABLE_READ",
      "PAYABLE_MANAGE",
      "PAYABLE_PAY",
    ],
    FINANZAS: [
      "TREASURY_READ",
      "TREASURY_MANAGE",
      "ACCOUNTING_READ",
      "ACCOUNTING_MANAGE",
    ],
  };

/**
 * Lo que la persona puede usar en esa empresa: sus permisos sin los de los
 * módulos apagados. La API es la que corta; esto decide qué se muestra.
 */
export function permisosEnEmpresa(membresia: Membresia | undefined): string[] {
  const apagados = membresia?.organization?.modulosApagados ?? [];
  const fuera = new Set(
    apagados.flatMap(
      (modulo) => PERMISOS_DEL_MODULO[modulo as ModuloDeGestion] ?? [],
    ),
  );
  return permisosDe(membresia).filter((codigo) => !fuera.has(codigo));
}

/** Pantallas que comparten permiso con otras: las apaga su módulo. */
const MODULO_DE_LA_VISTA: Partial<Record<WorkspaceView, ModuloDeGestion>> = {
  Transferencias: "TRANSFERENCIAS",
  Proveedores: "COMPRAS",
  Mascotas: "MASCOTAS",
  Trabajos: "OPTICA",
};

export const vistaHabilitada = (
  vista: WorkspaceView,
  apagados: readonly string[],
  rubro?: Rubro,
) => {
  const modulo = MODULO_DE_LA_VISTA[vista];
  return !modulo || tieneModulo(modulo, apagados, rubro);
};

/**
 * Prendido y de su rubro (SISTEMA-202). La API ya manda como apagado lo que no
 * es del rubro, pero el perfil guardado en la PC puede ser anterior a que el
 * módulo existiera: sin esto, una farmacia vería Mascotas al abrir sin internet.
 */
const tieneModulo = (
  modulo: ModuloDeGestion,
  apagados: readonly string[],
  rubro: Rubro = "FARMACIA",
) => !apagados.includes(modulo) && (MODULO_SOLO_DE[modulo] ?? rubro) === rubro;

const clave = (correo: string) =>
  `empresa-activa:${correo.trim().toLowerCase()}`;

/**
 * La elección vive en la pestaña (dos pestañas pueden tener empresas
 * distintas) y en el navegador, para abrir la próxima vez en la última usada.
 */
export function empresaRecordada(correo: string): string | null {
  try {
    return (
      window.sessionStorage.getItem(clave(correo)) ??
      window.localStorage.getItem(clave(correo))
    );
  } catch {
    return null;
  }
}

export function recordarEmpresa(correo: string, empresaId: string) {
  try {
    window.sessionStorage.setItem(clave(correo), empresaId);
    window.localStorage.setItem(clave(correo), empresaId);
  } catch {
    /* Sin almacenamiento, vuelve a abrir en la primera. */
  }
}

export type ContextoDeEmpresas = {
  empresas: readonly EmpresaDelUsuario[];
  actualId?: string;
  modulosApagados: readonly string[];
  /** Rubro de la empresa en la que se trabaja; sin él, farmacia. */
  rubro?: Rubro;
  cambiar: (empresaId: string) => void;
};

/** Sin proveedor (pruebas, vistas sueltas) hay una sola empresa con todo. */
export const EmpresasContext = createContext<ContextoDeEmpresas>({
  empresas: [],
  modulosApagados: [],
  cambiar: () => {},
});

export const useEmpresas = () => useContext(EmpresasContext);

/** El módulo está prendido en la empresa en la que se trabaja. */
export const useModulo = (modulo: ModuloDeGestion) =>
  !useContext(EmpresasContext).modulosApagados.includes(modulo);

/** Si lleva mascotas e historia clínica: sólo una veterinaria (SISTEMA-202). */
export const useConMascotas = () => {
  const { modulosApagados, rubro } = useContext(EmpresasContext);
  return tieneModulo("MASCOTAS", modulosApagados, rubro);
};

/** Si lleva recetas y trabajos de anteojos: sólo una óptica (SISTEMA-206). */
export const useConOptica = () => {
  const { modulosApagados, rubro } = useContext(EmpresasContext);
  return tieneModulo("OPTICA", modulosApagados, rubro);
};

/**
 * Las mismas palabras para otro rubro (SISTEMA-178): sin medicamentos, el
 * laboratorio de un producto es su marca y nadie busca por droga. Los datos son
 * los mismos; cambia cómo se los nombra.
 */
const PALABRAS: readonly (readonly [RegExp, string])[] = [
  [/\bSin detalle farmacéutico\b/g, "Sin detalle"],
  [/\bal laboratorio\b/g, "a la marca"],
  [/\bel laboratorio\b/g, "la marca"],
  [/\blos laboratorios\b/g, "las marcas"],
  [/\bNingún laboratorio\b/g, "Ninguna marca"],
  [/\bNuevo laboratorio\b/g, "Nueva marca"],
  [/\bEste laboratorio\b/g, "Esta marca"],
  [/\bEditar laboratorio\b/g, "Editar marca"],
  [/\bdel laboratorio\b/g, "de la marca"],
  [/\bun laboratorio\b/g, "una marca"],
  [/\blaboratorios enteros\b/g, "marcas enteras"],
  [/\blaboratorios ocultos\b/g, "marcas ocultas"],
  [/\bLaboratorio completo\b/g, "Marca completa"],
  [/\bLaboratorios más vendidos\b/g, "Marcas más vendidas"],
  [/\bLaboratorio nuevo\b/g, "Marca nueva"],
  [/\bLaboratorio editado\b/g, "Marca editada"],
  [/\bLaboratorio eliminado\b/g, "Marca eliminada"],
  [/\bLaboratorio/g, "Marca"],
  [/\blaboratorio/g, "marca"],
  [/, droga o /g, " o "],
  [/\bdroga, /g, ""],
  // Una droguería es a quien le compra una farmacia (SISTEMA-216).
  [/\blas droguerías\b/g, "los proveedores"],
  [/\bla droguería\b/g, "el proveedor"],
  [/\bdroguería\b/g, "proveedor"],
  [/\bDroguería del Sud\b/g, "Distribuidora del Sud"],
  [/\bDroguería\b/g, "Proveedor"],
];

/**
 * Textos de cada rubro (SISTEMA-189): los ejemplos y el seguimiento de clientes
 * no dependen de si Medicamentos está prendido. La farmacia tiene los del código.
 */
const TEXTOS_COMUNES: Readonly<Record<string, string>> = {
  medicamentos: "productos",
  "Medicamentos con PVP": "Productos con PVP",
  "Otros productos": "Productos",
  "Todavía no hay productos. Al cargarlos, los medicamentos quedan exentos y el resto al 21 %.":
    "Todavía no hay productos. Al cargarlos quedan al 21 %.",
  "Medicamentos sin actualización automática":
    "Productos sin actualización automática",
  "Páginas de medicamentos sin actualización automática":
    "Páginas de productos sin actualización automática",
  "Buscador de medicamentos": "Buscador de productos",
  "Base de medicamentos": "Base de productos",
  "Precios de medicamentos sin actualizar": "Precios de la base sin actualizar",
  "No está en la base de medicamentos.": "No está en la base de productos.",
  "El código coincide con varios medicamentos: elegí uno.":
    "El código coincide con varios productos: elegí uno.",
  "No tiene código de barras ni está en la base de medicamentos: poné el precio de venta para crearlo.":
    "No tiene código de barras ni está en la base: poné el precio de venta para crearlo.",
  "No se detectaron renglones. Revisá el texto reconocido; no se cargó ningún medicamento.":
    "No se detectaron renglones. Revisá el texto reconocido; no se cargó ningún producto.",
  "Nombre del medicamento": "Nombre del producto",
  "Resultados de nuestra base de medicamentos guardada en la PC":
    "Resultados de nuestra base de productos guardada en la PC",
  "Se muestran hasta 30 medicamentos. Precisá el nombre para reducir los resultados.":
    "Se muestran hasta 30 productos. Precisá el nombre para reducir los resultados.",
  "Buscá el medicamento nacional por nombre…":
    "Buscá el producto nacional por nombre…",
  "Cada cuántos días lo toma": "Cada cuántos días lo compra",
  "si lo vuelve a tomar, lo cargás de nuevo.":
    "si lo vuelve a comprar, lo cargás de nuevo.",
  "Te escribimos por tu tratamiento:": "Te escribimos por tu próxima compra:",
};
const TEXTOS_DEL_RUBRO: Readonly<
  Record<Exclude<Rubro, "FARMACIA">, Readonly<Record<string, string>>>
> = {
  PANALERA: {
    ...TEXTOS_COMUNES,
    "Ej.: Actron, ibuprofeno 400…": "Ej.: Sancor Bebé 1, Calcusan bebé…",
    "Ej. Actron 400…": "Ej. Sancor Bebé 1…",
    "Ej. Actron 600": "Ej. Pañales talle M x 40",
    "Ibuprofeno x20 de $6.800 se vende a $5.000.":
      "Pañales x20 de $6.800 se venden a $5.000.",
    "Cada cuántos días lo toma": "Cada cuántos días lo repone",
    "Ej.: tratamiento de presión, receta del Dr. Gómez":
      "Ej.: usa talle M, en marzo pasa a G",
    "Te escribimos por tu tratamiento:": "Te escribimos por lo de tu bebé:",
  },
  VETERINARIA: {
    ...TEXTOS_COMUNES,
    "Ej.: Actron, ibuprofeno 400…": "Ej.: alimento para gatos, pipeta…",
    "Ej. Actron 400…": "Ej. Alimento para perros…",
    "Ej. Actron 600": "Ej. Alimento perro adulto x 15 kg",
    "Ibuprofeno x20 de $6.800 se vende a $5.000.":
      "Una pipeta de $6.800 se vende a $5.000.",
    "Cada cuántos días lo toma": "Cada cuántos días lo repone",
    "Ej.: tratamiento de presión, receta del Dr. Gómez":
      "Ej.: bolsa de 15 kg para Luna",
    "Te escribimos por tu tratamiento:": "Te escribimos por tu mascota:",
  },
  OPTICA: {
    ...TEXTOS_COMUNES,
    "Ej.: Actron, ibuprofeno 400…": "Ej.: armazón, líquido para lentes…",
    "Ej. Actron 400…": "Ej. Armazón de acetato…",
    "Ej. Actron 600": "Ej. Solución para lentes x 355 ml",
    "Ibuprofeno x20 de $6.800 se vende a $5.000.":
      "Un líquido para lentes de $6.800 se vende a $5.000.",
    "Cada cuántos días lo toma": "Cada cuántos días lo repone",
    "Ej.: tratamiento de presión, receta del Dr. Gómez":
      "Ej.: usa lentes de contacto mensuales",
    "Te escribimos por tu tratamiento:": "Te escribimos por lo que usás:",
  },
  COMERCIO: {
    ...TEXTOS_COMUNES,
    "Ej.: Actron, ibuprofeno 400…": "Nombre del producto…",
    "Ej. Actron 400…": "Nombre del producto…",
    "Ej. Actron 600": "Ej. Yerba mate 1 kg",
    "Ibuprofeno x20 de $6.800 se vende a $5.000.":
      "Un producto de $6.800 se vende a $5.000.",
    "Ej.: tratamiento de presión, receta del Dr. Gómez":
      "Ej.: lo pasa a buscar los viernes",
  },
};

export const textoDelRubro = (
  texto: string,
  conMedicamentos: boolean,
  rubro: Rubro = "FARMACIA",
) => {
  const propio =
    rubro === "FARMACIA" ? undefined : TEXTOS_DEL_RUBRO[rubro][texto];
  if (propio) return propio;
  return conMedicamentos
    ? texto
    : PALABRAS.reduce((hasta, [de, a]) => hasta.replace(de, a), texto);
};

/**
 * Si la empresa trabaja con la base de medicamentos: la farmacia y también la
 * pañalera, que vende productos con PVP (SISTEMA-193). Para todo lo que busca en
 * la base o sigue sus precios; `useModulo("MEDICAMENTOS")` es sólo para receta,
 * droga, laboratorio y genéricos.
 */
export const useConBase = () => {
  const conMedicamentos = useModulo("MEDICAMENTOS");
  const conBase = useModulo("BASE_PVP");
  return conMedicamentos || conBase;
};

/** `t("Ventas por laboratorio")` con las palabras de la empresa actual. */
export const useTextosDelRubro = () => {
  const conMedicamentos = useModulo("MEDICAMENTOS");
  const { rubro } = useContext(EmpresasContext);
  return useCallback(
    (texto: string) => textoDelRubro(texto, conMedicamentos, rubro),
    [conMedicamentos, rubro],
  );
};
