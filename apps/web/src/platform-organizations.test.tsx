import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PlatformOrganization } from "./lib/platform-api";
import { PlatformCredentialsDialog } from "./platform-credentials-dialog";
import { PlatformOrganizationsTable } from "./platform-organizations";

const subscription = {
  stage: "TRIAL",
  access: "FULL",
  nextCut: null,
  daysOverdue: 0,
  exempt: false,
  trialEndsAt: "2026-11-21",
  paidThrough: null,
  extendedUntil: null,
  extendedReason: null,
  extraUsers: 1,
  extraBranches: 0,
  agreedPriceMinor: null,
  contactName: null,
  contactPhone: null,
  contactEmail: null,
  feeMinor: "6500000",
  quota: { users: 2, branches: 1 },
} as const;

const row = (index: number): PlatformOrganization => ({
  id: String(index),
  name: `Farmacia ${index}`,
  createdAt: "2026-11-07T00:00:00.000Z",
  balanceMinor: "0",
  activeUsers: 2,
  activeBranches: 1,
  subscription,
});

const render = (rows: PlatformOrganization[]) =>
  renderToStaticMarkup(
    <PlatformOrganizationsTable
      rows={rows}
      onOpen={() => {}}
      hoy="2026-11-14"
    />,
  );

describe("PlatformOrganizationsTable", () => {
  it("muestra la situación en palabras, cupos y abono", () => {
    const html = render([row(1)]);

    expect(html).toContain("Farmacia 1");
    expect(html).toContain("En prueba");
    expect(html).toContain("Termina el 21/11 (en 7 días)");
    expect(html).toContain("Nueva");
    expect(html).toContain('title="2 de 2"');
    expect(html).toContain('title="1 de 1"');
    expect(html).toContain("65.000,00");
  });

  it("muestra lo que debe en rojo y Nada cuando no debe", () => {
    expect(render([{ ...row(1), balanceMinor: "2500000" }])).toContain(
      "$ 25.000,00",
    );
    expect(render([row(1)])).toContain("Nada");
  });

  it("muestra el plan y los usuarios nuevos", () => {
    const html = render([
      {
        ...row(1),
        newUsers: 2,
        subscription: {
          ...subscription,
          plan: {
            id: "p",
            code: "GESTION",
            name: "Gestión",
            catalogIncluded: false,
            iaIncluded: false,
            offered: true,
          },
        },
      },
    ]);

    expect(html).toContain("Plan Gestión");
    expect(html).toContain("2 nuevos");
  });

  it("una farmacia exenta muestra lo que usa, sin cupo", () => {
    const html = render([
      {
        ...row(1),
        activeUsers: 3,
        subscription: { ...subscription, exempt: true },
      },
    ]);

    expect(html).not.toContain("3 / 2");
    expect(html).toContain(">3<");
  });

  it("una farmacia sin plan no rompe la lista", () => {
    const html = render([{ ...row(1), subscription: null }]);

    expect(html).toContain("Sin plan");
  });

  it("avisa cuando la búsqueda no da resultados", () => {
    expect(render([])).toContain("No hay farmacias en esta pestaña.");
  });

  it("pagina con el componente común a partir de 11 farmacias", () => {
    const rows = Array.from({ length: 11 }, (_, index) => row(index));

    expect(render(rows)).toContain("Páginas de farmacias");
  });
});

describe("PlatformCredentialsDialog", () => {
  it("avisa que la clave se muestra una sola vez", () => {
    const html = renderToStaticMarkup(
      <PlatformCredentialsDialog
        title="Clave temporal"
        email="duena@example.com"
        password="clave-temporal"
        onClose={() => {}}
      />,
    );

    expect(html).toContain("una sola vez");
    expect(html).toContain("duena@example.com");
    expect(html).toContain("clave-temporal");
  });
});

describe("PlatformCredentialsDialog con varios usuarios", () => {
  it("muestra la clave de cada uno con su rol", () => {
    const html = renderToStaticMarkup(
      <PlatformCredentialsDialog
        title="Farmacia creada"
        email="duena@example.com"
        password="clave-duena"
        users={[
          {
            email: "duena@example.com",
            role: "Dueño",
            temporaryPassword: "clave-duena",
          },
          {
            email: "caja@example.com",
            role: "Empleado",
            temporaryPassword: "clave-caja",
          },
        ]}
        onClose={() => {}}
      />,
    );

    expect(html).toContain("Estas claves se muestran");
    expect(html).toContain("Correo · Empleado");
    expect(html).toContain("clave-caja");
    expect(html).toContain("Copiar todas");
  });
});
