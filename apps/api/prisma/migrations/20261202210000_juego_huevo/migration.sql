-- SISTEMA-132: el tragamonedas se cambia por el huevo sorpresa (pedido del
-- usuario: hacía acordar al casino). Los juegos que ya eran tragamonedas
-- pasan a ser huevo; las jugadas no cambian.
ALTER TYPE "JuegoTipo" RENAME VALUE 'TRAGAMONEDAS' TO 'HUEVO';

-- Interruptor de todo el módulo: mostrar o no el apartado Juegos en el
-- catálogo (pedido del usuario). Por defecto se muestra.
ALTER TABLE "JuegosConfiguracion" ADD COLUMN "juegosVisibles" BOOLEAN NOT NULL DEFAULT true;
