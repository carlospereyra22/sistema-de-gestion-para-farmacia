import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ElegirGrupos } from "./elegir-grupos";

const grupos = [
  { id: "a", name: "Clientes del barrio" },
  { id: "b", name: "Obras sociales" },
];

describe("grupos de clientes (SISTEMA-127)", () => {
  it("sin grupos elegidos el banner lo ven todos", () => {
    const html = renderToStaticMarkup(
      <ElegirGrupos
        grupos={grupos}
        elegidos={[]}
        onCambiar={() => undefined}
      />,
    );
    expect(html).toContain("Qué clientes lo ven");
    expect(html).toContain("Todos los clientes");
    expect(html).toContain("Lo ven todos.");
  });

  it("con grupos elegidos muestra cuáles y que sólo esos lo ven", () => {
    const html = renderToStaticMarkup(
      <ElegirGrupos
        grupos={grupos}
        elegidos={["a", "b"]}
        onCambiar={() => undefined}
      />,
    );
    expect(html).toContain("2 grupos: Clientes del barrio, Obras sociales");
    expect(html).toContain("Sólo lo ven los clientes de los grupos elegidos.");
  });

  it("un grupo elegido que se dio de baja se ve para poder sacarlo", () => {
    const html = renderToStaticMarkup(
      <ElegirGrupos
        grupos={grupos}
        elegidos={["z"]}
        onCambiar={() => undefined}
      />,
    );
    expect(html).toContain("Grupo dado de baja");
  });
});
