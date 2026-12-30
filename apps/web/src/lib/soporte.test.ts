import { describe, expect, it } from "vitest";
import { sugerirPaleta } from "@gestion/tema";
import type { CurrentUserProfile } from "./api";
import { datosDelPerfil, msHastaVencer } from "./soporte";

describe("sesión de soporte", () => {
  it("arma los datos de la app con el perfil del usuario, como si entrara él", () => {
    const perfil = {
      email: "ana@farmacia.com",
      organizations: [
        {
          organizationId: "o1",
          displayName: "Ana",
          organization: { name: "Farmacia Centro", ticketHeader: null },
          roles: [
            {
              role: {
                permissions: [
                  { permission: { code: "SALE_READ" } },
                  { permission: { code: "SALE_MANAGE" } },
                ],
              },
            },
          ],
        },
      ],
    } as unknown as CurrentUserProfile;
    expect(datosDelPerfil(perfil)).toEqual({
      email: "ana@farmacia.com",
      organizationId: "o1",
      displayName: "Ana",
      organizationName: "Farmacia Centro",
      permissionCodes: ["SALE_READ", "SALE_MANAGE"],
      modulosApagados: [],
      modulos: {
        catalogoHabilitado: false,
        preventaHabilitada: false,
        pedidosUnificados: false,
        puntosHabilitados: false,
        juegosHabilitados: false,
        cobrosHabilitados: [],
      },
      paleta: null,
    });
  });

  it("trae la paleta de la farmacia para verla con sus colores (SISTEMA-125)", () => {
    const paleta = sugerirPaleta("#072883");
    const perfil = {
      email: "ana@farmacia.com",
      organizations: [
        { organizationId: "o1", organization: { name: "Centro", paleta } },
      ],
    } as unknown as CurrentUserProfile;
    expect(datosDelPerfil(perfil).paleta).toEqual(paleta);
  });

  it("trae los módulos de la empresa: el soporte ve el mismo menú (SISTEMA-199)", () => {
    const perfil = {
      email: "ana@panalera.com",
      organizations: [
        {
          organizationId: "o1",
          organization: {
            name: "Pañalera",
            catalogEnabled: true,
            preventaEnabled: true,
            unifiedOrders: true,
            pointsEnabled: true,
            juegosEnabled: true,
            modoEnabled: true,
          },
        },
      ],
    } as unknown as CurrentUserProfile;
    expect(datosDelPerfil(perfil).modulos).toEqual({
      catalogoHabilitado: true,
      preventaHabilitada: true,
      pedidosUnificados: true,
      puntosHabilitados: true,
      juegosHabilitados: true,
      cobrosHabilitados: ["MODO"],
    });
  });

  it("calcula cuánto falta para que venza, sin pasar a negativo", () => {
    const ahora = Date.parse("2026-11-11T10:00:00.000Z");
    expect(msHastaVencer("2026-11-11T14:00:00.000Z", ahora)).toBe(4 * 3600_000);
    expect(msHastaVencer("2026-11-11T09:00:00.000Z", ahora)).toBe(0);
  });
});
