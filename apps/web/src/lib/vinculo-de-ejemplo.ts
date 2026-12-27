import type {
  AutorizacionArca,
  SucursalFiscal,
  VinculoArca,
} from "@gestion/contracts";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ContextoFiscal } from "./alta-fiscal";
import { Contexto, type MemoriaDePantallas } from "./memoria-de-pantallas";

// Sólo para las pruebas: el estado de la facturación de una empresa inventada
// (SISTEMA-207), tal como lo contesta el servidor, y cómo se ve en pantalla.

export const HOY = "2026-12-26T15:00:00.000Z";
export const AHORA = Date.parse(HOY);
export const enDias = (dias: number) =>
  new Date(AHORA + dias * 86_400_000).toISOString();

export const sucursalDeEjemplo = (
  cambios: Partial<SucursalFiscal> = {},
): SucursalFiscal => ({
  id: "centro",
  nombre: "Centro",
  domicilio: "San Martín 123, Posadas",
  punto: null,
  activa: null,
  facturaPorDefecto: false,
  ...cambios,
});

export const autorizacionDeEjemplo = (
  cambios: Partial<AutorizacionArca> = {},
): AutorizacionArca => ({
  avisada: null,
  aprobada: null,
  cambioDeCuit: false,
  nota: null,
  conexion: "PENDING",
  conectadaDesde: null,
  control: null,
  pausada: null,
  constancias: [],
  ...cambios,
});

/** Autorizada, aprobada y reconocida por ARCA. */
export const CONECTADA = autorizacionDeEjemplo({
  avisada: HOY,
  aprobada: HOY,
  conexion: "CONNECTED",
  conectadaDesde: HOY,
});

export const CERTIFICADO = {
  vence: enDias(400),
  vigente: true,
  comprobado: true,
};

export const vinculoDeEjemplo = (
  cambios: Partial<VinculoArca> = {},
): VinculoArca => ({
  ambiente: "PRODUCTION",
  proveedor: { cuit: "20111111112", nombre: "Ana Pérez" },
  perfil: {
    cuit: "30711111118",
    razonSocial: "Farmacia Norte SRL",
    condicionIva: "MONOTAX",
    faltan: [],
  },
  iva: null,
  modalidad: "OWN",
  certificadoPropio: null,
  certificadoPedido: false,
  autorizacion: null,
  mismoCuitYaAutorizado: null,
  sucursales: [sucursalDeEjemplo()],
  sistemaDelPunto: "Factura electrónica - Monotributo - Web Services",
  buscaEnArca: false,
  prueba: null,
  activacionDisponible: true,
  sinResolver: 0,
  ...cambios,
});

export const contextoDeEjemplo = (vinculo: VinculoArca): ContextoFiscal => ({
  token: "t",
  organizationId: "o",
  vinculo,
  poner: () => undefined,
  tarea: {
    enviando: false,
    haciendo: undefined,
    aviso: undefined,
    setAviso: () => undefined,
    hacer: async () => undefined,
  },
});

/** La pantalla con lo que ya contestó el servidor y lo que se dejó elegido. */
export const dibujar = (
  nodo: ReactNode,
  {
    leido = {},
    puesto = {},
  }: {
    /** De `useRecordado`; las partes de la clave van separadas con «|». */
    leido?: Record<string, unknown>;
    /** De `useEnPantalla`. */
    puesto?: Record<string, unknown>;
  } = {},
) =>
  renderToStaticMarkup(
    createElement(
      Contexto.Provider,
      {
        value: {
          vistas: new Map([
            ...Object.entries(leido).map(
              ([clave, valor]) =>
                [JSON.stringify(clave.split("|")), valor] as const,
            ),
            ...Object.entries(puesto).map(
              ([clave, valor]) => [`puesto:${clave}`, valor] as const,
            ),
          ]),
        } as unknown as MemoriaDePantallas,
      },
      nodo,
    ),
  );
