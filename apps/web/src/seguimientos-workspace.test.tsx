import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Seguimiento, Sugerido } from "./lib/fichas-api";
import { AvisarCliente, EditorDeSeguimiento } from "./seguimientos-cliente";
import { FilaDeSeguimiento, FilaDeSugerido } from "./seguimientos-workspace";

const rosa = {
  id: "c1",
  name: "Rosa Pérez",
  phone: "+54 9 376 412-3456",
  whatsapp: true,
};
const losartan: Seguimiento = {
  id: "s1",
  customer: rosa,
  productId: "p1",
  name: "LOSARTAN 50",
  presentation: "x 30",
  imageUpdatedAt: null,
  everyDays: 30,
  quantity: 2,
  startsOn: "2026-10-01",
  endsOn: null,
  notes: "Presión",
  message: null,
  autoNotify: true,
  mensaje: "Hola Rosa! Ya te toca reponer LOSARTAN 50.",
  ultimaCompra: "2026-11-10",
  stock: 1,
  estado: "ATRASADO",
  proxima: "2026-12-10",
  dias: -7,
  ultimoAviso: null,
  avisado: false,
};
const nada = () => undefined;

describe("sección Seguimientos", () => {
  it("cada fila dice a quién, qué, cuándo le toca, el stock y el aviso", () => {
    const html = renderToStaticMarkup(
      <ul>
        <FilaDeSeguimiento
          token="t"
          organizationId="o"
          seguimiento={losartan}
          puedeCambiar
          onAvisar={nada}
          onCambiar={nada}
          onTerminar={nada}
        />
      </ul>,
    );
    for (const texto of [
      "Rosa Pérez",
      "+54 9 376 412-3456",
      "LOSARTAN 50",
      "Cada 30 días · lleva 2 · Presión",
      "Se le pasó 7 días",
      "Sólo 1 unidad: no alcanza",
      "Nunca se le avisó",
      "Aviso solo por WhatsApp",
      "Avisar",
      "Terminar el seguimiento de LOSARTAN 50 de Rosa Pérez",
    ])
      expect(html).toContain(texto);
  });

  it("sin permiso ni WhatsApp, sólo se ve", () => {
    const html = renderToStaticMarkup(
      <ul>
        <FilaDeSeguimiento
          token="t"
          organizationId="o"
          seguimiento={{
            ...losartan,
            customer: { ...rosa, phone: null, whatsapp: false },
          }}
          puedeCambiar={false}
          onAvisar={nada}
          onCambiar={nada}
          onTerminar={nada}
        />
      </ul>,
    );
    expect(html).toContain("Sin WhatsApp");
    expect(html).toContain("disabled");
    expect(html).not.toContain("Terminar el seguimiento");
  });

  it("los sugeridos ofrecen seguir y descartar", () => {
    const sugerido: Sugerido = {
      customer: rosa,
      productId: "p2",
      name: "ATENOLOL",
      presentation: null,
      imageUpdatedAt: null,
      compras: 4,
      ultimaCompra: "2026-11-20",
      cadaDias: 25,
      proxima: "2026-12-15",
      dias: -2,
    };
    const html = renderToStaticMarkup(
      <ul>
        <FilaDeSugerido
          token="t"
          organizationId="o"
          sugerido={sugerido}
          puedeCambiar
          onSeguir={nada}
          onDescartar={nada}
        />
      </ul>,
    );
    for (const texto of [
      "Lo compró 4 veces · cada ~25 días",
      "Le tocaba el 15/12/2026",
      "Seguir",
      "Descartar ATENOLOL de Rosa Pérez",
    ])
      expect(html).toContain(texto);
  });

  it("avisarle muestra el mensaje para retocar y las dos formas de mandarlo", () => {
    const html = renderToStaticMarkup(
      <AvisarCliente
        token="t"
        organizationId="o"
        seguimiento={losartan}
        puedeEnviarDirecto
        onCerrar={nada}
        onAvisado={nada}
      />,
    );
    expect(html).toContain("Avisarle a Rosa Pérez");
    expect(html).toContain("Hola Rosa! Ya te toca reponer LOSARTAN 50.");
    expect(html).toContain("Enviar ahora");
    expect(html).toContain("Abrir WhatsApp");
  });

  it("el editor muestra cómo le llega el mensaje y el aviso solo", () => {
    const html = renderToStaticMarkup(
      <EditorDeSeguimiento
        token="t"
        organizationId="o"
        edicion={{ tipo: "cambio", seguimiento: losartan }}
        productos={[]}
        general={{
          mensaje: "Hola {cliente}! Te toca {producto}.",
          farmacia: "Central",
          automatico: false,
        }}
        onCerrar={nada}
        onGuardado={nada}
      />,
    );
    for (const texto of [
      "Cambiar seguimiento",
      "El de la farmacia",
      "Uno para este cliente",
      "Así le llega",
      "Hola Rosa! Te toca LOSARTAN 50.",
      "Avisarle solo por WhatsApp",
      "El envío automático de la farmacia está apagado",
    ])
      expect(html).toContain(texto);
  });
});
