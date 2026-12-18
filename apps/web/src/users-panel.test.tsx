import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { UserCreateOptions, UserListItem } from "./lib/api";
import { faltantesDelUsuario } from "./lib/datos-del-usuario";
import { sePuedenAjustarPermisos } from "./lib/usuarios-dueno";
import { UserCard, UsersPanel } from "./users-panel";

const item = (extra: Partial<UserListItem> = {}): UserListItem => ({
  displayName: "Ana Gómez",
  active: true,
  user: { id: "u1", email: "ana@example.com", active: true },
  roles: [{ role: { id: "r1", code: "CAJERO", name: "Cajero" } }],
  branches: [{ branch: { id: "b1", name: "Centro" } }],
  ...extra,
});

const options: UserCreateOptions = {
  roles: [
    { id: "r1", code: "CAJERO", name: "Cajero" },
    { id: "r2", code: "ADMIN", name: "Administrador" },
  ],
  branches: [{ id: "b1", code: "CEN", name: "Centro" }],
};

describe("tarjeta de usuario", () => {
  it("muestra iniciales, roles por nombre, sucursales y la acción de editar", () => {
    const html = renderToStaticMarkup(
      <UserCard item={item()} selected={false} onSelect={() => undefined} />,
    );
    expect(html).toContain("AG");
    expect(html).toContain("ana@example.com");
    expect(html).toContain("Cajero");
    expect(html).toContain("Centro");
    expect(html).toContain("Activo");
    expect(html).toContain("Editar usuario");
  });

  it("marca al usuario propio y al inactivo", () => {
    const html = renderToStaticMarkup(
      <UserCard
        item={item({ isCurrentUser: true, active: false })}
        selected
        onSelect={() => undefined}
      />,
    );
    expect(html).toContain("Vos");
    expect(html).toContain("Inactivo");
    expect(html).toContain("Editando");
  });
});

describe("panel de usuarios", () => {
  it("arranca con el alta: contraseña, roles y sucursales para elegir, sin botón Nuevo usuario", () => {
    const html = renderToStaticMarkup(
      <UsersPanel
        token="t"
        organizationId="o"
        users={[item()]}
        options={options}
        onDone={() => undefined}
        onError={() => undefined}
      />,
    );
    expect(html).toContain("Usuarios de la farmacia");
    expect(html).not.toContain("lucide-plus");
    expect(html).toContain('aria-label="Contraseña del usuario"');
    expect(html).toContain("Administrador");
    expect(html).toContain("0 de 2");
    expect(html).toContain("Crear usuario");
  });

  it("a quien no es dueño no le deja tildar el rol de dueño", () => {
    const conDueno: UserCreateOptions = {
      ...options,
      roles: [...options.roles, { id: "r3", code: "OWNER", name: "Dueño" }],
    };
    const render = (code: string) =>
      renderToStaticMarkup(
        <UsersPanel
          token="t"
          organizationId="o"
          users={[
            item({
              isCurrentUser: true,
              roles: [{ role: { id: "rx", code } }],
            }),
          ]}
          options={conDueno}
          onDone={() => undefined}
          onError={() => undefined}
        />,
      );
    const disabledCount = (html: string) =>
      html.match(/type="checkbox"[^>]*disabled/g)?.length ?? 0;
    expect(disabledCount(render("ADMIN"))).toBe(1);
    expect(disabledCount(render("OWNER"))).toBe(0);
  });
});

describe("listado de usuarios con muchos", () => {
  it("muestra 5 por página y el paginador", () => {
    const usuarios = Array.from({ length: 7 }, (_, indice) =>
      item({
        displayName: `Usuario ${indice}`,
        user: { id: `u${indice}`, email: `u${indice}@x.com`, active: true },
      }),
    );
    const html = renderToStaticMarkup(
      <UsersPanel
        token="t"
        organizationId="o"
        users={usuarios}
        options={options}
        onDone={() => undefined}
        onError={() => undefined}
      />,
    );
    expect(html).toContain("u4@x.com");
    expect(html).not.toContain("u5@x.com");
    expect(html).toContain("7 usuarios · 5 por página");
  });
});

describe("datos obligatorios del empleado (SISTEMA-152)", () => {
  const completo = {
    documentNumber: "30123456",
    firstName: "Juan",
    lastName: "Pérez",
    username: "jperez",
    email: "juan@farmacia.com",
  };

  it("pide documento, nombre, apellido, usuario y correo al crear", () => {
    expect(faltantesDelUsuario(completo, false)).toBeUndefined();
    expect(
      faltantesDelUsuario({ ...completo, documentNumber: "" }, false),
    ).toBe("Escribí el documento.");
    expect(
      faltantesDelUsuario({ ...completo, username: "juan perez" }, false),
    ).toContain("sin espacios");
  });

  it("al editar una cuenta de antes sólo pide el nombre", () => {
    expect(
      faltantesDelUsuario(
        { ...completo, lastName: "", documentNumber: "", username: "" },
        true,
      ),
    ).toBeUndefined();
  });
});

describe("permisos ajustados en la tarjeta (SISTEMA-152)", () => {
  it("sigue diciendo el rol, con la marca de ajustado", () => {
    const html = renderToStaticMarkup(
      <UserCard
        item={{
          displayName: "Daniel",
          active: true,
          isCurrentUser: false,
          ajustes: { agregados: ["SALE_DISCOUNT"], quitados: [] },
          user: { id: "u2", email: "daniel@farmacia.com", active: true },
          roles: [{ role: { id: "r1", code: "CAJERO", name: "Cajero" } }],
          branches: [],
        }}
        selected={false}
        onSelect={() => undefined}
      />,
    );
    expect(html).toContain("Cajero · ajustado");
  });
});

describe("ajustar permisos desde la tarjeta (SISTEMA-163)", () => {
  const roles = [
    { id: "r1", code: "CAJERO", name: "Cajero", permissions: [] },
    { id: "r9", code: "OWNER", name: "Dueño", permissions: [] },
  ];
  const yo = item({
    isCurrentUser: true,
    user: { id: "yo", email: "yo@example.com", active: true },
    roles: [{ role: { id: "r9", code: "OWNER", name: "Dueño" } }],
  });

  it("aparece el botón para un cajero, no para uno mismo ni para el dueño", () => {
    expect(sePuedenAjustarPermisos(item(), [yo, item()], roles)).toBe(true);
    expect(sePuedenAjustarPermisos(yo, [yo, item()], roles)).toBe(false);
    const otroDueno = item({
      roles: [{ role: { id: "r9", code: "OWNER", name: "Dueño" } }],
    });
    expect(sePuedenAjustarPermisos(otroDueno, [yo, otroDueno], roles)).toBe(
      false,
    );
  });

  it("la tarjeta muestra Ajustar permisos sólo si se puede", () => {
    const con = renderToStaticMarkup(
      <UserCard
        item={item()}
        selected={false}
        onSelect={() => undefined}
        onAjustar={() => undefined}
      />,
    );
    expect(con).toContain("Ajustar permisos");
    const sin = renderToStaticMarkup(
      <UserCard item={item()} selected={false} onSelect={() => undefined} />,
    );
    expect(sin).not.toContain("Ajustar permisos");
  });
});
