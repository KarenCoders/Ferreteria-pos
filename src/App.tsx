import { useState, useEffect } from 'react';
import { useRole } from './RoleContext';
import { Login } from './components/Login';
import { Header } from './components/Header';
import { POS } from './components/POS';
import { AdminDashboard } from './components/AdminDashboard';
import { Analytics } from './components/Analytics';
import { HistoryReturns } from './components/HistoryReturns';
import { CorteCaja } from './components/CorteCaja';

function AppContent() {
  const { role, cajeroNombre } = useRole();
  const [currentTab, setCurrentTab] = useState('pos');

  // Request notifications permission on load
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  // Enforce role routing:
  // 1. Cashier (vendedor) can navigate between 'pos', 'history', and 'corte'.
  // 2. Administrator (administrador) can navigate between 'dashboard', 'analytics', 'history', and 'corte'.
  useEffect(() => {
    if (role === 'vendedor') {
      if (currentTab !== 'pos' && currentTab !== 'history' && currentTab !== 'corte') {
        setCurrentTab('pos');
      }
    } else if (role === 'administrador') {
      if (currentTab !== 'dashboard' && currentTab !== 'analytics' && currentTab !== 'history' && currentTab !== 'corte') {
        setCurrentTab('dashboard');
      }
    }
  }, [role, currentTab]);

  // If not logged in, render the login screen
  if (!cajeroNombre) {
    return <Login />;
  }

  return (
    <div className="min-h-screen flex flex-col transition-colors duration-300 dark:bg-zinc-950 bg-zinc-50 dark:text-white text-zinc-900 font-sans">
      
      {/* Header containing metadata indicators */}
      <Header currentTab={currentTab} setCurrentTab={setCurrentTab} />

      {/* Main content router view */}
      <main className="flex-grow">
        {currentTab === 'pos' && role === 'vendedor' && <POS />}
        {currentTab === 'dashboard' && role === 'administrador' && <AdminDashboard />}
        {currentTab === 'analytics' && role === 'administrador' && <Analytics />}
        {currentTab === 'history' && <HistoryReturns />}
        {currentTab === 'corte' && <CorteCaja />}
      </main>

      {/* Subtle Footer (hidden in print) */}
      <footer className="no-print border-t py-4 text-center text-[10px] font-mono dark:border-zinc-800 border-zinc-200 dark:text-zinc-650 text-zinc-400">
        CyberPOS v1.0 • Ferretería Inteligente Offline-First PWA • Licencia Administrador
      </footer>

    </div>
  );
}

export default function App() {
  return <AppContent />;
}
