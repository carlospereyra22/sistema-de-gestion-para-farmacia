-- SISTEMA-132: premios propios. Qué se lleva el cliente o las condiciones,
-- en el premio y en la foto de cada jugada (el cupón no cambia si se edita).
ALTER TABLE "JuegoPremio" ADD COLUMN "descripcion" VARCHAR(200) NOT NULL DEFAULT '';
ALTER TABLE "JuegoJugada" ADD COLUMN "premioDescripcion" VARCHAR(200) NOT NULL DEFAULT '';
