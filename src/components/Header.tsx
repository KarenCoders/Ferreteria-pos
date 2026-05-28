import React, { useEffect, useState } from 'react';
import { useRole } from '../RoleContext';
import { useTheme } from '../ThemeContext';
import { db } from '../db';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  LogOut,
  Shield,
  User,
  Cpu,
  Sun,
  Moon
} from 'lucide-react';

interface HeaderProps {
  currentTab?: string;
  setCurrentTab?: (tab: string) => void;
}

export const Header: React.FC<HeaderProps> = ({ currentTab, setCurrentTab }) => {
  const {
    role,
    cajeroNombre,
    isOnline,
    pendingSalesCount,
    logout,
    syncSales,
    isDemoMode
  } = useRole();

  const { theme, toggleTheme } = useTheme();

  const [syncing, setSyncing] = useState(false);
  const [currentFolio, setCurrentFolio] = useState(1);
  const [dateTime, setDateTime] = useState(new Date());

  // Real-time ticking clock (updates once per second)
  useEffect(() => {
    const timer = setInterval(() => {
      setDateTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Update current folio display based on number of local sales + 1
  useEffect(() => {
    const updateFolio = async () => {
      try {
        const salesCount = await db.sales_history.count();
        setCurrentFolio(salesCount + 1);
      } catch (err) {
        console.error('Error fetching folio:', err);
      }
    };
    updateFolio();
    
    // Add Dexie hook to listen for new sales and update folio automatically
    const handleSalesChange = () => {
      updateFolio();
    };

    db.sales_history.hook('creating', handleSalesChange);
    return () => {
      db.sales_history.hook('creating').unsubscribe(handleSalesChange);
    };
  }, []);

  const handleSync = async () => {
    if (syncing || !isOnline) return;
    setSyncing(true);
    try {
      await syncSales();
    } catch (err) {
      console.error(err);
    } finally {
      setSyncing(false);
    }
  };

  const formatFolio = (num: number) => {
    return `FOLIO-${String(num).padStart(6, '0')}`;
  };

  return (
    <header className="no-print border-b transition-colors duration-300
      dark:bg-zinc-900/90 dark:border-zinc-800 dark:text-white
      bg-white border-zinc-200 text-zinc-900 sticky top-0 z-50 backdrop-blur-md">
      
      {/* Real-time Ticket Header Bar Preview (Required POS preview header) */}
      <div className="text-center py-1.5 px-4 text-[11px] font-mono border-b uppercase tracking-wider
        dark:bg-zinc-950 dark:border-zinc-800 dark:text-cyan-400 bg-zinc-100 border-zinc-200 text-cyan-600">
        <span className="font-bold">FERRETERÍA INDUSTRIAL S.A.</span>
        <span className="mx-2">|</span>
        <span>{dateTime.toLocaleDateString()} {dateTime.toLocaleTimeString()}</span>
        <span className="mx-2">|</span>
        <span className="font-bold">{formatFolio(currentFolio)}</span>
        <span className="mx-2">|</span>
        <span>ATENDIDO POR: <span className="font-semibold text-emerald-500">{cajeroNombre || 'DESCONOCIDO'}</span></span>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">
        
        {/* Logo and Status indicators */}
        <div className="flex items-center gap-3">
          <div className="p-1.5 rounded-lg dark:bg-cyan-950/40 dark:text-cyan-400 dark:border dark:border-cyan-800/30 bg-cyan-50 text-cyan-600">
            <Cpu size={18} className="animate-pulse" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-extrabold tracking-tight">
              Cyber<span className="text-cyan-500">POS</span>
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              {/* Online/Offline status dot indicator */}
              <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-red-500'}`}></span>
              <span className="text-[10px] font-mono dark:text-zinc-400 text-zinc-500 flex items-center gap-1">
                {isOnline ? (
                  <>
                    <Wifi size={10} className="text-emerald-500" />
                    En Línea
                  </>
                ) : (
                  <>
                    <WifiOff size={10} className="text-red-500" />
                    Sin Conexión
                  </>
                )}
                {isDemoMode && <span className="text-zinc-500">(Local)</span>}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        {setCurrentTab && currentTab && (
          <nav className="hidden md:flex space-x-1 p-1 rounded-lg dark:bg-zinc-950 bg-zinc-100 border dark:border-zinc-800 border-zinc-200">
            {role === 'vendedor' ? (
              <>
                <button
                  onClick={() => setCurrentTab('pos')}
                  className={`px-4 py-1.5 text-xs font-bold uppercase rounded-md transition-all duration-200 cursor-pointer
                    ${currentTab === 'pos'
                      ? 'dark:bg-zinc-800 dark:text-cyan-400 dark:shadow-[0_0_8px_rgba(6,182,212,0.2)] bg-white text-cyan-600 shadow-sm'
                      : 'dark:text-zinc-400 text-zinc-600 hover:dark:text-zinc-200 hover:text-zinc-900'
                    }`}
                >
                  Punto de Venta
                </button>
                <button
                  onClick={() => setCurrentTab('history')}
                  className={`px-4 py-1.5 text-xs font-bold uppercase rounded-md transition-all duration-200 cursor-pointer
                    ${currentTab === 'history'
                      ? 'dark:bg-zinc-800 dark:text-cyan-400 dark:shadow-[0_0_8px_rgba(6,182,212,0.2)] bg-white text-cyan-600 shadow-sm'
                      : 'dark:text-zinc-400 text-zinc-600 hover:dark:text-zinc-200 hover:text-zinc-900'
                    }`}
                >
                  Historial de Tickets
                </button>
                <button
                  onClick={() => setCurrentTab('corte')}
                  className={`px-4 py-1.5 text-xs font-bold uppercase rounded-md transition-all duration-200 cursor-pointer
                    ${currentTab === 'corte'
                      ? 'dark:bg-zinc-800 dark:text-cyan-400 dark:shadow-[0_0_8px_rgba(6,182,212,0.2)] bg-white text-cyan-600 shadow-sm'
                      : 'dark:text-zinc-400 text-zinc-600 hover:dark:text-zinc-200 hover:text-zinc-900'
                    }`}
                >
                  Corte de Caja
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => setCurrentTab('dashboard')}
                  className={`px-4 py-1.5 text-xs font-bold uppercase rounded-md transition-all duration-200 cursor-pointer
                    ${currentTab === 'dashboard'
                      ? 'dark:bg-zinc-800 dark:text-cyan-400 dark:shadow-[0_0_8px_rgba(6,182,212,0.2)] bg-white text-cyan-600 shadow-sm'
                      : 'dark:text-zinc-400 text-zinc-600 hover:dark:text-zinc-200 hover:text-zinc-900'
                    }`}
                >
                  Inventario & Alertas
                </button>
                <button
                  onClick={() => setCurrentTab('analytics')}
                  className={`px-4 py-1.5 text-xs font-bold uppercase rounded-md transition-all duration-200 cursor-pointer
                    ${currentTab === 'analytics'
                      ? 'dark:bg-zinc-800 dark:text-cyan-400 dark:shadow-[0_0_8px_rgba(6,182,212,0.2)] bg-white text-cyan-600 shadow-sm'
                      : 'dark:text-zinc-400 text-zinc-600 hover:dark:text-zinc-200 hover:text-zinc-900'
                    }`}
                >
                  Estadísticas
                </button>
                <button
                  onClick={() => setCurrentTab('history')}
                  className={`px-4 py-1.5 text-xs font-bold uppercase rounded-md transition-all duration-200 cursor-pointer
                    ${currentTab === 'history'
                      ? 'dark:bg-zinc-800 dark:text-cyan-400 dark:shadow-[0_0_8px_rgba(6,182,212,0.2)] bg-white text-cyan-600 shadow-sm'
                      : 'dark:text-zinc-400 text-zinc-600 hover:dark:text-zinc-200 hover:text-zinc-900'
                    }`}
                >
                  Historial & Devoluciones
                </button>
                <button
                  onClick={() => setCurrentTab('corte')}
                  className={`px-4 py-1.5 text-xs font-bold uppercase rounded-md transition-all duration-200 cursor-pointer
                    ${currentTab === 'corte'
                      ? 'dark:bg-zinc-800 dark:text-cyan-400 dark:shadow-[0_0_8px_rgba(6,182,212,0.2)] bg-white text-cyan-600 shadow-sm'
                      : 'dark:text-zinc-400 text-zinc-600 hover:dark:text-zinc-200 hover:text-zinc-900'
                    }`}
                >
                  Corte de Caja
                </button>
              </>
            )}
          </nav>
        )}

        {/* Right side controls */}
        <div className="flex items-center gap-2">
          
          {/* Offline Sync Status Indicator */}
          {pendingSalesCount > 0 && (
            <button
              onClick={handleSync}
              disabled={syncing || !isOnline}
              className={`flex items-center gap-1.5 py-1 px-2.5 rounded-lg text-xs font-mono font-semibold transition-all duration-300 border cursor-pointer
                ${isOnline
                  ? 'dark:bg-amber-950/30 dark:border-amber-500/50 dark:text-amber-400 dark:hover:bg-amber-950/50 dark:hover:border-amber-400 bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                  : 'dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-500 bg-zinc-100 border-zinc-200 text-zinc-400 cursor-not-allowed'
                }`}
              title={isOnline ? 'Presiona para sincronizar ventas offline pendientes' : 'Ventas en cola offline esperando internet'}
            >
              <RefreshCw size={12} className={`${syncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Cola Offline:</span>
              <span>{pendingSalesCount}</span>
            </button>
          )}

          {/* Theme Selector Toggle */}
          <button
            onClick={toggleTheme}
            className="p-2 rounded-lg border transition-all duration-300 focus:outline-none focus:ring-1 focus:ring-cyan-500 cursor-pointer
              dark:bg-zinc-950 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800
              bg-zinc-100 border-zinc-200 text-zinc-600 hover:bg-zinc-200"
            aria-label="Cambiar tema de color"
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          {/* Active profile badge */}
          <div className="hidden sm:flex items-center gap-2 py-1 px-2 rounded-lg border dark:bg-zinc-950 dark:border-zinc-800 dark:text-zinc-300 bg-zinc-50 border-zinc-200 text-zinc-700">
            {role === 'administrador' ? (
              <Shield size={14} className="text-cyan-500" />
            ) : (
              <User size={14} className="text-emerald-500" />
            )}
            <span className="text-xs font-semibold capitalize">{role}</span>
          </div>

          {/* Logout Button */}
          <button
            onClick={logout}
            className="flex items-center gap-1 py-1.5 px-3 rounded-lg border text-xs font-bold uppercase transition-all duration-300 focus:outline-none focus:ring-1 focus:ring-red-500 cursor-pointer
              dark:bg-red-950/20 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-900/40 bg-red-50 border-red-200 text-red-600 hover:bg-red-100"
          >
            <LogOut size={13} />
            <span className="logout-text hidden sm:inline ml-0.5">Salir</span>
          </button>
        </div>
      </div>
      
      {/* Mobile navigation menu */}
      {setCurrentTab && currentTab && (
        <div className={`md:hidden grid ${role === 'vendedor' ? 'grid-cols-3' : 'grid-cols-4'} border-t dark:border-zinc-800 border-zinc-200 text-center py-1`}>
          {role === 'vendedor' ? (
            <>
              <button
                onClick={() => setCurrentTab('pos')}
                className={`py-1.5 text-[10px] font-bold uppercase ${currentTab === 'pos' ? 'dark:text-cyan-400 text-cyan-600 font-extrabold' : 'dark:text-zinc-500 text-zinc-500'}`}
              >
                Venta
              </button>
              <button
                onClick={() => setCurrentTab('history')}
                className={`py-1.5 text-[10px] font-bold uppercase ${currentTab === 'history' ? 'dark:text-cyan-400 text-cyan-600 font-extrabold' : 'dark:text-zinc-500 text-zinc-500'}`}
              >
                Historial
              </button>
              <button
                onClick={() => setCurrentTab('corte')}
                className={`py-1.5 text-[10px] font-bold uppercase ${currentTab === 'corte' ? 'dark:text-cyan-400 text-cyan-600 font-extrabold' : 'dark:text-zinc-500 text-zinc-500'}`}
              >
                Corte
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setCurrentTab('dashboard')}
                className={`py-1.5 text-[10px] font-bold uppercase ${currentTab === 'dashboard' ? 'dark:text-cyan-400 text-cyan-600 font-extrabold' : 'dark:text-zinc-500 text-zinc-500'}`}
              >
                Inventario
              </button>
              <button
                onClick={() => setCurrentTab('analytics')}
                className={`py-1.5 text-[10px] font-bold uppercase ${currentTab === 'analytics' ? 'dark:text-cyan-400 text-cyan-600 font-extrabold' : 'dark:text-zinc-500 text-zinc-500'}`}
              >
                Reportes
              </button>
              <button
                onClick={() => setCurrentTab('history')}
                className={`py-1.5 text-[10px] font-bold uppercase ${currentTab === 'history' ? 'dark:text-cyan-400 text-cyan-600 font-extrabold' : 'dark:text-zinc-500 text-zinc-500'}`}
              >
                Historial
              </button>
              <button
                onClick={() => setCurrentTab('corte')}
                className={`py-1.5 text-[10px] font-bold uppercase ${currentTab === 'corte' ? 'dark:text-cyan-400 text-cyan-600 font-extrabold' : 'dark:text-zinc-500 text-zinc-500'}`}
              >
                Corte
              </button>
            </>
          )}
        </div>
      )}
    </header>
  );
};
