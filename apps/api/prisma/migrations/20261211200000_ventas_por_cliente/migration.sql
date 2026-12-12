-- "Todos mis movimientos" del catálogo online (SISTEMA-139): las compras de un
-- cliente, de la más nueva a la más vieja, sin recorrer todas las ventas.
CREATE INDEX "Sale_organizationId_customerId_completedAt_idx" ON "Sale"("organizationId", "customerId", "completedAt");
