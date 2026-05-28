-- =====================================================================
-- ESQUEMA DE BASE DE DATOS PARA CYBERPOS (FERRETERÍA)
-- Copia y pega este script en el editor SQL de tu panel de Supabase
-- =====================================================================

-- 1. Tabla de Ventas (Transacciones Generales)
CREATE TABLE IF NOT EXISTS public.ventas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cajero_nombre TEXT NOT NULL,
    fecha TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    metodo_pago TEXT NOT NULL CHECK (metodo_pago IN ('Efectivo', 'Tarjeta', 'Transferencia')),
    total NUMERIC(12, 2) NOT NULL CHECK (total >= 0),
    sincronizado_offline BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Tabla de Detalles de Ventas (Carrito Desglosado por Producto)
CREATE TABLE IF NOT EXISTS public.detalle_ventas (
    id BIGSERIAL PRIMARY KEY,
    venta_id UUID NOT NULL REFERENCES public.ventas(id) ON DELETE CASCADE,
    producto_id TEXT NOT NULL, -- Almacena UUID o el código de barras
    cantidad INTEGER NOT NULL CHECK (cantidad > 0),
    precio_unitario NUMERIC(10, 2) NOT NULL CHECK (precio_unitario >= 0),
    subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Habilitar Row Level Security (RLS) en ambas tablas
ALTER TABLE public.ventas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.detalle_ventas ENABLE ROW LEVEL SECURITY;

-- Crear políticas de acceso permisivas para la simulación del Punto de Venta (POS)
-- Nota: Puedes restringir estas políticas usando auth.uid() en producción

-- Políticas para 'ventas'
CREATE POLICY "Permitir lectura libre de ventas"
    ON public.ventas FOR SELECT
    USING (true);

CREATE POLICY "Permitir inserción de ventas"
    ON public.ventas FOR INSERT
    WITH CHECK (true);

-- Políticas para 'detalle_ventas'
CREATE POLICY "Permitir lectura libre de detalle de ventas"
    ON public.detalle_ventas FOR SELECT
    USING (true);

CREATE POLICY "Permitir inserción de detalle de ventas"
    ON public.detalle_ventas FOR INSERT
    WITH CHECK (true);

-- Indices para optimización de reportes analíticos
CREATE INDEX IF NOT EXISTS idx_ventas_fecha ON public.ventas(fecha);
CREATE INDEX IF NOT EXISTS idx_detalle_venta_id ON public.detalle_ventas(venta_id);
