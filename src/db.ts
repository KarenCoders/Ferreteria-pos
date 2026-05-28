import Dexie, { type Table } from 'dexie';
import { supabase, isSupabaseConfigured } from './supabaseClient';

export interface LocalProduct {
  id: string; // UUID from Supabase or generated locally
  codigo_barras: string;
  nombre: string;
  categoria: string;
  precio_compra: number;
  precio_venta: number;
  stock: number;
  stock_minimo_alerta: number;
  updated_at: string;
}

export interface LocalSaleItem {
  producto_id: string;
  nombre: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
  cantidad_devuelta?: number; // Defaults to 0 or undefined
}

export interface LocalSale {
  id: string;
  folio?: number;
  cajero_nombre: string;
  fecha: string;
  metodo_pago: 'Efectivo' | 'Tarjeta' | 'Transferencia';
  total: number;
  items: LocalSaleItem[];
  sincronizado_offline: boolean;
  efectivo_recibido?: number;
  cambio?: number;
  estado?: 'Completada' | 'Devuelta' | 'Parcialmente Devuelta';
}

export interface AppSetting {
  key: string;
  value: any;
}

class CyberPOSDatabase extends Dexie {
  products!: Table<LocalProduct>;
  sales_queue!: Table<{ id: string; venta: LocalSale; created_at: number }>;
  sales_history!: Table<LocalSale>;
  app_settings!: Table<AppSetting>;

  constructor() {
    super('cyberpos_db');
    this.version(1).stores({
      products: 'id, codigo_barras, nombre, categoria, stock',
      sales_queue: 'id, created_at',
      sales_history: 'id, folio, cajero_nombre, fecha, metodo_pago',
      app_settings: 'key',
    });
  }
}

export const db = new CyberPOSDatabase();

// Seed initial products if database is empty
export const seedProducts = async () => {
  const count = await db.products.count();
  if (count === 0) {
    const mockProducts: LocalProduct[] = [
      {
        id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        codigo_barras: '7501206670012',
        nombre: 'Martillo de Uña Galv. Truper 16oz',
        categoria: 'Herramientas Manuales',
        precio_compra: 85.00,
        precio_venta: 145.00,
        stock: 12,
        stock_minimo_alerta: 4,
        updated_at: new Date().toISOString()
      },
      {
        id: 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
        codigo_barras: '7501206670029',
        nombre: 'Destornillador Phillips 1/4" x 4"',
        categoria: 'Herramientas Manuales',
        precio_compra: 35.00,
        precio_venta: 65.00,
        stock: 3, // Low stock by default for testing visual alerts
        stock_minimo_alerta: 5,
        updated_at: new Date().toISOString()
      },
      {
        id: 'c2eebc99-9c0b-4ef8-bb6d-6bb9bd380a33',
        codigo_barras: '7501206670036',
        nombre: 'Cinta Métrica Profesional 5m Lufkin',
        categoria: 'Medición',
        precio_compra: 55.00,
        precio_venta: 99.00,
        stock: 15,
        stock_minimo_alerta: 3,
        updated_at: new Date().toISOString()
      },
      {
        id: 'd3eebc99-9c0b-4ef8-bb6d-6bb9bd380a44',
        codigo_barras: '7501206670043',
        nombre: 'Pinzas de Presión 10" Irwin Vise-Grip',
        categoria: 'Herramientas Manuales',
        precio_compra: 180.00,
        precio_venta: 290.00,
        stock: 2, // Low stock
        stock_minimo_alerta: 4,
        updated_at: new Date().toISOString()
      },
      {
        id: 'e4eebc99-9c0b-4ef8-bb6d-6bb9bd380a55',
        codigo_barras: '7501206670050',
        nombre: 'Taladro Percutor Dewalt 20V Max',
        categoria: 'Herramientas Eléctricas',
        precio_compra: 1850.00,
        precio_venta: 2699.00,
        stock: 6,
        stock_minimo_alerta: 2,
        updated_at: new Date().toISOString()
      },
      {
        id: 'f5eebc99-9c0b-4ef8-bb6d-6bb9bd380a66',
        codigo_barras: '7501206670067',
        nombre: 'Disco de Corte Metal 4 1/2" Dewalt',
        categoria: 'Abrasivos',
        precio_compra: 14.50,
        precio_venta: 28.00,
        stock: 45,
        stock_minimo_alerta: 10,
        updated_at: new Date().toISOString()
      },
      {
        id: 'a6eebc99-9c0b-4ef8-bb6d-6bb9bd380a77',
        codigo_barras: '7501206670074',
        nombre: 'Flexómetro 8m Heavy Duty Stanley',
        categoria: 'Medición',
        precio_compra: 90.00,
        precio_venta: 160.00,
        stock: 8,
        stock_minimo_alerta: 3,
        updated_at: new Date().toISOString()
      },
      {
        id: 'b7eebc99-9c0b-4ef8-bb6d-6bb9bd380a88',
        codigo_barras: '7501206670081',
        nombre: 'Llave Ajustable (Perica) 8" Urrea Chrome',
        categoria: 'Herramientas Manuales',
        precio_compra: 110.00,
        precio_venta: 195.00,
        stock: 1, // Critically low stock
        stock_minimo_alerta: 3,
        updated_at: new Date().toISOString()
      },
      {
        id: 'c8eebc99-9c0b-4ef8-bb6d-6bb9bd380a99',
        codigo_barras: '7501206670098',
        nombre: 'Clavos Galvanizados para Madera 2" (1kg)',
        categoria: 'Fijaciones',
        precio_compra: 40.00,
        precio_venta: 75.00,
        stock: 25,
        stock_minimo_alerta: 5,
        updated_at: new Date().toISOString()
      },
      {
        id: 'd9eebc99-9c0b-4ef8-bb6d-6bb9bd380b00',
        codigo_barras: '7501206670104',
        nombre: 'Pintura Aerosol Negro Mate Rust-Oleum',
        categoria: 'Pinturas',
        precio_compra: 68.00,
        precio_venta: 115.00,
        stock: 14,
        stock_minimo_alerta: 4,
        updated_at: new Date().toISOString()
      }
    ];
    await db.products.bulkAdd(mockProducts);
  }
};

// Sync queue with Supabase
export const syncOfflineSales = async (): Promise<{ success: boolean; count: number; error?: string }> => {
  if (!isSupabaseConfigured) {
    return { success: false, count: 0, error: 'Supabase no está configurado.' };
  }

  const queueItems = await db.sales_queue.toArray();
  if (queueItems.length === 0) {
    return { success: true, count: 0 };
  }

  let syncedCount = 0;
  
  try {
    for (const item of queueItems) {
      const { venta } = item;
      
      // 1. Insert into 'ventas'
      const { error: ventaError } = await supabase
        .from('ventas')
        .insert([{
          id: venta.id,
          cajero_nombre: venta.cajero_nombre,
          fecha: venta.fecha,
          metodo_pago: venta.metodo_pago,
          total: venta.total,
          sincronizado_offline: true
        }]);

      if (ventaError) throw ventaError;

      // 2. Insert details into 'detalle_ventas'
      const saleDetails = venta.items.map((cartItem) => ({
        venta_id: venta.id,
        producto_id: cartItem.producto_id,
        cantidad: cartItem.cantidad,
        precio_unitario: cartItem.precio_unitario,
        subtotal: cartItem.subtotal
      }));

      const { error: detailsError } = await supabase
        .from('detalle_ventas')
        .insert(saleDetails);

      if (detailsError) throw detailsError;

      // 3. Mark as synced locally in history
      await db.sales_history.update(venta.id, { sincronizado_offline: false });
      
      // 4. Remove from offline queue
      await db.sales_queue.delete(item.id);
      
      syncedCount++;
    }

    return { success: true, count: syncedCount };
  } catch (error: any) {
    console.error('Error al sincronizar ventas offline:', error);
    return { success: false, count: syncedCount, error: error.message || 'Error de red' };
  }
};

// Seed products right away
seedProducts().catch(console.error);
