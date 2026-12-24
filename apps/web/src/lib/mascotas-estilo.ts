import {
  Bath,
  Bug,
  Microscope,
  Scissors,
  Stethoscope,
  Syringe,
  type LucideIcon,
} from "lucide-react";
import type { TipoDeAtencion } from "@gestion/contracts";

import type { Tono } from "./mascotas";

export const TONOS: Record<Tono, string> = {
  rojo: "bg-rose-50 text-rose-700",
  ambar: "bg-amber-50 text-amber-700",
  verde: "bg-emerald-50 text-emerald-700",
};

export const ICONO_DE_TIPO: Record<TipoDeAtencion, LucideIcon> = {
  CONSULTA: Stethoscope,
  VACUNA: Syringe,
  DESPARASITACION: Bug,
  CIRUGIA: Scissors,
  ESTUDIO: Microscope,
  PELUQUERIA: Bath,
};
