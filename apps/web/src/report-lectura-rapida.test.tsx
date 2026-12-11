import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ReportInsightList } from "./report-panel";

describe("lectura rápida de Reportes (SISTEMA-137)", () => {
  it("la tarjeta con detalle es un botón que abre la lista; la otra no", () => {
    const html = renderToStaticMarkup(
      <ReportInsightList
        items={[
          {
            icon: null,
            title: "Productos bajo 20 % de margen",
            value: "15",
            detalle: { contenido: <p>la lista</p> },
          },
          { icon: null, title: "Ventas con costo conocido", value: "100 %" },
        ]}
      />,
    );
    expect(html).toContain(
      'aria-label="Productos bajo 20 % de margen: 15. Ver detalle"',
    );
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain("Ventas con costo conocido");
    // La lista se arma recién al abrir la ventana.
    expect(html).not.toContain("la lista");
  });
});
