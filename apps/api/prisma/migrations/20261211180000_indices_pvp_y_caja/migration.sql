-- Índices para muchas farmacias en la misma base (SISTEMA-138).

-- Productos que apuntan al mismo remedio: actualización de PVP.
CREATE INDEX "Product_externalReferenceName_externalReferencePresentation_idx"
  ON "Product"("externalReferenceName", "externalReferencePresentation");

-- Cobros de cuenta corriente de una sesión de caja.
CREATE INDEX "CustomerAccountMovement_cashSessionId_idx"
  ON "CustomerAccountMovement"("cashSessionId");
