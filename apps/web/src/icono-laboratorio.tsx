import { Award, FlaskConical, type LucideProps } from "lucide-react";
import { useModulo } from "./lib/empresas";

/** El matraz es de farmacia: donde el laboratorio es la marca va otro (SISTEMA-192). */
export function IconoLaboratorio(props: LucideProps) {
  const Icono = useModulo("MEDICAMENTOS") ? FlaskConical : Award;
  return <Icono {...props} />;
}
