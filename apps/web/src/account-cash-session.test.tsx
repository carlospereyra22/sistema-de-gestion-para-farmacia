import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { AccountCashSession } from "./account-cash-session";
const session = { id: "one", openedAt: "2026-10-11T12:00:00Z" };
it("hides the selector when there is only one open session", () => {
  expect(
    renderToStaticMarkup(
      <AccountCashSession
        sessions={[session]}
        value="one"
        onChange={() => {}}
      />,
    ),
  ).toBe("");
});
it("warns when no cash session is open", () => {
  const html = renderToStaticMarkup(
    <AccountCashSession sessions={[]} value="" onChange={() => {}} />,
  );
  expect(html).toContain('role="alert"');
  expect(html).toContain("No hay una caja abierta");
  expect(html).not.toContain("<select");
});
it("identifica cada caja por su nombre cuando lo recibe", () => {
  const html = renderToStaticMarkup(
    <AccountCashSession
      sessions={[
        { ...session, label: "Mostrador · 05/11" },
        { ...session, id: "two", label: "Perfumería · 05/11" },
      ]}
      value=""
      onChange={() => {}}
    />,
  );
  expect(html).toContain("Mostrador · 05/11");
  expect(html).toContain("Perfumería · 05/11");
});
it("keeps the choice when multiple sessions are open", () => {
  const html = renderToStaticMarkup(
    <AccountCashSession
      sessions={[session, { ...session, id: "two" }]}
      value="one"
      onChange={() => {}}
    />,
  );
  expect(html).toContain("<select");
  expect(html).toContain('value="two"');
});
it("sin respuesta, o si falla, no dice que no hay caja abierta (SISTEMA-194)", () => {
  const dibujar = (sessions: "fallo" | undefined, sinCaja = true) =>
    renderToStaticMarkup(
      <AccountCashSession
        sessions={sessions}
        value=""
        onChange={() => {}}
        allowWithoutSession={sinCaja}
      />,
    );
  expect(dibujar(undefined)).toBe("");
  for (const html of [dibujar("fallo"), dibujar("fallo", false)]) {
    expect(html).toContain("No se pudieron ver las cajas");
    expect(html).not.toContain("No hay una caja abierta");
    expect(html).not.toContain("<select");
  }
});
