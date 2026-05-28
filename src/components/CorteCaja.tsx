import React, { useState, useEffect } from 'react';
import { db } from '../db';
import { useRole } from '../RoleContext';
import { DollarSign, Printer, Calculator, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';

export const CorteCaja: React.FC = () => {
  const { role, cajeroNombre } = useRole();
  const [cashierFilter, setCashierFilter] = useState(role === 'administrador' ? 'Todos' : cajeroNombre);
  const [availableCashiers, setAvailableCashiers] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  
  // Inputs
  const [fondoInicial, setFondoInicial] = useState('1000.00');
  const [efectivoReal, setEfectivoReal] = useState('');
  
  // Totals state
  const [stats, setStats] = useState({
    ventasEfectivo: 0,
    ventasTarjeta: 0,
    ventasTransferencia: 0,
    totalVentas: 0,
    cambioEntregado: 0,
    efectivoRecibido: 0,
    cantidadVentas: 0
  });

  // Calculate Shift Statistics
  const calculateShiftStats = async () => {
    const allSales = await db.sales_history.toArray();
    
    // Filter sales by date and cashier
    const filteredSales = allSales.filter((sale) => {
      const saleDate = sale.fecha.split('T')[0];
      const matchesDate = saleDate === selectedDate;
      const matchesCashier = cashierFilter === 'Todos' || sale.cajero_nombre === cashierFilter;
      return matchesDate && matchesCashier;
    });

    let vEfectivo = 0;
    let vTarjeta = 0;
    let vTransferencia = 0;
    let vTotal = 0;
    let cEntregado = 0;
    let eRecibido = 0;

    filteredSales.forEach((sale) => {
      vTotal += sale.total;
      if (sale.metodo_pago === 'Efectivo') {
        vEfectivo += sale.total;
        eRecibido += sale.efectivo_recibido || sale.total;
        cEntregado += sale.cambio || 0;
      } else if (sale.metodo_pago === 'Tarjeta') {
        vTarjeta += sale.total;
      } else if (sale.metodo_pago === 'Transferencia') {
        vTransferencia += sale.total;
      }
    });

    setStats({
      ventasEfectivo: vEfectivo,
      ventasTarjeta: vTarjeta,
      ventasTransferencia: vTransferencia,
      totalVentas: vTotal,
      cambioEntregado: cEntregado,
      efectivoRecibido: eRecibido,
      cantidadVentas: filteredSales.length
    });
  };

  // Load cashiers list for Admin dropdown filter
  const loadCashiersList = async () => {
    const allSales = await db.sales_history.toArray();
    const cashiers = new Set<string>();
    if (cajeroNombre) cashiers.add(cajeroNombre);
    allSales.forEach((s) => {
      if (s.cajero_nombre) cashiers.add(s.cajero_nombre);
    });
    setAvailableCashiers(Array.from(cashiers));
  };

  useEffect(() => {
    calculateShiftStats();
    loadCashiersList();
  }, [cashierFilter, selectedDate]);

  // Derived calculations
  const fondo = parseFloat(fondoInicial) || 0;
  // Net cash from sales is the cash received from customers minus the change returned
  const efectivoNetoVentas = stats.ventasEfectivo; 
  const efectivoTeorico = fondo + efectivoNetoVentas;
  const real = efectivoReal === '' ? efectivoTeorico : parseFloat(efectivoReal) || 0;
  const diferencia = real - efectivoTeorico;

  const handlePrintCorte = () => {
    window.print();
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 font-sans">
      
      {/* Page Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight dark:text-white text-zinc-900">
            Corte de Caja
          </h2>
          <p className="text-xs dark:text-zinc-500 text-zinc-400 mt-0.5">
            Cierre de turno, arqueo de valores y balance de efectivo en caja.
          </p>
        </div>
        
        {/* Date and Cashier Selectors */}
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[9px] font-bold uppercase tracking-wider dark:text-zinc-500 text-zinc-450 mb-1">
              Fecha de Auditoría
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border text-xs font-mono
                dark:bg-zinc-950 dark:border-zinc-800 dark:text-white bg-zinc-50 border-zinc-200 text-zinc-900"
            />
          </div>

          {role === 'administrador' && (
            <div>
              <label className="block text-[9px] font-bold uppercase tracking-wider dark:text-zinc-500 text-zinc-450 mb-1">
                Cajero
              </label>
              <select
                value={cashierFilter}
                onChange={(e) => setCashierFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border text-xs
                  dark:bg-zinc-950 dark:border-zinc-800 dark:text-white bg-zinc-50 border-zinc-200 text-zinc-900"
              >
                <option value="Todos">Todos los Cajeros</option>
                {availableCashiers.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        
        {/* Left Column: Form & Statistics */}
        <div className="md:col-span-7 space-y-6">
          
          {/* Inputs Section */}
          <div className="rounded-2xl p-6 border transition-all duration-300 dark:bg-zinc-900/40 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 flex items-center gap-2 font-mono">
              <Calculator size={16} className="text-cyan-500" /> Declaración de Valores
            </h3>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider dark:text-zinc-500 text-zinc-400 mb-1.5">
                  Fondo Inicial (Caja Chica)
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400 font-mono text-xs">$</span>
                  <input
                    type="number"
                    step="0.01"
                    value={fondoInicial}
                    onChange={(e) => setFondoInicial(e.target.value)}
                    className="pl-7 pr-3 py-2 w-full rounded-lg border text-xs font-mono
                      dark:bg-zinc-950 dark:border-zinc-800 dark:text-white bg-zinc-50 border-zinc-200 text-zinc-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider dark:text-zinc-500 text-zinc-400 mb-1.5">
                  Efectivo Físico Declarado
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400 font-mono text-xs">$</span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Cuenta el dinero..."
                    value={efectivoReal}
                    onChange={(e) => setEfectivoReal(e.target.value)}
                    className="pl-7 pr-3 py-2 w-full rounded-lg border text-xs font-mono focus:ring-1 focus:ring-cyan-500 focus:outline-none
                      dark:bg-zinc-950 dark:border-zinc-800 dark:text-white bg-zinc-50 border-zinc-200 text-zinc-900"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Shift Details Statistics */}
          <div className="rounded-2xl p-6 border transition-all duration-300 dark:bg-zinc-900/40 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 flex items-center gap-2 font-mono">
              <DollarSign size={16} className="text-cyan-500" /> Resumen de Ventas del Turno
            </h3>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b dark:border-zinc-850 border-zinc-100">
                <span className="dark:text-zinc-400 text-zinc-500">Cantidad de Ventas Realizadas:</span>
                <span className="font-bold dark:text-white text-zinc-900 font-mono">{stats.cantidadVentas} transacciones</span>
              </div>
              <div className="flex justify-between py-1.5 border-b dark:border-zinc-850 border-zinc-100">
                <span className="dark:text-zinc-400 text-zinc-500">Ventas en Efectivo (Neto):</span>
                <span className="font-bold dark:text-white text-zinc-900 font-mono">${stats.ventasEfectivo.toFixed(2)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b dark:border-zinc-850 border-zinc-100">
                <span className="dark:text-zinc-400 text-zinc-500">Ventas con Tarjeta:</span>
                <span className="font-bold dark:text-white text-zinc-900 font-mono">${stats.ventasTarjeta.toFixed(2)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b dark:border-zinc-850 border-zinc-100">
                <span className="dark:text-zinc-400 text-zinc-500">Ventas con Transferencia:</span>
                <span className="font-bold dark:text-white text-zinc-900 font-mono">${stats.ventasTransferencia.toFixed(2)}</span>
              </div>
              <div className="flex justify-between py-2 border-b dark:border-zinc-800 border-zinc-200 font-bold">
                <span className="dark:text-zinc-300 text-zinc-700">Total Ventas Totales:</span>
                <span className="font-mono dark:text-emerald-400 text-emerald-600">${stats.totalVentas.toFixed(2)}</span>
              </div>
            </div>

            <div className="pt-2 text-[10px] dark:text-zinc-500 text-zinc-450 italic flex items-center gap-1.5 bg-zinc-50 dark:bg-zinc-950/40 p-2.5 rounded-xl border dark:border-zinc-850 border-zinc-150">
              <ShieldCheck size={14} className="shrink-0 text-cyan-500" />
              <span>
                Las ventas en Efectivo Neto ya restan el cambio devuelto. Detalle bruto: Efectivo Recibido: ${stats.efectivoRecibido.toFixed(2)} | Cambio: ${stats.cambioEntregado.toFixed(2)}.
              </span>
            </div>
          </div>

        </div>

        {/* Right Column: Balancing Audit */}
        <div className="md:col-span-5 space-y-6">
          
          <div className="rounded-2xl p-6 border transition-all duration-300 dark:bg-zinc-900/45 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm space-y-5">
            <h3 className="text-xs font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 flex items-center gap-2 font-mono">
              <ShieldCheck size={16} className="text-cyan-500" /> Estado del Arqueo
            </h3>

            <div className="space-y-4">
              
              {/* Theoretical Expected Cash */}
              <div className="p-4 rounded-xl dark:bg-zinc-950 bg-zinc-50 border dark:border-zinc-850 border-zinc-200">
                <span className="block text-[10px] font-bold uppercase tracking-wider dark:text-zinc-550 text-zinc-450">
                  Efectivo Esperado (Teórico)
                </span>
                <span className="block text-2xl font-black font-mono dark:text-white text-zinc-950 mt-1">
                  ${efectivoTeorico.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
                <span className="block text-[9px] dark:text-zinc-500 text-zinc-400 mt-1">
                  Fondo Inicial (${fondo.toFixed(2)}) + Ventas en Efectivo (${efectivoNetoVentas.toFixed(2)})
                </span>
              </div>

              {/* Declarated Cash */}
              <div className="p-4 rounded-xl dark:bg-zinc-950 bg-zinc-50 border dark:border-zinc-850 border-zinc-200">
                <span className="block text-[10px] font-bold uppercase tracking-wider dark:text-zinc-550 text-zinc-450">
                  Efectivo Declarado (Físico)
                </span>
                <span className="block text-2xl font-black font-mono dark:text-white text-zinc-950 mt-1">
                  ${real.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>

              {/* Audit result alert */}
              {diferencia === 0 ? (
                <div className="p-3.5 rounded-xl border dark:bg-emerald-950/20 dark:border-emerald-800/40 dark:text-emerald-400 bg-emerald-50 border-emerald-150 text-emerald-800 flex items-start gap-2.5">
                  <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <span className="font-bold block uppercase tracking-wider">Caja Cuadrada</span>
                    <p className="mt-0.5 text-[10px] opacity-90">El efectivo físico coincide exactamente con las ventas.</p>
                  </div>
                </div>
              ) : diferencia > 0 ? (
                <div className="p-3.5 rounded-xl border dark:bg-cyan-950/20 dark:border-cyan-800/40 dark:text-cyan-400 bg-cyan-50 border-cyan-150 text-cyan-800 flex items-start gap-2.5 animate-pulse">
                  <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <span className="font-bold block uppercase tracking-wider">Sobrante en Caja</span>
                    <p className="mt-0.5 text-sm font-mono font-bold">Sobrante: +${diferencia.toFixed(2)}</p>
                    <p className="mt-0.5 text-[10px] opacity-90">Hay más dinero físico en caja del esperado.</p>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl border dark:bg-red-950/20 dark:border-red-800/40 dark:text-red-400 bg-red-50 border-red-150 text-red-800 flex items-start gap-2.5">
                  <AlertTriangle size={18} className="shrink-0 mt-0.5 text-red-500" />
                  <div className="text-xs">
                    <span className="font-bold block uppercase tracking-wider">Faltante en Caja</span>
                    <p className="mt-0.5 text-sm font-mono font-bold text-red-500">Faltante: -${Math.abs(diferencia).toFixed(2)}</p>
                    <p className="mt-0.5 text-[10px] opacity-90">Hace falta dinero físico para cuadrar la caja.</p>
                  </div>
                </div>
              )}

              {/* Print buttons */}
              <button
                type="button"
                onClick={handlePrintCorte}
                className="w-full py-3 bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold rounded-xl transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer text-xs"
              >
                <Printer size={16} /> IMPRIMIR CORTE DE CAJA
              </button>

            </div>
          </div>

        </div>

      </div>

      {/* Hidden print container. Automatically formatted under window.print() */}
      <div className="print-corte-container text-black font-mono">
        <div className="text-center font-bold text-[14px]">FERRETERÍA INDUSTRIAL S.A.</div>
        <div className="text-center text-[10px]">COMPROBANTE DE CORTE DE CAJA</div>
        <div className="text-center text-[10px]">CARRANZA SUR #405, CENTRO</div>
        
        <div className="my-2" style={{ borderBottom: '1px dashed black' }}></div>
        
        <div className="flex justify-between text-[11px]">
          <span>FECHA EMISIÓN:</span>
          <span>{new Date().toLocaleString()}</span>
        </div>
        <div className="flex justify-between text-[11px]">
          <span>FECHA AUDITADA:</span>
          <span>{selectedDate}</span>
        </div>
        <div className="flex justify-between text-[11px]">
          <span>AUDITOR/CAJERO:</span>
          <span className="uppercase">{cashierFilter === 'Todos' ? `TODOS (AUDITORIA DE FECHA)` : cashierFilter}</span>
        </div>

        <div className="my-2" style={{ borderBottom: '1px dashed black' }}></div>

        <div className="space-y-1 text-[11px]">
          <div className="flex justify-between">
            <span>Fondo Inicial:</span>
            <span>${fondo.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span>Ventas Efectivo (Neto):</span>
            <span>${stats.ventasEfectivo.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span>Ventas Tarjeta:</span>
            <span>${stats.ventasTarjeta.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span>Ventas Transferencia:</span>
            <span>${stats.ventasTransferencia.toFixed(2)}</span>
          </div>
          <div className="flex justify-between font-bold" style={{ borderTop: '1px solid black', paddingTop: '2px' }}>
            <span>TOTAL VENTAS DEL TURNO:</span>
            <span>${stats.totalVentas.toFixed(2)}</span>
          </div>
        </div>

        <div className="my-2" style={{ borderBottom: '1px dashed black' }}></div>

        <div className="space-y-1 text-[11px]">
          <div className="flex justify-between font-bold">
            <span>EFECTIVO ESPERADO (TEÓRICO):</span>
            <span>${efectivoTeorico.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span>EFECTIVO FÍSICO DECLARADO:</span>
            <span>${real.toFixed(2)}</span>
          </div>
          <div className="flex justify-between font-bold">
            <span>DIFERENCIA:</span>
            <span>
              {diferencia === 0
                ? '$0.00 (CUADRADA)'
                : diferencia > 0
                ? `+$${diferencia.toFixed(2)} (SOBRANTE)`
                : `-$${Math.abs(diferencia).toFixed(2)} (FALTANTE)`}
            </span>
          </div>
        </div>

        <div className="my-2" style={{ borderBottom: '1px dashed black' }}></div>
        
        <div className="text-[10px] italic text-center">
          Cantidad Ventas: {stats.cantidadVentas} | Cambio Entregado: ${stats.cambioEntregado.toFixed(2)}
        </div>

        <div className="mt-12 space-y-8">
          <div className="text-center text-[10px]">
            <p>__________________________________</p>
            <p className="mt-1 font-bold">FIRMA CAJERO/AUDITOR</p>
            <p className="uppercase">{cashierFilter === 'Todos' ? cajeroNombre : cashierFilter}</p>
          </div>

          <div className="text-center text-[10px]">
            <p>__________________________________</p>
            <p className="mt-1 font-bold">FIRMA JEFE / SUPERVISOR</p>
          </div>
        </div>

        <div className="my-3" style={{ borderBottom: '1px dashed black' }}></div>
        <div className="text-center text-[9px] text-gray-500">CYBERPOS RECONCILIATION SERVICES</div>
      </div>

    </div>
  );
};
