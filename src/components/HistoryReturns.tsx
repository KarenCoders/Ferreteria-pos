import React, { useState, useEffect } from 'react';
import { db, type LocalSale } from '../db';
import { Search, Calendar, ChevronRight, AlertTriangle, CheckCircle, Printer } from 'lucide-react';
import { useRole } from '../RoleContext';

export const HistoryReturns: React.FC = () => {
  const { role } = useRole();
  const [sales, setSales] = useState<LocalSale[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSale, setSelectedSale] = useState<LocalSale | null>(null);
  
  // Return policy constraints
  const [returnDaysLimit, setReturnDaysLimit] = useState(30);
  const [isReturnExpired, setIsReturnExpired] = useState(false);
  
  // Return selections states
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({});
  const [returnSuccessMessage, setReturnSuccessMessage] = useState<string | null>(null);

  // Load sales
  const loadSales = async () => {
    const allSales = await db.sales_history.toArray();
    // Sort descending (newest first)
    allSales.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
    setSales(allSales);
  };

  useEffect(() => {
    loadSales();
  }, []);

  const formatFolio = (num: number) => {
    return `FOLIO-${String(num).padStart(6, '0')}`;
  };

  const handleSelectSale = async (sale: LocalSale) => {
    setSelectedSale(sale);
    setReturnSuccessMessage(null);

    // Load return days limit
    const limitSetting = await db.app_settings.get('return_days_limit');
    const limit = limitSetting ? parseInt(limitSetting.value) : 30;
    setReturnDaysLimit(limit);

    // Calculate age in days
    const saleDate = new Date(sale.fecha);
    const diffTime = Math.abs(Date.now() - saleDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    setIsReturnExpired(diffDays > limit);

    // Initialize return inputs to 0
    const initialQty: Record<string, number> = {};
    sale.items.forEach((item) => {
      initialQty[item.producto_id] = 0;
    });
    setReturnQuantities(initialQty);
  };

  const handleQtyChange = (productId: string, val: number, maxQty: number) => {
    setReturnQuantities((prev) => ({
      ...prev,
      [productId]: Math.max(0, Math.min(maxQty, val))
    }));
  };

  const handleConfirmReturn = async () => {
    if (!selectedSale) return;

    let hasAnyReturn = false;
    let allItemsReturned = true;

    // Validate quantities
    for (const item of selectedSale.items) {
      const alreadyReturned = item.cantidad_devuelta || 0;
      const returningNow = returnQuantities[item.producto_id] || 0;
      const totalReturned = alreadyReturned + returningNow;

      if (returningNow > 0) {
        hasAnyReturn = true;
      }
      if (totalReturned < item.cantidad) {
        allItemsReturned = false;
      }
    }

    if (!hasAnyReturn) {
      alert('Por favor selecciona al menos 1 producto para devolver.');
      return;
    }

    try {
      // 1. Restock products in local DB and update sale item quantities
      const updatedItems = await Promise.all(
        selectedSale.items.map(async (item) => {
          const returningNow = returnQuantities[item.producto_id] || 0;
          if (returningNow > 0) {
            // Fetch current product to restock
            const prod = await db.products.get(item.producto_id);
            if (prod) {
              const updatedStock = prod.stock + returningNow;
              await db.products.update(item.producto_id, { stock: updatedStock });
            }
          }

          return {
            ...item,
            cantidad_devuelta: (item.cantidad_devuelta || 0) + returningNow
          };
        })
      );

      // Determine new state
      const newState = allItemsReturned ? 'Devuelta' : 'Parcialmente Devuelta';

      // 2. Save updated sale payload in IndexedDB
      const updatedSalePayload: LocalSale = {
        ...selectedSale,
        items: updatedItems,
        estado: newState,
        // Optional: decrease total sale price by returned subtotal, or keep total and label items
      };

      await db.sales_history.put(updatedSalePayload);
      
      // Update local states
      setSelectedSale(updatedSalePayload);
      setReturnSuccessMessage(`Devolución procesada con éxito. Los productos han sido reabastecidos en el almacén.`);
      
      // Reload sales list
      loadSales();

    } catch (err) {
      console.error(err);
      alert('Ocurrió un error al procesar la devolución.');
    }
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  // Filter sales
  const filteredSales = sales.filter((s) => {
    const q = searchQuery.toLowerCase();
    const folioStr = s.folio ? formatFolio(s.folio).toLowerCase() : '';
    return (
      s.cajero_nombre.toLowerCase().includes(q) ||
      s.metodo_pago.toLowerCase().includes(q) ||
      folioStr.includes(q)
    );
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 font-sans">
      
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 border-b dark:border-zinc-800 border-zinc-200 pb-5">
        <div>
          <h2 className="text-lg font-bold tracking-tight dark:text-white text-zinc-900">
            Historial de Ventas & Devoluciones
          </h2>
          <p className="text-xs dark:text-zinc-500 text-zinc-400 mt-0.5">
            Consulta auditorías de tickets y realiza devoluciones de stock
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none dark:text-zinc-500 text-zinc-400">
            <Search size={14} />
          </span>
          <input
            type="text"
            placeholder="Buscar por Folio o Cajero..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-cyan-500/50 transition-all duration-200 text-xs
              dark:bg-zinc-950 dark:border-zinc-800 dark:text-white dark:focus:border-cyan-500
              bg-white border-zinc-200 text-zinc-800 focus:border-cyan-500 placeholder-zinc-450"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left column: List of transactions */}
        <div className="lg:col-span-7 space-y-4">
          {filteredSales.length === 0 ? (
            <div className="rounded-xl border p-12 text-center dark:bg-zinc-900/20 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm space-y-3">
              <Calendar className="stroke-[1.2] text-zinc-400 dark:text-zinc-650 mx-auto" size={36} />
              <div>
                <h3 className="text-xs font-bold dark:text-white text-zinc-800">No se encontraron ventas</h3>
                <p className="text-[11px] mt-1 dark:text-zinc-500 text-zinc-400">
                  Intenta modificando tu término de búsqueda o procesa una transacción en el mostrador.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border dark:bg-zinc-900/40 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm overflow-hidden divide-y dark:divide-zinc-850 divide-zinc-100">
              {filteredSales.map((sale) => {
                const folioStr = sale.folio ? formatFolio(sale.folio) : 'S/F';
                const dateStr = new Date(sale.fecha).toLocaleString('es-MX', {
                  day: '2-digit',
                  month: '2-digit',
                  year: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit'
                });
                
                return (
                  <button
                    key={sale.id}
                    onClick={() => handleSelectSale(sale)}
                    className={`w-full px-5 py-4 text-left hover:dark:bg-zinc-900 hover:bg-zinc-50/50 transition-colors flex items-center justify-between group
                      ${selectedSale?.id === sale.id ? 'dark:bg-zinc-900/60 bg-zinc-50' : ''}`}
                  >
                    <div className="space-y-1 pr-4">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black font-mono dark:text-cyan-400 text-cyan-600">
                          {folioStr}
                        </span>
                        
                        {sale.estado && sale.estado !== 'Completada' ? (
                          <span className={`text-[9px] font-bold uppercase py-0.5 px-1.5 rounded
                            ${sale.estado === 'Devuelta' 
                              ? 'bg-red-500/10 text-red-500 border border-red-500/20' 
                              : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                            }`}
                          >
                            {sale.estado === 'Devuelta' ? 'DEVUELTA' : 'PART. DEVUELTA'}
                          </span>
                        ) : (
                          <span className="text-[9px] font-semibold dark:text-zinc-500 text-zinc-400">
                            Completada
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[10px] dark:text-zinc-400 text-zinc-500">
                        <span className="font-mono">{dateStr}</span>
                        <span>•</span>
                        <span>Cajero: <strong className="text-zinc-700 dark:text-zinc-300 capitalize">{sale.cajero_nombre}</strong></span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-right shrink-0">
                      <div className="flex flex-col">
                        <span className="text-sm font-extrabold text-emerald-500 font-mono">
                          ${sale.total.toFixed(2)}
                        </span>
                        <span className="text-[9px] dark:text-zinc-500 text-zinc-400 uppercase font-mono">
                          {sale.metodo_pago}
                        </span>
                      </div>
                      <ChevronRight size={14} className="dark:text-zinc-700 text-zinc-400 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right column: Audit receipt preview and return inputs */}
        <div className="lg:col-span-5 space-y-6">
          {selectedSale ? (
            <div className="space-y-6">
              
              {/* Thermal ticket preview layout */}
              <div className="rounded-2xl p-6 border transition-all duration-300 dark:bg-zinc-900/80 dark:border-zinc-850 bg-white border-zinc-200 shadow-lg space-y-4">
                <div className="flex items-center justify-between border-b dark:border-zinc-800 border-zinc-150 pb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 font-mono">
                    Auditoría de Ticket
                  </h3>
                  <button
                    onClick={handlePrintReceipt}
                    className="p-1.5 rounded-lg border dark:bg-zinc-950 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 bg-zinc-50 border-zinc-200 text-zinc-650 hover:bg-zinc-100 flex items-center gap-1 text-[10px] font-mono cursor-pointer"
                  >
                    <Printer size={12} /> Imprimir copia
                  </button>
                </div>

                {/* Ticket Body printable format simulation */}
                <div className="bg-zinc-50 dark:bg-zinc-950 border dark:border-zinc-850 border-zinc-200 rounded-xl p-5 text-xs font-mono dark:text-zinc-300 text-zinc-750 relative overflow-hidden">
                  
                  {/* Status Overlay Stamp */}
                  {selectedSale.estado && selectedSale.estado !== 'Completada' && (
                    <div className="absolute -right-6 top-6 rotate-30 bg-red-600 text-white font-black text-[9px] py-1 px-8 text-center uppercase tracking-widest shadow border border-red-500 z-10 select-none">
                      {selectedSale.estado === 'Devuelta' ? 'DEVUELTO' : 'DEV. PARCIAL'}
                    </div>
                  )}

                  <div className="text-center font-bold dark:text-white text-zinc-950">FERRETERÍA INDUSTRIAL S.A.</div>
                  <div className="text-center text-[10px] dark:text-zinc-500 text-zinc-450">CARRANZA SUR #405, CENTRO</div>
                  <div className="border-b dark:border-zinc-800 border-zinc-200 border-dashed my-2"></div>
                  
                  <div className="flex justify-between">
                    <span>Folio:</span>
                    <span className="font-bold">{selectedSale.folio ? formatFolio(selectedSale.folio) : 'S/F'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Fecha:</span>
                    <span>{new Date(selectedSale.fecha).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Cajero:</span>
                    <span className="uppercase">{selectedSale.cajero_nombre}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Pago:</span>
                    <span className="uppercase">{selectedSale.metodo_pago}</span>
                  </div>

                  <div className="border-b dark:border-zinc-800 border-zinc-200 border-dashed my-2"></div>
                  
                  <table className="w-full text-left">
                    <thead>
                      <tr className="dark:text-zinc-400 text-zinc-650" style={{ borderBottom: '1px solid currentColor' }}>
                        <th className="py-0.5 font-medium">Cant x Prod</th>
                        <th className="text-right py-0.5 font-medium">Precio</th>
                        <th className="text-right py-0.5 font-medium">Subt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedSale.items.map((item, idx) => {
                        const returnedQty = item.cantidad_devuelta || 0;
                        return (
                          <tr key={idx} className="align-top">
                            <td className="py-0.5">
                              {item.cantidad} x {item.nombre}
                              {returnedQty > 0 && (
                                <span className="block text-[10px] text-red-500 font-semibold italic">
                                  (Devuelto: -{returnedQty})
                                </span>
                              )}
                            </td>
                            <td className="text-right py-0.5">${item.precio_unitario.toFixed(2)}</td>
                            <td className="text-right py-0.5">${(item.precio_unitario * item.cantidad).toFixed(2)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  <div className="border-b dark:border-zinc-800 border-zinc-200 border-dashed my-2"></div>
                  
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span>${(selectedSale.total / 1.16).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>IVA (16%):</span>
                    <span>${(selectedSale.total - selectedSale.total / 1.16).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-black dark:text-white text-zinc-950 text-sm mt-0.5">
                    <span>TOTAL VENTA:</span>
                    <span>${selectedSale.total.toFixed(2)}</span>
                  </div>

                  {selectedSale.metodo_pago === 'Efectivo' && selectedSale.efectivo_recibido !== undefined && (
                    <div className="mt-1 space-y-0.5 border-t dark:border-zinc-800 border-zinc-200 pt-1 text-[11px]">
                      <div className="flex justify-between">
                        <span>Efectivo Recibido:</span>
                        <span>${selectedSale.efectivo_recibido.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Cambio Entregado:</span>
                        <span>${(selectedSale.cambio ?? 0).toFixed(2)}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Returns action panel (only visible if sale is not fully returned) */}
              {selectedSale.estado !== 'Devuelta' && (
                <div className="rounded-2xl p-6 border transition-all duration-300 dark:bg-zinc-900/40 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 flex items-center gap-1.5 font-mono">
                    <AlertTriangle size={14} className="text-red-500 animate-pulse" /> Devoluciones de Stock
                  </h3>
                  
                  {role !== 'administrador' ? (
                    <div className="p-3 rounded-lg border dark:bg-red-950/20 dark:border-red-900/40 dark:text-red-400 bg-red-50 border-red-150 text-red-800 text-xs flex items-center gap-2">
                      <AlertTriangle size={16} className="shrink-0" />
                      <span>Solo personal de administración autorizado puede procesar devoluciones.</span>
                    </div>
                  ) : isReturnExpired ? (
                    <div className="p-3 rounded-lg border dark:bg-amber-950/20 dark:border-amber-900/40 dark:text-amber-400 bg-amber-50 border-amber-150 text-amber-800 text-xs flex items-start gap-2">
                      <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                      <span>El plazo límite de devolución ({returnDaysLimit} días) para esta compra ha expirado.</span>
                    </div>
                  ) : (
                    <>
                      <p className="text-[10px] dark:text-zinc-500 text-zinc-400 mt-1">
                        Indica la cantidad de unidades que deseas retornar al inventario.
                      </p>

                      {returnSuccessMessage && (
                        <div className="p-3 rounded-lg border dark:bg-emerald-950/20 dark:border-emerald-900/40 dark:text-emerald-400 bg-emerald-50 border-emerald-150 text-emerald-800 text-xs flex items-start gap-2">
                          <CheckCircle size={16} className="shrink-0 mt-0.5" />
                          <span>{returnSuccessMessage}</span>
                        </div>
                      )}

                      <div className="space-y-3">
                        {selectedSale.items.map((item) => {
                          const maxReturnable = item.cantidad - (item.cantidad_devuelta || 0);
                          if (maxReturnable <= 0) return null;

                          return (
                            <div key={item.producto_id} className="flex items-center justify-between text-xs py-2 border-b dark:border-zinc-850 border-zinc-100 last:border-0">
                              <div className="flex flex-col pr-4 flex-1">
                                <span className="font-bold dark:text-zinc-100 text-zinc-800">{item.nombre}</span>
                                <span className="text-[10px] dark:text-zinc-500 text-zinc-400">
                                  Disponibles para dev: <strong>{maxReturnable} de {item.cantidad}</strong>
                                </span>
                              </div>

                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min="0"
                                  max={maxReturnable}
                                  value={returnQuantities[item.producto_id] || 0}
                                  onChange={(e) => handleQtyChange(item.producto_id, parseInt(e.target.value) || 0, maxReturnable)}
                                  className="w-14 text-center py-1 rounded border focus:outline-none focus:ring-1 focus:ring-cyan-500 font-mono font-bold
                                    dark:bg-zinc-950 dark:border-zinc-800 dark:text-white bg-zinc-50 border-zinc-200 text-zinc-900"
                                />
                                <span className="text-[10px] dark:text-zinc-550 text-zinc-450 ml-1">unidades</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <button
                        onClick={handleConfirmReturn}
                        className="w-full py-2.5 font-bold rounded-xl transition-all duration-300 flex items-center justify-center gap-1.5 cursor-pointer text-xs
                          dark:bg-red-500 dark:text-zinc-950 dark:hover:bg-red-400 dark:shadow-[0_0_12px_rgba(239,68,68,0.2)]
                          bg-red-650 text-white hover:bg-red-700"
                      >
                        CONFIRMAR DEVOLUCIÓN
                      </button>
                    </>
                  )}
                </div>
              )}

            </div>
          ) : (
            <div className="rounded-2xl border p-12 text-center dark:bg-zinc-900/20 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm space-y-3 h-[240px] flex flex-col justify-center items-center">
              <Calendar className="stroke-[1.2] text-zinc-400 dark:text-zinc-650" size={32} />
              <div>
                <h3 className="text-xs font-bold dark:text-white text-zinc-800">Ningún ticket seleccionado</h3>
                <p className="text-[11px] mt-1 dark:text-zinc-500 text-zinc-400 max-w-xs mx-auto">
                  Selecciona una venta en el panel izquierdo para visualizar los detalles del ticket de compra y procesar devoluciones.
                </p>
              </div>
            </div>
          )}
        </div>

      </div>

    </div>
  );
};
