import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import { App } from "./app";
import { Contencion } from "./contencion";
import { codigoDeLaDireccion } from "./finanzas/contador-api";
import { InvitacionContador } from "./finanzas/invitacion-contador";
import "./index.css";
import { localAppUrl } from "./lib/local-app-url";
import { recibirVuelta } from "./lib/mercado-pago";
import { pwaInstall } from "./lib/pwa-install";
import { protegerNumerosDeLaRueda } from "./lib/rueda-en-numeros";
import { registrarServiceWorker } from "./registrar-service-worker";
import { aplicarTema, temaActual } from "./lib/tema";
import { VersionNuevaAviso } from "./version-nueva-aviso";

// Respaldo del script de index.html (aplica el tema guardado en esta PC).
aplicarTema(document, temaActual(), (listo) => listo());

// La rueda del mouse no cambia precios ni márgenes sin querer (SISTEMA-161).
protegerNumerosDeLaRueda(document);

pwaInstall.start(
  window,
  () => window.matchMedia("(display-mode: standalone)").matches,
);

// Vuelta del permiso de Mercado Pago (SISTEMA-136): antes de abrir la app, para que
// el código no quede en la dirección ni en el historial.
const vueltaMercadoPago = recibirVuelta(window.sessionStorage, window.location);
if (vueltaMercadoPago) window.history.replaceState(null, "", vueltaMercadoPago);

const canonicalUrl = localAppUrl(
  window.location.href,
  import.meta.env.VITE_API_URL ?? "http://localhost:3000/api/v1",
  import.meta.env.DEV,
);
if (canonicalUrl) window.location.replace(canonicalUrl);
else {
  registrarServiceWorker();
  // Link del contador (SISTEMA-151): página pública, sin la app ni sesión.
  const codigoContador = codigoDeLaDireccion(window.location.pathname);
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      {/* Lo último: si falla algo que no es una pantalla (SISTEMA-216). */}
      <Contencion>
        {codigoContador ? (
          <InvitacionContador codigo={codigoContador} />
        ) : (
          <BrowserRouter>
            <App />
            <VersionNuevaAviso />
          </BrowserRouter>
        )}
      </Contencion>
    </StrictMode>,
  );
}
