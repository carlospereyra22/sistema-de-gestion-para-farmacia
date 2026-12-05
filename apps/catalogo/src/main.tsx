import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import { AvisoFlotante } from "./aviso-flotante";
import CatalogoPublico from "./catalogo";
// La misma letra que la gestión (SISTEMA-127, como en la droguería).
import "@fontsource-variable/inter";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <CatalogoPublico />
      <AvisoFlotante />
    </BrowserRouter>
  </StrictMode>,
);
