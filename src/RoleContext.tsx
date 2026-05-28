import React, { createContext, useContext, useState, useEffect } from 'react';
import { db, type LocalProduct } from './db';
import { isSupabaseConfigured } from './supabaseClient';

export type UserRole = 'administrador' | 'vendedor';

interface RoleContextType {
  role: UserRole;
  cajeroNombre: string;
  isOnline: boolean;
  pendingSalesCount: number;
  whatsappWebhookUrl: string;
  whatsappPhone: string;
  whatsappApikey: string;
  isDemoMode: boolean;
  activeAlerts: string[]; // List of product IDs with low stock
  login: (nombre: string, selectedRole: UserRole) => Promise<boolean>;
  logout: () => Promise<void>;
  updateWebhookUrl: (url: string) => Promise<void>;
  updateWhatsappPhoneSettings: (phone: string, apikey: string) => Promise<void>;
  triggerStockAlert: (product: LocalProduct, currentStock: number) => Promise<void>;
  syncSales: () => Promise<void>;
  refreshPendingCount: () => Promise<void>;
}

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export const RoleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [role, setRole] = useState<UserRole>('vendedor');
  const [cajeroNombre, setCajeroNombre] = useState('');
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingSalesCount, setPendingSalesCount] = useState(0);
  const [whatsappWebhookUrl, setWhatsappWebhookUrl] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [whatsappApikey, setWhatsappApikey] = useState('');
  const [activeAlerts, setActiveAlerts] = useState<string[]>([]);
  const isDemoMode = !isSupabaseConfigured;

  // Track online/offline status
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      // Auto-trigger sync when back online
      syncSales();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Initialize context from database settings
  useEffect(() => {
    const loadSession = async () => {
      const storedRole = await db.app_settings.get('role');
      const storedCajero = await db.app_settings.get('cajero_nombre');
      const storedWebhook = await db.app_settings.get('whatsapp_webhook');
      const storedPhone = await db.app_settings.get('whatsapp_phone');
      const storedApikey = await db.app_settings.get('whatsapp_apikey');

      if (storedRole) setRole(storedRole.value as UserRole);
      if (storedCajero) setCajeroNombre(storedCajero.value as string);
      if (storedWebhook) setWhatsappWebhookUrl(storedWebhook.value as string);

      if (storedPhone) {
        setWhatsappPhone(storedPhone.value as string);
      } else {
        const defaultPhone = '+5219515035167';
        setWhatsappPhone(defaultPhone);
        await db.app_settings.put({ key: 'whatsapp_phone', value: defaultPhone });
      }

      if (storedApikey) {
        setWhatsappApikey(storedApikey.value as string);
      }

      // Initial count of pending sales
      refreshPendingCount();

      // Check current alerts on load
      checkInitialAlerts();
    };

    loadSession();
  }, []);

  const refreshPendingCount = async () => {
    const count = await db.sales_queue.count();
    setPendingSalesCount(count);
  };

  const checkInitialAlerts = async () => {
    const products = await db.products.toArray();
    const lowStockIds = products
      .filter((p) => p.stock <= p.stock_minimo_alerta)
      .map((p) => p.id);
    setActiveAlerts(lowStockIds);
  };

  const login = async (nombre: string, selectedRole: UserRole) => {
    if (!nombre.trim()) return false;
    setRole(selectedRole);
    setCajeroNombre(nombre);
    
    await db.app_settings.put({ key: 'role', value: selectedRole });
    await db.app_settings.put({ key: 'cajero_nombre', value: nombre });
    return true;
  };

  const logout = async () => {
    setRole('vendedor');
    setCajeroNombre('');
    await db.app_settings.delete('role');
    await db.app_settings.delete('cajero_nombre');
  };

  const updateWebhookUrl = async (url: string) => {
    setWhatsappWebhookUrl(url);
    await db.app_settings.put({ key: 'whatsapp_webhook', value: url });
  };

  const updateWhatsappPhoneSettings = async (phone: string, apikey: string) => {
    setWhatsappPhone(phone);
    setWhatsappApikey(apikey);
    await db.app_settings.put({ key: 'whatsapp_phone', value: phone });
    await db.app_settings.put({ key: 'whatsapp_apikey', value: apikey });
  };

  // Sync offline queue to Supabase
  const syncSales = async () => {
    if (!isOnline || isDemoMode) return;
    const { syncOfflineSales } = await import('./db');
    await syncOfflineSales();
    refreshPendingCount();
  };

  // low stock automation triggers (Visual + Push + WhatsApp)
  const triggerStockAlert = async (product: LocalProduct, currentStock: number) => {
    if (currentStock > product.stock_minimo_alerta) {
      // Remove alert if stock has been refilled
      setActiveAlerts((prev) => prev.filter((id) => id !== product.id));
      return;
    }

    // 1. Visual trigger: add to alerts list
    if (!activeAlerts.includes(product.id)) {
      setActiveAlerts((prev) => [...prev, product.id]);
    }

    // 2. Web Push Notification via Service Worker
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.ready;
          reg.showNotification(`⚠️ Stock Crítico: ${product.nombre}`, {
            body: `Quedan únicamente ${currentStock} unidades (Mínimo: ${product.stock_minimo_alerta}).`,
            icon: '/icon.svg',
            badge: '/icon.svg',
            vibrate: [200, 100, 200]
          } as any);
        } else {
          new Notification(`⚠️ Stock Crítico: ${product.nombre}`, {
            body: `Quedan únicamente ${currentStock} unidades (Mínimo: ${product.stock_minimo_alerta}).`
          });
        }
      } catch (err) {
        console.error('Error al disparar notificación Push:', err);
      }
    }

    // 3. WhatsApp Direct CallMeBot API trigger
    if (whatsappPhone) {
      try {
        const apikeyToUse = whatsappApikey || '999999';
        const textMessage = `⚠️ *CyberPOS - Stock Crítico* ⚠️\n\nEl producto *${product.nombre}* tiene stock crítico de *${currentStock}* unidades (Mínimo requerido: ${product.stock_minimo_alerta}).`;
        const callmebotUrl = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(whatsappPhone)}&text=${encodeURIComponent(textMessage)}&apikey=${apikeyToUse}`;
        
        await fetch(callmebotUrl, { mode: 'no-cors' });
        console.log(`[WhatsApp CallMeBot] Alerta de stock enviada a ${whatsappPhone}`);
      } catch (err) {
        console.error('Error al enviar WhatsApp CallMeBot:', err);
      }
    }

    // 4. WhatsApp Integration webhook trigger
    if (whatsappWebhookUrl) {
      try {
        await fetch(whatsappWebhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'low_stock',
            product_name: product.nombre,
            current_stock: currentStock,
            min_stock: product.stock_minimo_alerta,
            timestamp: new Date().toISOString()
          })
        });
        console.log(`[WhatsApp Webhook] Alerta enviada para ${product.nombre}`);
      } catch (err) {
        console.error('Error al enviar Webhook de WhatsApp:', err);
      }
    }

    if (!whatsappPhone && !whatsappWebhookUrl) {
      console.log(`[SIMULACIÓN WHATSAPP] Alerta para el dueño: "${product.nombre}" tiene stock de ${currentStock} (mínimo ${product.stock_minimo_alerta}).`);
    }
  };

  return (
    <RoleContext.Provider
      value={{
        role,
        cajeroNombre,
        isOnline,
        pendingSalesCount,
        whatsappWebhookUrl,
        whatsappPhone,
        whatsappApikey,
        isDemoMode,
        activeAlerts,
        login,
        logout,
        updateWebhookUrl,
        updateWhatsappPhoneSettings,
        triggerStockAlert,
        syncSales,
        refreshPendingCount,
      }}
    >
      {children}
    </RoleContext.Provider>
  );
};

export const useRole = () => {
  const context = useContext(RoleContext);
  if (!context) {
    throw new Error('useRole must be used within a RoleProvider');
  }
  return context;
};
