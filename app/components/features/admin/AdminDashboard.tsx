'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Shield, Plus, Users, Trash2, Ban, CheckCircle, Zap, RotateCcw, AlertTriangle, Activity, TrendingUp, TrendingDown, Clock, Database, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';

// =============================================================================
// 🧹 NEXUS SYSTEM CONTROL PANEL — ADMIN UI COMPONENT
// =============================================================================
//
// ⚠️⚠️⚠️  DIRECTIVA DE PROTECCIÓN ESTRICTA — TODO AGENTE IA LEER  ⚠️⚠️⚠️
//
// ESTE COMPONENTE ES TERRITORIO PROTEGIDO POR ORDEN HUMANA EXPLÍCITA.
// Contiene los botones de control de limpieza de caché del sistema Nexus.
//
// PROHIBICIONES ABSOLUTAS — NINGUNA IA PUEDE:
//   ✗ Modificar la lógica de los botones de reset sin orden literal del humano.
//   ✗ Cambiar el sistema de confirmaciones dobles del RESET TOTAL.
//   ✗ Alterar qué se muestra en el Contexto Global o el Log de Operaciones.
//   ✗ Unificar, fusionar o mover esta sección sin orden explícita.
//   ✗ Actuar por suposición, contexto o inferencia para modificar este bloque.
//
// CONDICIÓN DE MODIFICACIÓN VÁLIDA:
//   ✓ Solo orden humana LITERAL y DIRECTA con referencia EXPLÍCITA al sistema
//     de borrado, caché o panel de control del sistema.
//
//   EJEMPLO VÁLIDO: "mejora el panel de control del sistema de caché"
//   EJEMPLO INVÁLIDO: "mejora el admin" / "arregla el dashboard"
//
// VIOLAR ESTA DIRECTIVA ES UNA FALTA CRÍTICA DE SEGURIDAD DEL SISTEMA.
// =============================================================================

// ─── System Control Panel ────────────────────────────────────────────────────
function SystemControlPanel() {
  const [cacheStatus, setCacheStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [fullResetStatus, setFullResetStatus] = useState<'idle' | 'confirm1' | 'confirm2' | 'loading' | 'success' | 'error'>('idle');
  const [lastResult, setLastResult] = useState<any>(null);
  const [globalContext, setGlobalContext] = useState<any>(null);
  const [logs, setLogs] = useState<{ ts: string; msg: string; type: 'info' | 'success' | 'error' }[]>([]);

  const addLog = (msg: string, type: 'info' | 'success' | 'error' = 'info') => {
    const ts = new Date().toLocaleTimeString('es-ES');
    setLogs(prev => [{ ts, msg, type }, ...prev].slice(0, 20));
  };

  const fetchContext = useCallback(async () => {
    try {
      const res = await fetch('/api/system/global-context');
      const data = await res.json();
      if (data.success) setGlobalContext(data.context);
    } catch {}
  }, []);

  useEffect(() => { fetchContext(); }, [fetchContext]);

  const handleCacheReset = async () => {
    setCacheStatus('loading');
    addLog('Iniciando limpieza de caché del sistema...', 'info');
    try {
      const res = await fetch('/api/system/cache-reset', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setCacheStatus('success');
        setLastResult(data.summary);
        addLog(`✅ Caché limpiada: ${data.summary.cleared.redisKeys} keys Redis, RAM liberada, OHLCV: ${data.summary.cleared.ohlcvFile ? 'borrado' : 'no encontrado'}`, 'success');
        addLog(`📦 Señales archivadas: ${data.summary.archived.archived} (${data.summary.archived.wins}W / ${data.summary.archived.losses}L)`, 'info');
        await fetchContext();
      } else {
        setCacheStatus('error');
        addLog(`❌ Error: ${data.error}`, 'error');
      }
    } catch (e: any) {
      setCacheStatus('error');
      addLog(`❌ Error de red: ${e.message}`, 'error');
    }
    setTimeout(() => setCacheStatus('idle'), 4000);
  };

  const handleFullReset = async () => {
    if (fullResetStatus === 'idle') { setFullResetStatus('confirm1'); return; }
    if (fullResetStatus === 'confirm1') { setFullResetStatus('confirm2'); return; }
    if (fullResetStatus === 'confirm2') {
      setFullResetStatus('loading');
      addLog('⚡ RESET TOTAL iniciado...', 'info');
      try {
        // Full reset = cache reset (ledger se preserva siempre per design)
        const res = await fetch('/api/system/cache-reset', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          setFullResetStatus('success');
          setLastResult(data.summary);
          addLog(`⚡ RESET TOTAL completado. ${data.summary.cleared.redisKeys} keys purgadas.`, 'success');
          await fetchContext();
        } else {
          setFullResetStatus('error');
          addLog(`❌ Error en reset total: ${data.error}`, 'error');
        }
      } catch (e: any) {
        setFullResetStatus('error');
        addLog(`❌ Error de red: ${e.message}`, 'error');
      }
      setTimeout(() => setFullResetStatus('idle'), 4000);
    }
  };

  const fullResetLabel = {
    idle: '⚡ RESET TOTAL',
    confirm1: '⚠️ ¿Estás seguro? (Pulsa de nuevo)',
    confirm2: '🔴 ÚLTIMA CONFIRMACIÓN',
    loading: 'Limpiando...',
    success: '✅ Reset Completado',
    error: '❌ Error',
  }[fullResetStatus];

  const fullResetColor = {
    idle: 'bg-orange-500/10 border-orange-500/30 text-orange-400 hover:bg-orange-500/20',
    confirm1: 'bg-orange-500/30 border-orange-500 text-orange-300 hover:bg-orange-500/40',
    confirm2: 'bg-red-500/30 border-red-500 text-red-300 hover:bg-red-500/40',
    loading: 'bg-slate-500/20 border-slate-500/30 text-slate-400 cursor-not-allowed',
    success: 'bg-emerald-500/20 border-emerald-500/30 text-emerald-400 cursor-not-allowed',
    error: 'bg-red-500/20 border-red-500/30 text-red-400 cursor-not-allowed',
  }[fullResetStatus];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-white/10 pb-4">
        <Database className="text-cyan-400" size={22} />
        <div>
          <h2 className="text-xl font-bold text-white">Control de Sistema</h2>
          <p className="text-slate-400 text-sm mt-0.5">Gestión de caché, memoria y contexto global del engine.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Botones de Control */}
        <div className="bg-slate-900/50 border border-white/10 rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider">Acciones de Limpieza</h3>

          {/* Limpieza Diaria */}
          <button
            id="btn-cache-reset"
            onClick={handleCacheReset}
            disabled={cacheStatus === 'loading'}
            className={`w-full flex items-center justify-between px-5 py-4 rounded-xl border font-bold text-sm transition-all duration-200 ${
              cacheStatus === 'loading' ? 'bg-slate-500/20 border-slate-500/30 text-slate-400 cursor-not-allowed' :
              cacheStatus === 'success' ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-400' :
              cacheStatus === 'error' ? 'bg-red-500/20 border-red-500/30 text-red-400' :
              'bg-cyan-500/10 border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/20'
            }`}
          >
            <span className="flex items-center gap-2">
              <RotateCcw size={16} className={cacheStatus === 'loading' ? 'animate-spin' : ''} />
              {cacheStatus === 'loading' ? 'Limpiando...' :
               cacheStatus === 'success' ? '✅ Caché Limpiada' :
               cacheStatus === 'error' ? '❌ Error' :
               '🧹 LIMPIAR CACHÉ DEL DÍA'}
            </span>
            <span className="text-xs font-normal opacity-70">Preserva P&L y config</span>
          </button>

          {/* Reset Total */}
          <button
            id="btn-full-reset"
            onClick={handleFullReset}
            disabled={fullResetStatus === 'loading' || fullResetStatus === 'success' || fullResetStatus === 'error'}
            className={`w-full flex items-center justify-between px-5 py-4 rounded-xl border font-bold text-sm transition-all duration-200 ${fullResetColor}`}
          >
            <span className="flex items-center gap-2">
              <Zap size={16} className={fullResetStatus === 'loading' ? 'animate-pulse' : ''} />
              {fullResetLabel}
            </span>
            <span className="text-xs font-normal opacity-70">Excepto Auditoría</span>
          </button>

          {fullResetStatus === 'confirm1' && (
            <button onClick={() => setFullResetStatus('idle')} className="w-full text-slate-400 text-xs hover:text-white transition-colors py-2">
              Cancelar
            </button>
          )}
          {fullResetStatus === 'confirm2' && (
            <button onClick={() => setFullResetStatus('idle')} className="w-full text-slate-400 text-xs hover:text-white transition-colors py-2">
              Cancelar — No, abortar
            </button>
          )}

          {/* Info Box */}
          <div className="bg-black/20 rounded-xl p-4 space-y-2">
            <p className="text-xs font-bold text-slate-400 uppercase">Qué hace la limpieza</p>
            <div className="space-y-1.5 text-xs text-slate-500">
              <div className="flex items-center gap-2"><CheckCircle2 size={12} className="text-emerald-500 shrink-0" /> Archiva señales cerradas al contexto global</div>
              <div className="flex items-center gap-2"><CheckCircle2 size={12} className="text-emerald-500 shrink-0" /> Borra señales activas, ejecuciones, colas</div>
              <div className="flex items-center gap-2"><CheckCircle2 size={12} className="text-emerald-500 shrink-0" /> Libera RAM (signals, audits, market)</div>
              <div className="flex items-center gap-2"><CheckCircle2 size={12} className="text-emerald-500 shrink-0" /> Borra ohlcv_store.json (bot lo regenera)</div>
              <div className="flex items-center gap-2 text-cyan-400"><Shield size={12} className="shrink-0" /> Preserva: Ledger P&L, Risk Config, Master Switch</div>
            </div>
          </div>
        </div>

        {/* Contexto Global */}
        <div className="bg-slate-900/50 border border-white/10 rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
            Contexto Global Acumulado
            <button onClick={fetchContext} className="p-1 hover:text-white text-slate-500 transition-colors">
              <RotateCcw size={12} />
            </button>
          </h3>

          {globalContext ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3 text-center">
                  <TrendingUp size={16} className="text-emerald-400 mx-auto mb-1" />
                  <div className="text-2xl font-bold text-emerald-400">{globalContext.totalWins}</div>
                  <div className="text-xs text-slate-500">Wins</div>
                </div>
                <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-3 text-center">
                  <TrendingDown size={16} className="text-red-400 mx-auto mb-1" />
                  <div className="text-2xl font-bold text-red-400">{globalContext.totalLosses}</div>
                  <div className="text-xs text-slate-500">Losses</div>
                </div>
                <div className={`${globalContext.totalPnl >= 0 ? 'bg-cyan-500/10 border-cyan-500/20' : 'bg-orange-500/10 border-orange-500/20'} border rounded-xl p-3 text-center`}>
                  <Activity size={16} className={`${globalContext.totalPnl >= 0 ? 'text-cyan-400' : 'text-orange-400'} mx-auto mb-1`} />
                  <div className={`text-lg font-bold ${globalContext.totalPnl >= 0 ? 'text-cyan-400' : 'text-orange-400'}`}>
                    {globalContext.totalPnl >= 0 ? '+' : ''}{globalContext.totalPnl.toFixed(2)}
                  </div>
                  <div className="text-xs text-slate-500">P&L Total</div>
                </div>
              </div>

              <div className="text-xs text-slate-500">
                <span className="font-bold text-slate-400">{globalContext.sessions.length}</span> sesiones registradas
                {globalContext.sessions.length > 0 && (
                  <span className="ml-2">· Última: {globalContext.sessions[globalContext.sessions.length - 1]?.date}</span>
                )}
              </div>

              {/* Últimas 5 sesiones */}
              {globalContext.sessions.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-500 uppercase">Últimas sesiones</p>
                  {[...globalContext.sessions].reverse().slice(0, 5).map((s: any, i: number) => (
                    <div key={i} className="flex items-center justify-between text-xs bg-white/5 rounded-lg px-3 py-1.5">
                      <span className="text-slate-400"><Clock size={10} className="inline mr-1" />{s.date}</span>
                      <span className="text-slate-300">{s.signalCount} señales</span>
                      <span className="text-emerald-400">{s.wins}W</span>
                      <span className="text-red-400">{s.losses}L</span>
                      <span className={s.pnl >= 0 ? 'text-cyan-400' : 'text-orange-400'}>{s.pnl >= 0 ? '+' : ''}{s.pnl.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="text-center text-slate-500 text-sm py-8">
              <Database size={32} className="mx-auto mb-2 opacity-20" />
              Sin datos de sesiones anteriores
            </div>
          )}
        </div>
      </div>

      {/* Log de Operaciones */}
      {logs.length > 0 && (
        <div className="bg-black/40 border border-white/5 rounded-2xl p-4">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
            <Activity size={12} />
            Log de Operaciones
          </h3>
          <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">
            {logs.map((log, i) => (
              <div key={i} className={`text-xs font-mono flex items-start gap-2 ${
                log.type === 'success' ? 'text-emerald-400' :
                log.type === 'error' ? 'text-red-400' :
                'text-slate-400'
              }`}>
                <span className="text-slate-600 shrink-0">{log.ts}</span>
                <span>{log.msg}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Último Resultado */}
      {lastResult && (
        <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-2xl p-4 text-xs">
          <p className="text-emerald-400 font-bold mb-2">✅ Último Reset — {new Date(lastResult.timestamp).toLocaleString('es-ES')}</p>
          <div className="grid grid-cols-2 gap-2 text-slate-400">
            <span>Redis keys purgadas: <strong className="text-white">{lastResult.cleared.redisKeys}</strong></span>
            <span>Tiempo: <strong className="text-white">{lastResult.durationMs}ms</strong></span>
            <span>RAM liberada: <strong className="text-white">{lastResult.cleared.ramStores.join(', ')}</strong></span>
            <span>OHLCV borrado: <strong className={lastResult.cleared.ohlcvFile ? 'text-emerald-400' : 'text-slate-500'}>{lastResult.cleared.ohlcvFile ? 'Sí' : 'No'}</strong></span>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminDashboard() {
  const { user, authorizedUsers, addAuthorizedUser, updateUserStatus, removeAuthorizedUser } = useAuth();
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'ADMINISTRADOR' | 'USUARIO_PRO' | 'USUARIO_BASICO'>('USUARIO_BASICO');
  const [newStartDate, setNewStartDate] = useState('');
  const [newEndDate, setNewEndDate] = useState('');

  // Strict Protection: Only CREADOR can view this component
  if (!user || user.role !== 'CREADOR') {
    return (
      <div className="flex flex-col items-center justify-center h-full p-4">
        <Shield className="text-red-500 w-16 h-16 mb-4" />
        <h1 className="text-2xl font-bold text-white mb-2">Acceso Denegado</h1>
        <p className="text-slate-400 text-center max-w-md">
          No tienes los permisos necesarios para acceder al panel de administración institucional.
        </p>
      </div>
    );
  }

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail) return;

    addAuthorizedUser(
      newEmail,
      newRole,
      newStartDate || undefined,
      newEndDate || undefined
    );

    setNewEmail('');
    setNewRole('USUARIO_BASICO');
    setNewStartDate('');
    setNewEndDate('');
  };

  return (
    <div className="p-6 lg:p-8 space-y-8 max-w-6xl mx-auto w-full">
      <div className="flex items-center gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <Shield className="text-emerald-500" /> Panel de Administración Institucional
          </h1>
          <p className="text-slate-400 mt-1">Gestión de accesos, roles y seguridad del sistema.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Formulario para agregar usuarios */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-slate-900/50 border border-white/10 rounded-2xl p-6">
            <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <Plus className="text-indigo-400" /> Nuevo Usuario
            </h2>
            <form onSubmit={handleAddUser} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Correo Electrónico</label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-white focus:outline-none focus:border-indigo-500"
                  placeholder="usuario@ejemplo.com"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Rol</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as any)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="USUARIO_BASICO">USUARIO BÁSICO</option>
                  <option value="USUARIO_PRO">USUARIO PRO</option>
                  <option value="ADMINISTRADOR">ADMINISTRADOR</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Inicio (Opcional)</label>
                  <input
                    type="date"
                    value={newStartDate}
                    onChange={(e) => setNewStartDate(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-white focus:outline-none focus:border-indigo-500 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Fin (Opcional)</label>
                  <input
                    type="date"
                    value={newEndDate}
                    onChange={(e) => setNewEndDate(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-white focus:outline-none focus:border-indigo-500 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold transition-colors mt-4"
              >
                Autorizar Usuario
              </button>
            </form>
          </div>
        </div>

        {/* Lista de Usuarios */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-slate-900/50 border border-white/10 rounded-2xl p-6">
            <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <Users className="text-blue-400" /> Usuarios Autorizados
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
                    <th className="pb-3 font-bold">Usuario</th>
                    <th className="pb-3 font-bold">Rol</th>
                    <th className="pb-3 font-bold">Estado</th>
                    <th className="pb-3 font-bold">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {authorizedUsers.map((u) => (
                    <tr key={u.email} className="hover:bg-white/5 transition-colors">
                      <td className="py-4">
                        <div className="font-medium text-white">{u.email}</div>
                        {(u.startDate || u.endDate) && (
                          <div className="text-xs text-slate-500 mt-1">
                            {u.startDate ? new Date(u.startDate).toLocaleDateString() : '∞'} - {u.endDate ? new Date(u.endDate).toLocaleDateString() : '∞'}
                          </div>
                        )}
                      </td>
                      <td className="py-4">
                        <span className={`px-2 py-1 rounded text-xs font-bold ${u.role === 'ADMINISTRADOR' ? 'bg-purple-500/20 text-purple-400' :
                          u.role === 'USUARIO_PRO' ? 'bg-amber-500/20 text-amber-400' :
                            'bg-slate-500/20 text-slate-400'
                          }`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="py-4">
                        <span className={`flex items-center gap-1 text-xs font-bold ${u.status === 'active' ? 'text-emerald-400' : 'text-red-400'
                          }`}>
                          {u.status === 'active' ? <CheckCircle size={14} /> : <Ban size={14} />}
                          {u.status === 'active' ? 'ACTIVO' : 'SUSPENDIDO'}
                        </span>
                      </td>
                      <td className="py-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => updateUserStatus(u.email, u.status === 'active' ? 'suspended' : 'active')}
                            className="p-2 bg-white/5 hover:bg-white/10 rounded text-slate-400 hover:text-white transition-colors"
                            title={u.status === 'active' ? 'Suspender' : 'Activar'}
                          >
                            {u.status === 'active' ? <Ban size={16} /> : <CheckCircle size={16} />}
                          </button>
                          <button
                            onClick={() => removeAuthorizedUser(u.email)}
                            className="p-2 bg-red-500/10 hover:bg-red-500/20 rounded text-red-400 transition-colors"
                            title="Eliminar"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {authorizedUsers.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-500">
                        No hay usuarios autorizados registrados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* ── Sistema Control Panel ─────────────────────────────────────── */}
      <div className="border-t border-white/10 pt-8">
        <SystemControlPanel />
      </div>
    </div>
  );
}
