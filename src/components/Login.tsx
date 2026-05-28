import React, { useState } from 'react';
import { useRole } from '../RoleContext';
import { useTheme } from '../ThemeContext';
import { Shield, User, Key, Cpu, HelpCircle, Sun, Moon } from 'lucide-react';

export const Login: React.FC = () => {
  const { login, isDemoMode } = useRole();
  const { theme, toggleTheme } = useTheme();
  const [selectedRole, setSelectedRole] = useState<'vendedor' | 'administrador'>('vendedor');
  const [nombre, setNombre] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!nombre.trim()) {
      setError('Por favor, ingresa tu nombre.');
      return;
    }

    if (selectedRole === 'administrador') {
      // Pin configuration validation for admin role
      if (pin !== '1234' && pin !== 'admin') {
        setError('PIN de Administrador incorrecto (Prueba con "1234" o "admin").');
        return;
      }
    }

    const success = await login(nombre, selectedRole);
    if (!success) {
      setError('Ocurrió un error al iniciar sesión.');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 transition-colors duration-300 dark:bg-zinc-950 bg-zinc-50 font-sans">
      
      {/* Floating Theme Button */}
      <button
        onClick={toggleTheme}
        className="absolute top-4 right-4 p-3 rounded-full border transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-cyan-500
          dark:bg-zinc-900 dark:border-zinc-800 dark:text-cyan-400 dark:hover:bg-zinc-800 dark:shadow-[0_0_10px_rgba(6,182,212,0.15)]
          bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-100 hover:shadow-md"
        aria-label="Alternar modo de color"
      >
        {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
      </button>

      {/* Login Card */}
      <div className="w-full max-w-md transition-all duration-500 rounded-2xl overflow-hidden shadow-2xl
        dark:bg-zinc-900/80 dark:border dark:border-zinc-800 dark:backdrop-blur-xl dark:shadow-[0_0_50px_rgba(6,182,212,0.1)]
        bg-white border border-zinc-200">
        
        {/* Neon accent bar (dark only) */}
        <div className="h-1.5 w-full bg-gradient-to-r from-cyan-500 via-emerald-500 to-red-500"></div>

        <div className="p-8">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="inline-flex p-3 rounded-xl mb-3 dark:bg-cyan-950/50 dark:text-cyan-400 dark:border dark:border-cyan-800/50 bg-cyan-50 text-cyan-600">
              <Cpu size={32} className="animate-pulse" />
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight dark:text-white text-zinc-950">
              Cyber<span className="text-cyan-500">POS</span>
            </h1>
            <p className="text-sm mt-2 dark:text-zinc-400 text-zinc-500 font-mono">
              Ferretería Inteligente v1.0
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-6">
            
            {/* Role selection tab */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-lg dark:bg-zinc-950 bg-zinc-100 border dark:border-zinc-800 border-zinc-200">
              <button
                type="button"
                onClick={() => { setSelectedRole('vendedor'); setError(''); }}
                className={`py-2 px-3 text-sm font-semibold rounded-md transition-all duration-200 flex items-center justify-center gap-2 focus:outline-none focus:ring-1 focus:ring-cyan-500
                  ${selectedRole === 'vendedor'
                    ? 'dark:bg-zinc-800 dark:text-cyan-400 dark:shadow-[0_0_8px_rgba(6,182,212,0.25)] bg-white text-cyan-600 shadow-sm'
                    : 'dark:text-zinc-400 text-zinc-500 hover:dark:text-zinc-200 hover:text-zinc-800'
                  }`}
              >
                <User size={16} />
                Mostrador
              </button>
              <button
                type="button"
                onClick={() => { setSelectedRole('administrador'); setError(''); }}
                className={`py-2 px-3 text-sm font-semibold rounded-md transition-all duration-200 flex items-center justify-center gap-2 focus:outline-none focus:ring-1 focus:ring-cyan-500
                  ${selectedRole === 'administrador'
                    ? 'dark:bg-zinc-800 dark:text-cyan-400 dark:shadow-[0_0_8px_rgba(6,182,212,0.25)] bg-white text-cyan-600 shadow-sm'
                    : 'dark:text-zinc-400 text-zinc-500 hover:dark:text-zinc-200 hover:text-zinc-800'
                  }`}
              >
                <Shield size={16} />
                Administrador
              </button>
            </div>

            {/* Error Message */}
            {error && (
              <div className="p-3 text-xs font-semibold rounded-lg border dark:bg-red-950/20 dark:border-red-900/50 dark:text-red-400 bg-red-50 border-red-200 text-red-600">
                {error}
              </div>
            )}

            {/* Inputs */}
            <div className="space-y-4">
              {/* Name */}
              <div>
                <label htmlFor="nombre-input" className="block text-xs font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-1.5">
                  Nombre Completo
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none dark:text-zinc-500 text-zinc-400">
                    <User size={18} />
                  </span>
                  <input
                    id="nombre-input"
                    type="text"
                    required
                    placeholder={selectedRole === 'vendedor' ? 'ej. Carlos Gómez' : 'ej. Karen Pérez'}
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-lg border focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all duration-200
                      dark:bg-zinc-950 dark:border-zinc-800 dark:text-white dark:focus:border-cyan-500 dark:placeholder-zinc-600
                      bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500 placeholder-zinc-400"
                  />
                </div>
              </div>

              {/* Pin (if administrator) */}
              {selectedRole === 'administrador' && (
                <div className="transition-all duration-300">
                  <label htmlFor="pin-input" className="block text-xs font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-1.5">
                    PIN de Seguridad
                  </label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none dark:text-zinc-500 text-zinc-400">
                      <Key size={18} />
                    </span>
                    <input
                      id="pin-input"
                      type="password"
                      required
                      placeholder="Ingrese pin de acceso (1234)"
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 rounded-lg border focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all duration-200
                        dark:bg-zinc-950 dark:border-zinc-800 dark:text-white dark:focus:border-cyan-500 dark:placeholder-zinc-600
                        bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500 placeholder-zinc-400"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Submit */}
            <button
              type="submit"
              className="w-full py-3 px-4 font-bold rounded-lg transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-cyan-500 cursor-pointer
                dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400 dark:shadow-[0_0_15px_rgba(6,182,212,0.3)]
                bg-cyan-600 text-white hover:bg-cyan-700"
            >
              {selectedRole === 'vendedor' ? 'INICIAR JORNADA' : 'INGRESAR AL MÓDULO'}
            </button>
          </form>

          {/* Offline demo indicator */}
          <div className="mt-8 pt-6 border-t dark:border-zinc-800 border-zinc-200 text-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-semibold
              dark:bg-zinc-950 dark:text-emerald-400 bg-emerald-50 text-emerald-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
              {isDemoMode ? 'Modo Offline: DexieDB Activo' : 'Supabase Sincronizado'}
            </span>
            <div className="mt-2 text-[10px] dark:text-zinc-500 text-zinc-400 flex items-center justify-center gap-1">
              <HelpCircle size={10} />
              PIN de prueba: <strong>1234</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
