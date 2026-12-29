import { medicamentoDelNombre, prepararIndice } from "./medicamento-por-nombre";
import { indexarClaves } from "./principio-activo";

const indice = prepararIndice(
  indexarClaves([
    "diclofenac",
    "diclofenac sodico",
    "escitalopram",
    "carbamazepina",
    "loratadina",
    "losartan",
    "losartan+hidroclorot.",
    "hidroclorot.",
    "amoxicilina+clavulanico,ac.",
    "ibuprofeno",
    "lidocaina",
    "paracetamol",
    "magnesio",
    "producto cosmetico",
  ]),
  ["Vent 3", "Denver Farma", "Lafedar", "Raffo"],
);
const leer = (nombre: string) => medicamentoDelNombre(nombre, indice);

describe("medicamento por el nombre (SISTEMA-221)", () => {
  it.each([
    ["DICLOFENAC 100 MG X 15 CAPS- VENT 3", "Diclofenac", "100 mg", "Cápsulas"],
    [
      "ESCITALOPRAM 10 MG X 10 COMP. VANNIER",
      "Escitalopram",
      "10 mg",
      "Comprimidos",
    ],
    [
      "CARBAMAZEPINA 200 MG X 10 COMP. DENVER FARMA",
      "Carbamazepina",
      "200 mg",
      "Comprimidos",
    ],
    ["Loratadina 10mg x10", "Loratadina", "10 mg", ""],
    ["IBUPROFENO LAFEDAR 400MG X 10", "Ibuprofeno", "400 mg", ""],
    ["PARACETAMOL RAFFO 1 G COMP X 10", "Paracetamol", "1 g", "Comprimidos"],
    [
      "AMOXICILINA + CLAVULANICO 875/125 MG X 14 COMP",
      "Amoxicilina + clavulanico",
      "875/125 mg",
      "Comprimidos",
    ],
  ])("%s", (nombre, activeIngredient, concentration, pharmaceuticalForm) => {
    expect(leer(nombre)).toEqual({
      activeIngredient,
      concentration,
      pharmaceuticalForm,
    });
  });

  it.each([
    // Otra droga después: no es losartán solo.
    "LOSARTAN 50 MG + HIDROCLOROTIAZIDA 12,5 MG",
    "LOSARTAN 50 MG HIDROCLOROTIAZIDA X 30",
    "LIDOCAINA 2% C/EPINEFRINA",
    // Una marca o una palabra que no se conoce.
    "IBUPROFENO FORTE 600 MG",
    "ACTRON 400 MG X 10",
    // Sin dosis, suplementos, perfumería y ropa.
    "IBUPROFENO X 10",
    "Magnesio 500 mg x 60 caps",
    "Suplemento Magnesio Bisglicinato 500mg 60 Cápsulas",
    "Crema Corporal Nivea Milk 5 En 1 x250ml",
    "Protector Solar Avene FPS50+ 40ml",
    "VESTIDO MALIBU TALLE 1",
    "",
  ])("no adivina: %s", (nombre) => {
    expect(leer(nombre)).toBeNull();
  });
});
