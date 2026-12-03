-- SISTEMA-132: dos juegos más del catálogo (pedido del usuario: al menos
-- cinco): la máquina de pelotitas y el tragamonedas. Sólo agrega valores.
ALTER TYPE "JuegoTipo" ADD VALUE 'GACHAPON';
ALTER TYPE "JuegoTipo" ADD VALUE 'TRAGAMONEDAS';
