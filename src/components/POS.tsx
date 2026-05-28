import React, { useState, useEffect, useRef } from 'react';
import { db, type LocalProduct, type LocalSale, type LocalSaleItem } from '../db';
import { useRole } from '../RoleContext';
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  Barcode,
  Keyboard,
  Printer,
  ChevronRight,
  DollarSign
} from 'lucide-react';

export const POS: React.FC = () => {
  const {
    cajeroNombre,
    isOnline,
    isDemoMode,
    triggerStockAlert,
    refreshPendingCount
  } = useRole();

  // Search and inventory states
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocalProduct[]>([]);
  const [cart, setCart] = useState<Array<{ product: LocalProduct; quantity: number }>>([]);
  const [paymentMethod, setPaymentMethod] = useState<'Efectivo' | 'Tarjeta' | 'Transferencia'>('Efectivo');
  
  // Checkout calculators
  const [cashReceived, setCashReceived] = useState('');
  const [discount, setDiscount] = useState(''); // Discount percentage
  const [change, setChange] = useState<number | null>(null);
  const [checkoutSuccess, setCheckoutSuccess] = useState(false);
  const [lastCompletedSale, setLastCompletedSale] = useState<LocalSale | null>(null);
  
  // Refs
  const searchInputRef = useRef<HTMLInputElement>(null);
  const checkoutBtnRef = useRef<HTMLButtonElement>(null);
  
  // Keyboard barcode scanner buffer
  const barcodeBuffer = useRef<string>('');
  const lastKeyTime = useRef<number>(0);

  // Focus search input by default and bind hotkeys
  useEffect(() => {
    if (searchInputRef.current) {
      searchInputRef.current.focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      // Hotkeys: F4 (Focus search), F2 (Pay), Esc (Clear cart)
      if (e.key === 'F4') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F2') {
        e.preventDefault();
        checkoutBtnRef.current?.click();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        clearCart();
      }
      
      // USB Barcode scanner listener
      // USB Scanners send characters very quickly (less than 30ms between keys) followed by an 'Enter' key.
      const currentTime = Date.now();
      
      if (e.key === 'Enter') {
        // If buffer has content, process it as a barcode
        if (barcodeBuffer.current.length > 3) {
          e.preventDefault();
          const code = barcodeBuffer.current;
          barcodeBuffer.current = '';
          handleBarcodeScanned(code);
        }
      } else if (e.key.length === 1) {
        // Determine if this character is part of a fast scan sequence
        if (currentTime - lastKeyTime.current < 45) {
          barcodeBuffer.current += e.key;
        } else {
          // If the pause was too long, reset the buffer and start new
          barcodeBuffer.current = e.key;
        }
        lastKeyTime.current = currentTime;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cart, searchQuery]);

  // Execute database search on query change
  useEffect(() => {
    const searchDb = async () => {
      if (!searchQuery.trim()) {
        setSearchResults([]);
        return;
      }

      const query = searchQuery.toLowerCase();
      
      // Search in Dexie local products
      const products = await db.products
        .filter((p) => {
          return (
            p.nombre.toLowerCase().includes(query) ||
            p.codigo_barras.includes(query) ||
            p.categoria.toLowerCase().includes(query)
          );
        })
        .toArray();

      setSearchResults(products);
    };

    const delayDebounce = setTimeout(searchDb, 150);
    return () => clearTimeout(delayDebounce);
  }, [searchQuery]);

  // Process a barcode scanned by keyboard listener or manually entered
  const handleBarcodeScanned = async (code: string) => {
    const cleanCode = code.trim();
    const product = await db.products.where('codigo_barras').equals(cleanCode).first();
    
    if (product) {
      addToCart(product);
      setSearchQuery('');
    } else {
      // Temporary alert for demo
      alert(`Producto con código "${cleanCode}" no encontrado.`);
    }
  };

  const addToCart = (product: LocalProduct) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        // Check local stock limits
        if (existing.quantity >= product.stock) {
          alert(`No hay suficiente stock. Solo quedan ${product.stock} unidades de "${product.nombre}".`);
          return prev;
        }
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      } else {
        if (product.stock < 1) {
          alert(`El producto "${product.nombre}" no tiene stock disponible.`);
          return prev;
        }
        return [...prev, { product, quantity: 1 }];
      }
    });
    setSearchResults([]);
    setSearchQuery('');
    searchInputRef.current?.focus();
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart((prev) => {
      return prev
        .map((item) => {
          if (item.product.id === productId) {
            const newQty = item.quantity + delta;
            
            // Check stock limits when incrementing
            if (delta > 0 && newQty > item.product.stock) {
              alert(`Solo quedan ${item.product.stock} unidades en stock.`);
              return item;
            }
            
            return { ...item, quantity: newQty };
          }
          return item;
        })
        .filter((item) => item.quantity > 0);
    });
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setChange(null);
    setCashReceived('');
    setDiscount('');
    setCheckoutSuccess(false);
  };

  // Pricing calculations
  const subtotal = cart.reduce((sum, item) => sum + item.product.precio_venta * item.quantity, 0);
  const discountVal = discount ? parseFloat(discount) : 0;
  const discountAmount = subtotal * (discountVal / 100);
  const iva = (subtotal - discountAmount) * 0.16; // 16% IVA MXN
  const total = subtotal - discountAmount + iva;

  // Change drawer calculation
  useEffect(() => {
    if (paymentMethod !== 'Efectivo') {
      setChange(0);
      return;
    }
    const cash = parseFloat(cashReceived);
    if (!isNaN(cash) && cash >= total) {
      setChange(cash - total);
    } else {
      setChange(null);
    }
  }, [cashReceived, total, paymentMethod]);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    if (paymentMethod === 'Efectivo') {
      const cash = parseFloat(cashReceived);
      if (isNaN(cash) || cash < total) {
        alert('Efectivo recibido es menor que el total de la venta.');
        return;
      }
    }

    try {
      const newSaleId = crypto.randomUUID();
      const saleItems: LocalSaleItem[] = cart.map((item) => ({
        producto_id: item.product.id,
        nombre: item.product.nombre,
        cantidad: item.quantity,
        precio_unitario: item.product.precio_venta,
        subtotal: item.product.precio_venta * item.quantity
      }));

      // Generate the sale payload
      const salePayload: LocalSale = {
        id: newSaleId,
        cajero_nombre: cajeroNombre || 'Caja Auxiliar',
        fecha: new Date().toISOString(),
        metodo_pago: paymentMethod,
        total: parseFloat(total.toFixed(2)),
        items: saleItems,
        sincronizado_offline: false,
        efectivo_recibido: paymentMethod === 'Efectivo' ? parseFloat(cashReceived) : undefined,
        cambio: paymentMethod === 'Efectivo' && change !== null ? change : undefined,
        estado: 'Completada'
      };

      // 1. Deduct stock in IndexedDB and check stock alerts
      for (const item of cart) {
        const newStock = Math.max(0, item.product.stock - item.quantity);
        await db.products.update(item.product.id, { stock: newStock });
        
        // Dispatch visual push alerts
        await triggerStockAlert(item.product, newStock);
      }

      // 2. Try to send online, if fails queue offline
      let isSynced = false;
      if (isOnline && !isDemoMode) {
        const { supabase } = await import('../supabaseClient');
        try {
          // Write to ventas table
          const { error: saleErr } = await supabase.from('ventas').insert([{
            id: newSaleId,
            cajero_nombre: salePayload.cajero_nombre,
            fecha: salePayload.fecha,
            metodo_pago: salePayload.metodo_pago,
            total: salePayload.total,
            sincronizado_offline: false
          }]);

          if (saleErr) throw saleErr;

          // Write to details table
          const saleDetails = saleItems.map((si) => ({
            venta_id: newSaleId,
            producto_id: si.producto_id,
            cantidad: si.cantidad,
            precio_unitario: si.precio_unitario,
            subtotal: si.subtotal
          }));

          const { error: detailsErr } = await supabase.from('detalle_ventas').insert(saleDetails);
          if (detailsErr) throw detailsErr;

          isSynced = true;
          console.log('[SUPABASE] Venta guardada directamente en la nube');
        } catch (dbErr) {
          console.warn('[OFFLINE FALLBACK] Falló la conexión con Supabase. Guardando en cola local.', dbErr);
        }
      }

      // 3. Save to local history
      salePayload.sincronizado_offline = !isSynced;
      await db.sales_history.put(salePayload);

      // 4. Save to offline queue if not synchronized
      if (!isSynced) {
        await db.sales_queue.put({
          id: newSaleId,
          venta: salePayload,
          created_at: Date.now()
        });
      }

      setLastCompletedSale(salePayload);
      setCheckoutSuccess(true);
      refreshPendingCount();

      // Automatically pop print dialog for receipts
      setTimeout(() => {
        window.print();
      }, 350);

    } catch (err) {
      console.error('Error en checkout:', err);
      alert('Ocurrió un error al procesar el pago.');
    }
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 font-sans">
      
      {/* Dynamic layout responsive grid (Cart vs search) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Side: Search and Scanner interface */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Barcode listener alert panel */}
          <div className="transition-all duration-300 rounded-xl p-4 flex items-center justify-between border
            dark:bg-zinc-900/60 dark:border-zinc-800 dark:text-cyan-400 bg-white border-zinc-200 text-cyan-600 shadow-sm">
            <div className="flex items-center gap-2">
              <Barcode className="animate-pulse" size={20} />
              <div className="flex flex-col">
                <span className="text-xs font-bold font-mono">LECTOR DE BARRAS ACTIVO</span>
                <span className="text-[10px] dark:text-zinc-500 text-zinc-400">Escanea cualquier código de barras desde el teclado</span>
              </div>
            </div>
            <span className="text-[10px] font-semibold dark:bg-zinc-950 bg-zinc-100 py-1 px-2 rounded border dark:border-zinc-800 border-zinc-200 flex items-center gap-1 font-mono">
              <Keyboard size={10} /> F4: Buscar | F2: Cobrar
            </span>
          </div>

          {/* Search box */}
          <div className="relative">
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none dark:text-zinc-500 text-zinc-400">
                <Search size={18} />
              </span>
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Buscar por Nombre, Categoría o Código de Barras... (presiona F4)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim() !== '') {
                    // Try to evaluate manual code scan if it's purely digits
                    if (/^\d+$/.test(searchQuery)) {
                      e.preventDefault();
                      handleBarcodeScanned(searchQuery);
                    }
                  }
                }}
                className="w-full pl-10 pr-4 py-3.5 rounded-xl border focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all duration-200 text-sm
                  dark:bg-zinc-900 dark:border-zinc-800 dark:text-white dark:focus:border-cyan-500 dark:placeholder-zinc-600
                  bg-white border-zinc-200 text-zinc-800 focus:border-cyan-500 placeholder-zinc-400 shadow-sm"
              />
            </div>

            {/* Live Search Results Drops */}
            {searchResults.length > 0 && (
              <div className="absolute left-0 right-0 mt-2 max-h-72 overflow-y-auto rounded-xl border z-20 shadow-xl transition-all duration-200
                dark:bg-zinc-900 dark:border-zinc-800 bg-white border-zinc-200 divide-y dark:divide-zinc-850 divide-zinc-100">
                {searchResults.map((product) => {
                  const isLowStock = product.stock <= product.stock_minimo_alerta;
                  return (
                    <button
                      key={product.id}
                      onClick={() => addToCart(product)}
                      className="w-full px-4 py-3 text-left hover:dark:bg-zinc-800 hover:bg-zinc-50 transition-colors flex items-center justify-between group"
                    >
                      <div className="flex flex-col pr-4">
                        <span className="text-sm font-semibold dark:text-zinc-100 text-zinc-800 group-hover:text-cyan-500 transition-colors">
                          {product.nombre}
                        </span>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] font-mono dark:text-zinc-500 text-zinc-400 flex items-center gap-1">
                            <Barcode size={10} /> {product.codigo_barras}
                          </span>
                          <span className="text-[10px] uppercase font-bold dark:text-cyan-600 text-cyan-600 dark:bg-cyan-950/20 bg-cyan-50 px-1.5 py-0.5 rounded">
                            {product.categoria}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 text-right">
                        <div className="flex flex-col">
                          <span className="text-sm font-extrabold text-emerald-500 font-mono">
                            ${product.precio_venta.toFixed(2)}
                          </span>
                          <span className={`text-[10px] font-semibold mt-0.5 ${isLowStock ? 'text-red-500 animate-pulse' : 'dark:text-zinc-400 text-zinc-500'}`}>
                            Stock: {product.stock}
                          </span>
                        </div>
                        <ChevronRight size={16} className="dark:text-zinc-700 text-zinc-400 group-hover:translate-x-1 transition-transform" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Sale items in catalog grid */}
          <div className="rounded-2xl p-6 border transition-colors duration-300 dark:bg-zinc-900/40 dark:border-zinc-800/80 bg-white border-zinc-200 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-4 flex items-center gap-2 font-mono">
              <ShoppingCart size={15} className="text-cyan-500" /> Carrito de Venta
            </h2>
            
            {cart.length === 0 ? (
              <div className="text-center py-12 flex flex-col items-center justify-center text-zinc-400 dark:text-zinc-600">
                <ShoppingCart size={48} className="stroke-[1.5] mb-3 opacity-60" />
                <p className="text-sm font-medium">El carrito está vacío</p>
                <p className="text-xs mt-1">Escanea un producto o búscalo arriba para empezar</p>
              </div>
            ) : (
              <div className="divide-y dark:divide-zinc-800 divide-zinc-100 overflow-y-auto max-h-[360px] pr-2">
                {cart.map((item) => {
                  const itemSubtotal = item.product.precio_venta * item.quantity;
                  return (
                    <div key={item.product.id} className="py-3 flex items-center justify-between">
                      <div className="flex flex-col pr-4 flex-1">
                        <span className="text-sm font-bold dark:text-white text-zinc-800">
                          {item.product.nombre}
                        </span>
                        <span className="text-xs font-mono dark:text-zinc-500 text-zinc-400 mt-0.5">
                          ${item.product.precio_venta.toFixed(2)} c/u
                        </span>
                      </div>

                      <div className="flex items-center gap-4">
                        {/* Incrementor buttons */}
                        <div className="flex items-center rounded-lg border dark:bg-zinc-950 dark:border-zinc-800 bg-zinc-50 border-zinc-200">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.product.id, -1)}
                            className="p-1.5 dark:text-zinc-400 dark:hover:text-white text-zinc-500 hover:text-zinc-950 transition-colors focus:outline-none"
                            aria-label="Disminuir cantidad"
                          >
                            <Minus size={13} />
                          </button>
                          <span className="w-8 text-center text-xs font-bold font-mono dark:text-white text-zinc-900">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.product.id, 1)}
                            className="p-1.5 dark:text-zinc-400 dark:hover:text-white text-zinc-500 hover:text-zinc-950 transition-colors focus:outline-none"
                            aria-label="Aumentar cantidad"
                          >
                            <Plus size={13} />
                          </button>
                        </div>

                        {/* Item Total */}
                        <span className="w-20 text-right text-sm font-extrabold font-mono dark:text-zinc-200 text-zinc-800">
                          ${itemSubtotal.toFixed(2)}
                        </span>

                        {/* Remove */}
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.product.id)}
                          className="p-1.5 rounded-md dark:text-zinc-600 dark:hover:text-red-400 text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 transition-all focus:outline-none cursor-pointer"
                          aria-label="Eliminar del carrito"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            
            {cart.length > 0 && (
              <div className="mt-4 pt-4 border-t dark:border-zinc-800 border-zinc-200 flex justify-end">
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-xs font-bold text-red-500 dark:hover:text-red-400 hover:text-red-700 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 size={13} /> Limpiar Carrito (Esc)
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Total calculations & checkout preview */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Checkout calculator panel */}
          <div className="rounded-2xl p-6 border transition-all duration-300 dark:bg-zinc-900/80 dark:border-zinc-850 dark:backdrop-blur bg-white border-zinc-200 shadow-lg">
            <h2 className="text-sm font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-5 flex items-center gap-2 font-mono">
              <CreditCard size={15} className="text-cyan-500" /> Proceso de Cobro (F2)
            </h2>

            <form onSubmit={handleCheckout} className="space-y-4">
              
              {/* Payment Select Tabs */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider dark:text-zinc-500 text-zinc-400 mb-2">
                  Método de Pago
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Efectivo', 'Tarjeta', 'Transferencia'] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`py-2 px-2 text-xs font-bold rounded-lg border transition-all duration-200 text-center cursor-pointer
                        ${paymentMethod === method
                          ? 'dark:bg-cyan-950/40 dark:border-cyan-500 dark:text-cyan-400 dark:shadow-[0_0_8px_rgba(6,182,212,0.15)] bg-cyan-50 border-cyan-500 text-cyan-600'
                          : 'dark:bg-zinc-950 dark:border-zinc-850 dark:text-zinc-400 hover:dark:text-zinc-200 bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100'
                        }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              {/* Discount and Cash Input */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="descuento-input" className="block text-xs font-bold uppercase tracking-wider dark:text-zinc-500 text-zinc-400 mb-1.5">
                    Descuento (%)
                  </label>
                  <input
                    id="descuento-input"
                    type="number"
                    min="0"
                    max="100"
                    placeholder="0"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all font-mono text-sm
                      dark:bg-zinc-950 dark:border-zinc-800 dark:text-white dark:focus:border-cyan-500
                      bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500 placeholder-zinc-500"
                  />
                </div>

                {paymentMethod === 'Efectivo' && (
                  <div>
                    <label htmlFor="efectivo-input" className="block text-xs font-bold uppercase tracking-wider dark:text-zinc-500 text-zinc-400 mb-1.5">
                      Efectivo Recibido
                    </label>
                    <input
                      id="efectivo-input"
                      type="number"
                      step="0.01"
                      required
                      placeholder="0.00"
                      value={cashReceived}
                      onChange={(e) => setCashReceived(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all font-mono text-sm
                        dark:bg-zinc-950 dark:border-zinc-800 dark:text-white dark:focus:border-cyan-500
                        bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500 placeholder-zinc-500"
                    />
                  </div>
                )}
              </div>

              {/* Totals Box */}
              <div className="p-4 rounded-xl dark:bg-zinc-950 bg-zinc-55 border dark:border-zinc-850 border-zinc-200 font-mono space-y-2 mt-4">
                <div className="flex justify-between text-xs dark:text-zinc-400 text-zinc-500">
                  <span>Subtotal:</span>
                  <span>${subtotal.toFixed(2)}</span>
                </div>
                {discountVal > 0 && (
                  <div className="flex justify-between text-xs text-red-500">
                    <span>Descuento ({discountVal}%):</span>
                    <span>-${discountAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-xs dark:text-zinc-400 text-zinc-500">
                  <span>IVA (16%):</span>
                  <span>${iva.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-lg font-black dark:text-white text-zinc-950 pt-2 border-t dark:border-zinc-850 border-zinc-200">
                  <span>TOTAL:</span>
                  <span className="text-emerald-500">${total.toFixed(2)}</span>
                </div>
              </div>

              {/* Change Output */}
              {paymentMethod === 'Efectivo' && change !== null && (
                <div className="p-3 rounded-xl border dark:bg-emerald-950/20 dark:border-emerald-900/40 bg-emerald-50 border-emerald-100 flex items-center justify-between font-mono">
                  <span className="text-xs font-bold dark:text-emerald-400 text-emerald-800">CAMBIO A ENTREGAR:</span>
                  <span className="text-lg font-black text-emerald-500">${change.toFixed(2)}</span>
                </div>
              )}

              {/* Checkout submit button */}
              <button
                ref={checkoutBtnRef}
                type="submit"
                disabled={cart.length === 0}
                className="w-full py-3.5 px-4 font-bold rounded-xl transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer
                  dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400 dark:shadow-[0_0_15px_rgba(16,185,129,0.3)]
                  bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <DollarSign size={18} />
                COMPLETAR VENTA (F2)
              </button>
            </form>
          </div>

          {/* Ticket preview (receipt preview area) */}
          {cart.length > 0 && (
            <div className="rounded-2xl p-6 border dark:bg-zinc-900/20 dark:border-zinc-800 bg-zinc-50 border-zinc-200 text-xs font-mono max-h-[300px] overflow-y-auto">
              <h3 className="text-[10px] font-bold uppercase tracking-widest dark:text-zinc-500 text-zinc-400 mb-3 border-b dark:border-zinc-800 border-zinc-200 pb-2">
                Previsualización del Ticket Impreso
              </h3>
              <div className="dark:text-zinc-400 text-zinc-600 space-y-1">
                <div className="text-center font-bold dark:text-white text-zinc-800">FERRETERÍA INDUSTRIAL S.A.</div>
                <div className="text-center text-[10px]">CARRANZA SUR #405, CENTRO</div>
                <div className="border-b dark:border-zinc-800 border-zinc-200 border-dashed my-2"></div>
                <div className="flex justify-between">
                  <span>Atendido por:</span>
                  <span className="font-bold">{cajeroNombre || 'Vendedor'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Fecha:</span>
                  <span>{new Date().toLocaleDateString()}</span>
                </div>
                <div className="border-b dark:border-zinc-800 border-zinc-200 border-dashed my-2"></div>
                
                <table className="w-full text-left">
                  <thead>
                    <tr className="dark:text-zinc-300 text-zinc-700">
                      <th className="font-semibold py-0.5">Cant - Prod</th>
                      <th className="font-semibold text-right py-0.5">Precio</th>
                      <th className="font-semibold text-right py-0.5">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cart.map((item) => (
                      <tr key={item.product.id} className="text-[11px]">
                        <td className="py-0.5 truncate max-w-[120px]">{item.quantity} x {item.product.nombre}</td>
                        <td className="text-right py-0.5">${item.product.precio_venta.toFixed(2)}</td>
                        <td className="text-right py-0.5">${(item.product.precio_venta * item.quantity).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                
                <div className="border-b dark:border-zinc-800 border-zinc-200 border-dashed my-2"></div>
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>${subtotal.toFixed(2)}</span>
                </div>
                {discountVal > 0 && (
                  <div className="flex justify-between text-red-500">
                    <span>Desc. ({discountVal}%):</span>
                    <span>-${discountAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>IVA (16%):</span>
                  <span>${iva.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-black dark:text-white text-zinc-900 text-sm mt-1">
                  <span>TOTAL:</span>
                  <span>${total.toFixed(2)}</span>
                </div>
                <div className="border-b dark:border-zinc-800 border-zinc-200 border-dashed my-2"></div>
                <div className="text-center font-bold tracking-widest text-[9px] mt-2">¡GRACIAS POR SU COMPRA!</div>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Hidden print container. Automatically populated on sale completion or manual click */}
      {(lastCompletedSale || checkoutSuccess) && (
        <div className="print-ticket-container text-black font-mono">
          <div className="text-center font-bold text-[14px]">FERRETERÍA INDUSTRIAL S.A.</div>
          <div className="text-center text-[10px]">CARRANZA SUR #405, CENTRO</div>
          <div className="text-center text-[10px]">TEL: 555-400-0199</div>
          <div className="my-2" style={{ borderBottom: '1px dashed black' }}></div>
          
          <div className="flex justify-between text-[11px]">
            <span>FECHA:</span>
            <span>{lastCompletedSale ? new Date(lastCompletedSale.fecha).toLocaleString() : new Date().toLocaleString()}</span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span>FOLIO:</span>
            <span className="font-bold">
              {lastCompletedSale ? `FOLIO-${String(lastCompletedSale.folio || 'NUEVO').padStart(6, '0')}` : 'FOLIO-000000'}
            </span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span>CAJERO:</span>
            <span className="uppercase">{lastCompletedSale?.cajero_nombre || cajeroNombre}</span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span>PAGO:</span>
            <span className="uppercase">{lastCompletedSale?.metodo_pago || paymentMethod}</span>
          </div>
          
          <div className="my-2" style={{ borderBottom: '1px dashed black' }}></div>
          
          <table className="w-full text-left text-[11px]">
            <thead>
              <tr style={{ borderBottom: '1px solid black' }}>
                <th className="py-0.5">CANT x PRODUCTO</th>
                <th className="text-right py-0.5">P.UNIT</th>
                <th className="text-right py-0.5">SUBT</th>
              </tr>
            </thead>
            <tbody>
              {lastCompletedSale ? (
                lastCompletedSale.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-0.5">{item.cantidad} x {item.nombre}</td>
                    <td className="text-right py-0.5">${item.precio_unitario.toFixed(2)}</td>
                    <td className="text-right py-0.5">${item.subtotal.toFixed(2)}</td>
                  </tr>
                ))
              ) : (
                cart.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-0.5">{item.quantity} x {item.product.nombre}</td>
                    <td className="text-right py-0.5">${item.product.precio_venta.toFixed(2)}</td>
                    <td className="text-right py-0.5">${(item.product.precio_venta * item.quantity).toFixed(2)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <div className="my-2" style={{ borderBottom: '1px dashed black' }}></div>
          
          <div className="flex justify-between text-[11px]">
            <span>SUBTOTAL:</span>
            <span>${(lastCompletedSale ? lastCompletedSale.total / 1.16 : total / 1.16).toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span>IVA (16%):</span>
            <span>${(lastCompletedSale ? (lastCompletedSale.total - lastCompletedSale.total / 1.16) : iva).toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-[13px] font-bold mt-1">
            <span>TOTAL:</span>
            <span>${(lastCompletedSale?.total || total).toFixed(2)}</span>
          </div>
          
          {((lastCompletedSale && lastCompletedSale.metodo_pago === 'Efectivo') || (!lastCompletedSale && paymentMethod === 'Efectivo')) && (
            <div className="mt-1 space-y-0.5 border-t border-black/20 pt-1">
              <div className="flex justify-between text-[11px]">
                <span>EFECTIVO RECIBIDO:</span>
                <span>${(lastCompletedSale?.efectivo_recibido || parseFloat(cashReceived || '0')).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span>CAMBIO ENTREGADO:</span>
                <span>${(lastCompletedSale?.cambio ?? (change || 0)).toFixed(2)}</span>
              </div>
            </div>
          )}
          
          <div className="my-2" style={{ borderBottom: '1px dashed black' }}></div>
          <div className="text-center text-[10px] mt-3 uppercase tracking-wider font-bold">¡GRACIAS POR SU COMPRA!</div>
          <div className="text-center text-[9px] text-gray-500">CONSERVE ESTE TICKET PARA DEVOLUCIONES</div>
          
          <div className="no-print mt-6 flex justify-center">
            <button
              onClick={handlePrintReceipt}
              className="py-2 px-4 bg-zinc-950 text-white font-bold rounded flex items-center gap-1.5 cursor-pointer"
            >
              <Printer size={14} /> Imprimir Copia
            </button>
          </div>
        </div>
      )}
      
      {/* Toast Alert overlay for successful checkout */}
      {checkoutSuccess && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-2xl border transition-all duration-300 text-center space-y-4
            dark:bg-zinc-900 dark:border-zinc-800 dark:text-white bg-white border-zinc-200 text-zinc-900 shadow-2xl">
            <div className="w-16 h-16 rounded-full dark:bg-emerald-950/50 bg-emerald-50 text-emerald-500 flex items-center justify-center mx-auto border dark:border-emerald-800/40 border-emerald-200">
              <Printer size={32} className="animate-bounce" />
            </div>
            <div>
              <h3 className="text-xl font-bold">¡Venta Completada!</h3>
              <p className="text-xs mt-1 dark:text-zinc-400 text-zinc-500">
                La transacción ha sido registrada y el ticket térmico ha sido generado.
              </p>
            </div>

            <button
              onClick={clearCart}
              className="w-full py-3 bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold rounded-xl transition-all duration-200 cursor-pointer"
            >
              NUEVA VENTA (ESC)
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
