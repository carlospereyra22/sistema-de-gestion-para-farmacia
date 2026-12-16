-- SISTEMA-160: el dueño decide si el contador ve Tesorería o sólo Contabilidad.
-- Los links anteriores la incluían: por defecto, sí.
ALTER TABLE "InvitacionContador" ADD COLUMN "conTesoreria" BOOLEAN NOT NULL DEFAULT true;
