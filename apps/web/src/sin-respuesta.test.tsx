import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { CashHistory } from "./cash-history";
import { CashStatusBar } from "./cash-overview";
import { dashboardMetrics } from "./lib/dashboard-metrics";
import { Pagination } from "./pagination";
import { SinRespuesta } from "./sin-respuesta";
import { TransferList } from "./transfer-list";

it("una consulta que falló no se cuenta como lista vacía (SISTEMA-194)", () => {
  const html = renderToStaticMarkup(<SinRespuesta onReintentar={vi.fn()} />);
  expect(html).toContain("No se pudo traer la información.");
  expect(html).toContain("Reintentar");
  expect(
    renderToStaticMarkup(<SinRespuesta motivo="Falla de prueba" />),
  ).not.toMatch(/Reintentar|No se pudo/);
});

it("la paginación sin datos guarda el lugar y no se ve ni se lee", () => {
  const pagina = (sinDatos?: boolean) =>
    renderToStaticMarkup(
      <Pagination
        total={0}
        currentPage={1}
        totalPages={1}
        noun="clientes"
        label="Páginas"
        sinDatos={sinDatos}
        onChange={vi.fn()}
      />,
    );
  expect(pagina(true)).toMatch(/aria-hidden="true"[^>]*class="invisible /);
  expect(pagina()).not.toMatch(/invisible|aria-hidden="true" class="pag/);
});

it("Transferencias sólo dice que no hay cuando el servidor contestó", () => {
  const lista = (estado: "esperando" | "falla" | "leidas") =>
    renderToStaticMarkup(
      <TransferList
        transfers={[]}
        estado={estado}
        onReintentar={vi.fn()}
        branchId="b"
        branches={[]}
        products={[]}
        busyId={null}
        onAdvance={vi.fn()}
      />,
    );
  expect(lista("leidas")).toContain("Aún no hay transferencias");
  for (const estado of ["esperando", "falla"] as const)
    expect(lista(estado)).not.toMatch(/Aún no hay|>0</);
  expect(lista("falla")).toContain("Reintentar");
});

it("sin respuesta de la caja nadie dice que está cerrada", () => {
  const barra = (leida: boolean) =>
    renderToStaticMarkup(<CashStatusBar leida={leida} onPending={vi.fn()} />);
  expect(barra(true)).toContain("Cerrada");
  expect(barra(false)).not.toMatch(/Cerrada|Sin caja seleccionada/);
  const caja = (leida?: boolean) =>
    dashboardMetrics(undefined, undefined, leida).find((m) => m.key === "cash");
  expect(caja()?.value).toBe("Cerrada");
  expect(caja(false)).toMatchObject({ value: "—", note: "Sin información" });
});

it("el historial de cierres ofrece reintentar en vez de quedar cargando", () => {
  const historial = (onReintentar?: () => void) =>
    renderToStaticMarkup(
      <CashHistory
        onReintentar={onReintentar}
        registers={[]}
        from=""
        to=""
        registerId=""
        archived={false}
        canArchive={false}
        rangeInvalid={false}
        onFrom={vi.fn()}
        onTo={vi.fn()}
        onRegister={vi.fn()}
        onArchived={vi.fn()}
        onView={vi.fn()}
        actions={() => null}
      />,
    );
  expect(historial()).toContain("Consultando cierres…");
  expect(historial(vi.fn())).toContain("Reintentar");
  expect(historial(vi.fn())).not.toMatch(/Consultando|No hay cierres/);
});
