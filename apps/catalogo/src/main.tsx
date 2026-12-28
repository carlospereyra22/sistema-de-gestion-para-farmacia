import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import { AvisoFlotante } from "./aviso-flotante";
import CatalogoPublico from "./catalogo";
import { Contencion } from "./contencion";
// La misma letra que la gestión (SISTEMA-127, como en la droguería).
import "@fontsource-variable/inter";
// Las letras que puede elegir la farmacia en su diseño propio (SISTEMA-139).
// Se descargan sólo si una página las usa.
import "@fontsource-variable/montserrat";
import "@fontsource-variable/nunito";
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/roboto-condensed";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Contencion>
      <BrowserRouter>
        <CatalogoPublico />
        <AvisoFlotante />
      </BrowserRouter>
    </Contencion>
  </StrictMode>,
);
