'use client';

import React, { useState, useEffect } from 'react';
import {
  TrendingUp, TrendingDown, DollarSign, Activity, AlertTriangle,
  Clock, CheckCircle2, XCircle, BarChart3, Shield, Zap, Target,
  RefreshCw, Wifi, WifiOff, ChevronLeft, ChevronRight, Filter,
  Layers, ArrowUpRight, ArrowDownRight, Globe
} from 'lucide-react';
import {
  AuditValidationEngine, TradeLifecycle, LiveSignal, AccountState,
  PeriodMetrics, ComputedMetrics
} from '@/app/services/trading/audit/AuditValidationEngine';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid
} from 'recharts';

// ─── Utilidades de formato ───────────────────────────────────────────────────
const fmt$   = (v: number) => `$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtPct = (v: number) => `${v.toFixed(1)}%`;
const fmtTime = (ts: number) => new Date(ts).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const fmtDur = (min: number) => min < 60 ? `${min.toFixed(0)}m` : `${(min / 60).toFixed(1)}h`;

// ─── Tarjeta KPI pequeña ─────────────────────────────────────────────────────
function KpiCard({ label, value, sub, color, icon: Icon }: {
  label: string; value: string; sub?: string; color?: string; icon?: any;
}) {
  return (
    <div className="bg-white/[0.03] border border-white/8 rounded-xl p-3 flex flex-col justify-between">
      <div className="flex items-center justify-between text-slate-500 mb-1">
        <span className="text-xs uppercase tracking-wider font-mono">{label}</span>
        {Icon && <Icon size={14} className="text-slate-500" />}
      </div>
      <div className={`text-base font-bold font-mono ${color || 'text-white'}`}>{value}</div>
      {sub && <div className="text-[10px] text-slate-500 mt-0.5 truncate">{sub}</div>}
    </div>
  );
}

// ─── Barra de WinRate por activo / estilo ────────────────────────────────────
function WinBar({ label, winRate, trades, netProfit }: {
  label: string; winRate: number; trades: number; netProfit: number;
}) {
  const color = winRate >= 55 ? '#10b981' : winRate >= 45 ? '#f59e0b' : '#ef4444';
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs font-mono">
        <span className="text-slate-300 font-bold">{label}</span>
        <span className="text-slate-400">{trades} ops · <span className={netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}>{netProfit >= 0 ? '+' : ''}{fmt$(netProfit)}</span></span>
      </div>
      <div className="h-2 bg-white/5 rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all duration-500"
          style={{ width: `${Math.min(winRate, 100)}%`, backgroundColor: color }} />
      </div>
      <div className="text-right text-xs" style={{ color }}>{fmtPct(winRate)} WR</div>
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────
export function ExecutionAuditPanel() {
  const [accountState, setAccountState] = useState<AccountState | null>(null);
  const [metrics, setMetrics] = useState<ComputedMetrics | null>(null);
  const [liveSignals, setLiveSignals] = useState<LiveSignal[]>([]);
  const [closedPage, setClosedPage] = useState<{ data: TradeLifecycle[]; total: number; pages: number }>({ data: [], total: 0, pages: 0 });
  const [page, setPage] = useState(1);
  const [filterSymbol, setFilterSymbol] = useState('');
  const [filterResult, setFilterResult] = useState<'' | 'WIN' | 'LOSS'>('');
  const [filterPeriod, setFilterPeriod] = useState<'' | 'daily' | 'weekly' | 'monthly' | 'annual'>('');
  const [filterSession, setFilterSession] = useState<'' | 'LONDON' | 'LONDON_NY_OVERLAP' | 'NY' | 'OTHER_ASIA'>('');
  const [activeTab, setActiveTab] = useState<'daily' | 'weekly' | 'monthly' | 'annual'>('daily');
  const [alerts, setAlerts] = useState<any[]>([]);
  const [engineReady, setEngineReady] = useState(false);
  const [selectedTrade, setSelectedTrade] = useState<TradeLifecycle | null>(null);
  // [BUNKER MULTIBROKER] Broker activo detectado desde el stream de auditoría
  const [brokerActivo, setBrokerActivo] = useState<string | null>(null);
  const engineRef = React.useRef<AuditValidationEngine | null>(null);

  useEffect(() => {
    try {
      engineRef.current = AuditValidationEngine.getInstance();
      setEngineReady(true);
    } catch (e) {
      console.error('[AUDIT PANEL] Error al inicializar engine:', e);
    }
  }, []);

  useEffect(() => {
    if (!engineReady || !engineRef.current) return;
    const engine = engineRef.current;
    const refresh = () => {
      try {
        setAccountState(engine.getAccountState());
        setMetrics(engine.getComputedMetrics());
        setLiveSignals(engine.getLiveSignals());
        setClosedPage(engine.getClosedTradesPage(page, 20, {
          symbol: filterSymbol || undefined,
          result: filterResult || undefined,
          period: filterPeriod || undefined,
          session: filterSession || undefined,
        }));
        // [BUNKER MULTIBROKER] Actualizar broker activo desde el engine
        const brokerFromEngine = engine.getBrokerActivo();
        if (brokerFromEngine) setBrokerActivo(brokerFromEngine);
      } catch (e) {
        console.warn('[AUDIT PANEL] Error en refresh:', e);
      }
    };
    refresh();
    const id = setInterval(refresh, 3000);
    const unsub = engine.subscribe((a: any) => setAlerts(p => [a, ...p].slice(0, 5)));
    return () => { clearInterval(id); unsub(); };
  }, [engineReady, page, filterSymbol, filterResult, filterPeriod, filterSession]);

  useEffect(() => { setPage(1); }, [filterSymbol, filterResult, filterPeriod, filterSession]);

  const periodData: PeriodMetrics | null = metrics?.byPeriod?.[activeTab] ?? null;
  const symbols = Object.keys(metrics?.bySymbol || {});
  const styles  = Object.keys(metrics?.byStyle  || {});
  const sessions = Object.keys(metrics?.bySession || {});
  const scalpingHealth = metrics?.scalpingHealth || null;

  const sessionColor = (s: string) =>
    s === 'LONDON_NY_OVERLAP' || s === 'LONDON_NY' ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' :
    s?.startsWith('LONDON') ? 'text-blue-400 bg-blue-500/10 border-blue-500/30' :
    s?.startsWith('NY') || s?.startsWith('NEW') ? 'text-violet-400 bg-violet-500/10 border-violet-500/30' :
    'text-slate-400 bg-white/5 border-white/10';

  return (
    <>
    <div className="space-y-6">

      {/* ALERTAS */}
      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((a, i) => (
            <div key={i} className={`border rounded-xl p-3 flex items-start gap-3 ${a.level === 'CRITICAL' ? 'bg-red-500/10 border-red-500/30' : 'bg-amber-500/10 border-amber-500/30'}`}>
              <AlertTriangle size={16} className={a.level === 'CRITICAL' ? 'text-red-400 mt-0.5' : 'text-amber-400 mt-0.5'} />
              <p className="text-xs text-slate-300">{a.message}</p>
            </div>
          ))}
        </div>
      )}

      {/* ══ [BUNKER MULTIBROKER] BADGE BROKER ACTIVO ══ */}
      <div className="flex items-center gap-3 px-1">
        {brokerActivo ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border bg-blue-500/10 border-blue-500/30 text-blue-300">
            🏦 {brokerActivo.replace(/_/g, ' ')}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border bg-amber-500/10 border-amber-500/30 text-amber-400">
            ⚠️ Broker no detectado — esperando conexión MT5
          </span>
        )}
        {/* Indicador de desconexión si el accountState es muy antiguo */}
        {accountState && (() => {
          const tsMs  = accountState.timestamp > 1e11 ? accountState.timestamp : accountState.timestamp * 1000;
          const ageMs = accountState.timestamp ? (Date.now() - tsMs) : Infinity;
          return ageMs > 45000 ? (
            <span className="text-xs font-bold px-2 py-0.5 rounded-full border bg-red-500/10 border-red-500/30 text-red-400">
              🔴 MT5 DESCONECTADO
            </span>
          ) : (
            <span className="text-xs font-bold px-2 py-0.5 rounded-full border bg-emerald-500/10 border-emerald-500/30 text-emerald-400">
              🟢 EN VIVO
            </span>
          );
        })()}
      </div>

      {/* ══ SECCIÓN A: HUD ESTADO DE CUENTA EN VIVO ══ */}
      <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Wifi size={16} className={accountState ? 'text-emerald-400' : 'text-slate-600'} />
          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest">Estado de Cuenta MT5 en Vivo</h3>
          {accountState && (
            <span className={`ml-auto text-xs font-bold px-2 py-0.5 rounded-full border ${sessionColor(accountState.session_state)}`}>
              {accountState.session_state}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KpiCard label="Balance" value={accountState ? fmt$(accountState.account_balance) : '—'} icon={DollarSign}
            sub={accountState ? `Equity MT5: ${fmt$(accountState.account_equity)}` : undefined} />
          <KpiCard label="Equidad" value={accountState ? fmt$(accountState.account_equity) : '—'} icon={TrendingUp}
            color={accountState && accountState.account_equity >= accountState.account_balance ? 'text-emerald-400' : 'text-red-400'} />
          <KpiCard label="Drawdown" value={accountState ? fmtPct(accountState.account_drawdown) : '—'}
            color={accountState && accountState.account_drawdown > 5 ? 'text-red-400' : 'text-slate-300'}
            sub={`Libre: ${accountState ? fmt$(accountState.account_free_margin) : '—'}`} />
          <KpiCard label="PnL Hoy Global" value={accountState ? fmt$(accountState.daily_pnl) : '—'}
            color={accountState && accountState.daily_pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}
            sub={`Racha Global: ${accountState ? `${accountState.consecutive_wins}W / ${accountState.consecutive_losses}L` : '—'}`} />
        </div>
      </div>

      {/* ══ [NIVEL EXPERTO] SECCIÓN A.2: SALUD AISLADA DE SCALPING (CERO CONTAGIO) ══ */}
      <div className="bg-gradient-to-r from-violet-950/20 to-blue-950/20 border border-violet-500/20 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Shield size={16} className="text-violet-400" />
          <h3 className="text-sm font-bold text-violet-300 uppercase tracking-widest">Salud Algorítmica Aislada: SCALPING (M5)</h3>
          <span className="ml-auto text-[10px] font-mono text-violet-400 bg-violet-500/10 px-2 py-0.5 rounded-full border border-violet-500/20">
            CERO CONTAGIO
          </span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KpiCard
            label="Racha Viva Scalping"
            value={scalpingHealth ? `${scalpingHealth.consecutive_losses > 0 ? `${scalpingHealth.consecutive_losses}L` : `${scalpingHealth.consecutive_wins}W`}` : '0'}
            color={scalpingHealth && scalpingHealth.consecutive_losses >= 3 ? 'text-red-400' : 'text-emerald-400'}
            sub={scalpingHealth?.consecutive_losses ? 'Racha negativa propia' : 'Racha ganadora propia'}
            icon={Activity}
          />
          <KpiCard
            label="Drawdown Propio"
            value={scalpingHealth ? fmt$(scalpingHealth.style_drawdown_usd) : '$0.00'}
            color={scalpingHealth && scalpingHealth.style_drawdown_usd > 100 ? 'text-amber-400' : 'text-slate-300'}
            sub="Caída máxima de Scalping"
            icon={TrendingDown}
          />
          <KpiCard
            label="PnL Scalping Hoy"
            value={scalpingHealth ? fmt$(scalpingHealth.daily_pnl) : '$0.00'}
            color={scalpingHealth && scalpingHealth.daily_pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}
            sub={`Trades hoy: ${scalpingHealth ? scalpingHealth.daily_trade_count : 0}`}
            icon={TrendingUp}
          />
          <KpiCard
            label="Neto Acumulado"
            value={scalpingHealth ? fmt$(scalpingHealth.net_profit) : '$0.00'}
            color={scalpingHealth && scalpingHealth.net_profit >= 0 ? 'text-emerald-400' : 'text-red-400'}
            sub={`Total ops: ${scalpingHealth ? scalpingHealth.total_trades : 0}`}
            icon={Target}
          />
        </div>
      </div>

      {/* ══ SECCIÓN B: RADAR DE RENDIMIENTO POR PERÍODO ══ */}
      <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <BarChart3 size={16} className="text-blue-400" />
          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest">Rendimiento por Período</h3>
          <div className="ml-auto flex gap-1">
            {(['daily','weekly','monthly','annual'] as const).map(t => (
              <button key={t} onClick={() => setActiveTab(t)}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors ${activeTab === t ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'text-slate-500 hover:text-slate-300'}`}>
                {t === 'daily' ? 'HOY' : t === 'weekly' ? 'SEMANA' : t === 'monthly' ? 'MES' : 'AÑO'}
              </button>
            ))}
          </div>
        </div>

        {periodData ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
            <KpiCard label="PnL Neto" value={fmt$(periodData.netProfit)}
              color={periodData.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'} icon={TrendingUp} />
            <KpiCard label="WinRate" value={fmtPct(periodData.winRate)}
              color={periodData.winRate >= 55 ? 'text-emerald-400' : periodData.winRate >= 45 ? 'text-amber-400' : 'text-red-400'}
              sub={`${periodData.trades} operaciones`} icon={Target} />
            <KpiCard label="Profit Factor" value={periodData.profitFactor.toFixed(2)}
              color={periodData.profitFactor >= 1.5 ? 'text-emerald-400' : periodData.profitFactor >= 1 ? 'text-amber-400' : 'text-red-400'} />
            <KpiCard label="Expectancy" value={fmt$(periodData.expectancy)}
              color={periodData.expectancy >= 0 ? 'text-emerald-400' : 'text-red-400'}
              sub={`Com: ${fmt$(periodData.totalCommission)} | Swap: ${fmt$(periodData.totalSwap)}`} />
          </div>
        ) : (
          <p className="text-center text-slate-600 text-sm py-6">Sin datos para este período</p>
        )}

        {/* Curva de equidad */}
        {(engineRef.current?.getCapitalMetrics().equityHistory.length ?? 0) > 1 && (
          <div className="h-48 w-full bg-black/20 rounded-xl border border-white/5 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={engineRef.current?.getCapitalMetrics().equityHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" vertical={false} />
                <XAxis dataKey="timestamp" hide />
                <YAxis domain={['auto','auto']} stroke="#ffffff30" fontSize={10} tickFormatter={v => `$${v}`} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '8px' }}
                  formatter={(v: any) => [fmt$(v as number), 'Balance']} />
                <Line type="monotone" dataKey="balance" stroke="#3b82f6" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* ══ [NIVEL EXPERTO] SECCIÓN C: INTELIGENCIA POR SESIÓN HORARIA Y ESTILOS ══ */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        {/* Rendimiento por Sesión Horaria */}
        {sessions.length > 0 && (
          <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <Clock size={16} className="text-emerald-400" />
              <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest">Rendimiento por Sesión Horaria</h3>
            </div>
            <div className="space-y-3">
              {sessions.map(sess => {
                const m = metrics!.bySession![sess];
                if (!m || m.trades === 0) return null;
                const label = sess === 'LONDON_NY_OVERLAP' ? 'Londres + NYSE (Overlap)' :
                              sess === 'LONDON' ? 'Londres (07-12 UTC)' :
                              sess === 'NY' ? 'New York (16-20 UTC)' : 'Asia / Transición';
                return <WinBar key={sess} label={label} winRate={m.winRate} trades={m.trades} netProfit={m.netProfit} />;
              })}
            </div>
          </div>
        )}

        {/* Rendimiento por Estilo */}
        {styles.length > 0 && (
          <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <Zap size={16} className="text-amber-400" />
              <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest">Por Estilo Operativo</h3>
            </div>
            <div className="space-y-3">
              {styles.map(st => {
                const m = metrics!.byStyle[st];
                const tf = st === 'SCALPING' ? 'M5' : st === 'INTRADAY' ? 'M15' : st === 'SWING' ? 'H4' : st.startsWith('POSIT') ? 'D1' : st;
                return <WinBar key={st} label={`${st} (${tf})`} winRate={m.winRate} trades={m.trades} netProfit={m.netProfit} />;
              })}
            </div>
          </div>
        )}
      </div>

      {/* ══ SECCIÓN D: SEÑALES VIVAS EN MEMORIA ══ */}
      {liveSignals.length > 0 && (
        <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Activity size={16} className="text-emerald-400 animate-pulse" />
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest">Señales Vivas en Proceso</h3>
            <span className="ml-auto text-xs font-mono text-emerald-400 font-bold">{liveSignals.length} activa(s)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left text-slate-400">
              <thead className="text-slate-500 uppercase bg-black/20 border-b border-white/5">
                <tr>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2">Símbolo</th>
                  <th className="px-3 py-2">Acción</th>
                  <th className="px-3 py-2">Estilo</th>
                  <th className="px-3 py-2">Entrada</th>
                  <th className="px-3 py-2">SL</th>
                  <th className="px-3 py-2">TP</th>
                  <th className="px-3 py-2">Riesgo</th>
                  <th className="px-3 py-2">Transcurrido</th>
                  <th className="px-3 py-2">Ticket MT5</th>
                </tr>
              </thead>
              <tbody>
                {liveSignals.map(s => (
                  <tr key={s.tradeId} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                        s.status === 'EXECUTED' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                        s.status === 'LOCKED'   ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                                                  'bg-blue-500/20 text-blue-400 border border-blue-500/30'}`}>
                        {s.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-bold text-white">{s.symbol}</td>
                    <td className="px-3 py-2">
                      <span className={`font-bold ${s.action === 'BUY' ? 'text-emerald-400' : 'text-red-400'}`}>
                        {s.action}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-400">{s.style}</td>
                    <td className="px-3 py-2 font-mono text-slate-300">{s.openPrice > 0 ? s.openPrice.toFixed(5) : '—'}</td>
                    <td className="px-3 py-2 font-mono text-red-400">{s.stopLoss > 0 ? s.stopLoss.toFixed(5) : '—'}</td>
                    <td className="px-3 py-2 font-mono text-emerald-400">{s.takeProfit > 0 ? s.takeProfit.toFixed(5) : '—'}</td>
                    <td className="px-3 py-2 font-mono text-slate-300">{fmt$(s.riskAmount)}</td>
                    <td className="px-3 py-2 font-mono text-slate-500">{s.elapsedMinutes}m</td>
                    <td className="px-3 py-2 font-mono text-slate-500">{s.mt5Ticket || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══ SECCIÓN E: HISTORIAL DE OPERACIONES CERRADAS ══ */}
      <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Clock size={16} className="text-slate-400" />
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest">Historial de Operaciones Cerradas</h3>
            <span className="text-xs font-mono text-slate-600">({closedPage.total} total)</span>
          </div>

          {/* Filtros */}
          <div className="flex flex-wrap items-center gap-2">
            <Filter size={13} className="text-slate-500" />

            {/* Filtro Símbolo */}
            {symbols.length > 0 && (
              <select value={filterSymbol} onChange={e => setFilterSymbol(e.target.value)}
                className="bg-black/40 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-300 focus:outline-none">
                <option value="">Todos los activos</option>
                {symbols.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            )}

            {/* Filtro Resultado */}
            <select value={filterResult} onChange={e => setFilterResult(e.target.value as any)}
              className="bg-black/40 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-300 focus:outline-none">
              <option value="">Todos los resultados</option>
              <option value="WIN">Solo WIN</option>
              <option value="LOSS">Solo LOSS</option>
            </select>

            {/* Filtro Sesión Horaria */}
            <select value={filterSession} onChange={e => setFilterSession(e.target.value as any)}
              className="bg-black/40 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-300 focus:outline-none">
              <option value="">Todas las sesiones</option>
              <option value="LONDON_NY_OVERLAP">Londres + NYSE (Overlap)</option>
              <option value="LONDON">Londres</option>
              <option value="NY">New York</option>
              <option value="OTHER_ASIA">Asia / Transición</option>
            </select>

            {/* Filtro Período */}
            <select value={filterPeriod} onChange={e => setFilterPeriod(e.target.value as any)}
              className="bg-black/40 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-300 focus:outline-none">
              <option value="">Todo el tiempo</option>
              <option value="daily">Hoy</option>
              <option value="weekly">Semana</option>
              <option value="monthly">Mes</option>
              <option value="annual">Año</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left text-slate-400">
            <thead className="text-slate-500 uppercase bg-black/30 border-b border-white/8">
              <tr>
                <th className="px-3 py-2">Ticket MT5</th>
                <th className="px-3 py-2">Símbolo</th>
                <th className="px-3 py-2">Estilo</th>
                <th className="px-3 py-2">Sesión</th>
                <th className="px-3 py-2">Lotes</th>
                <th className="px-3 py-2">Apertura</th>
                <th className="px-3 py-2">Cierre</th>
                <th className="px-3 py-2">Duración</th>
                <th className="px-3 py-2">Profit</th>
                <th className="px-3 py-2">Com.</th>
                <th className="px-3 py-2">Swap</th>
                <th className="px-3 py-2">Neto Real</th>
                <th className="px-3 py-2">Res.</th>
              </tr>
            </thead>
            <tbody>
              {closedPage.data.length === 0 ? (
                <tr><td colSpan={13} className="px-3 py-8 text-center text-slate-600">Sin operaciones cerradas registradas en el Búnker</td></tr>
              ) : closedPage.data.map((t, i) => {
                const net = t.netProfit ?? t.profit ?? 0;
                const isWin = net > 0;
                return (
                  <tr key={i}
                    onClick={() => setSelectedTrade(t)}
                    className={`border-b border-white/5 hover:bg-white/10 transition-colors cursor-pointer ${isWin ? 'bg-emerald-500/[0.02]' : 'bg-red-500/[0.02]'}`}>
                    <td className="px-3 py-2 font-mono text-slate-300 font-bold">{t.ticket || '—'}</td>
                    <td className="px-3 py-2 font-bold text-slate-200">{t.symbol}</td>
                    <td className="px-3 py-2 font-mono text-violet-400">{t.style}</td>
                    <td className="px-3 py-2">
                      <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${sessionColor(t.session || '')}`}>
                        {t.session === 'LONDON_NY_OVERLAP' ? 'OVERLAP' : t.session || '—'}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono">{t.lotSize > 0 ? t.lotSize.toFixed(2) : '—'}</td>
                    <td className="px-3 py-2 text-slate-500">{fmtTime(t.openedAt)}</td>
                    <td className="px-3 py-2 text-slate-500">{t.closedAt ? fmtTime(t.closedAt) : '—'}</td>
                    <td className="px-3 py-2 font-mono">{fmtDur(t.durationMinutes || 0)}</td>
                    <td className="px-3 py-2 font-mono">{fmt$(t.profit || 0)}</td>
                    <td className="px-3 py-2 font-mono text-red-400/70">{t.commission ? fmt$(t.commission) : '—'}</td>
                    <td className="px-3 py-2 font-mono text-amber-400/70">{t.swap ? fmt$(t.swap) : '—'}</td>
                    <td className={`px-3 py-2 font-bold font-mono ${isWin ? 'text-emerald-400' : 'text-red-400'}`}>
                      {isWin ? '+' : ''}{fmt$(net)}
                    </td>
                    <td className="px-3 py-2">
                      {isWin
                        ? <span className="flex items-center gap-1 text-emerald-400 font-bold"><CheckCircle2 size={12} />WIN</span>
                        : <span className="flex items-center gap-1 text-red-400 font-bold"><TrendingDown size={12} />LOSS</span>
                      }
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Paginación */}
        {closedPage.pages > 1 && (
          <div className="flex items-center justify-between mt-4 pt-4 border-t border-white/8">
            <span className="text-xs text-slate-600">Página {page} de {closedPage.pages} · {closedPage.total} registros</span>
            <div className="flex gap-2">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-slate-400 transition-colors">
                <ChevronLeft size={14} />
              </button>
              <button onClick={() => setPage(p => Math.min(closedPage.pages, p + 1))} disabled={page === closedPage.pages}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-slate-400 transition-colors">
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>

      {/* ══ MODAL AUTOPSIA DEL TRADE (TRAZABILIDAD FORENSE) ══ */}
      {selectedTrade && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => setSelectedTrade(null)}
        >
          <div
            className="bg-[#0a0f1e] border border-white/10 rounded-2xl shadow-2xl w-full max-w-2xl mx-4 p-6 relative"
            onClick={e => e.stopPropagation()}
          >
            {/* Cabecera */}
            <div className="flex items-center gap-3 mb-5">
              <div className={`w-2 h-10 rounded-full ${ (selectedTrade.netProfit ?? 0) > 0 ? 'bg-emerald-400' : 'bg-red-400'}`} />
              <div>
                <p className="text-xs text-slate-500 uppercase tracking-widest">Autopsia Forense del Trade</p>
                <h2 className="text-sm font-bold text-white font-mono">{selectedTrade.symbol} — Ticket MT5: {selectedTrade.ticket || selectedTrade.tradeId}</h2>
              </div>
              <button onClick={() => setSelectedTrade(null)}
                className="ml-auto text-slate-500 hover:text-white transition-colors text-xl leading-none">&times;</button>
            </div>

            {/* Información de Trazabilidad */}
            <div className="mb-4 p-3 bg-white/[0.02] border border-white/5 rounded-xl space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Sesión Horaria</span>
                <span className={`font-mono font-bold px-2 py-0.5 rounded border text-[11px] ${sessionColor(selectedTrade.session || '')}`}>
                  {selectedTrade.session || 'UNKNOWN'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Trace ID (Nexus Capa 6/7)</span>
                <span className="font-mono text-indigo-400 truncate max-w-xs">{selectedTrade.traceId || '—'}</span>
              </div>
            </div>

            {/* Dos columnas: Intención vs Realidad */}
            <div className="grid grid-cols-2 gap-4">

              {/* Columna izquierda — INTENCIÓN (Nexus) */}
              <div className="bg-blue-500/5 border border-blue-500/20 rounded-xl p-4 space-y-2">
                <p className="text-xs font-bold text-blue-400 uppercase tracking-widest mb-3">&#x1F9E0; Intención Nexus</p>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Dirección</span>
                    <span className={`font-bold ${ selectedTrade.direction === 'BUY' ? 'text-emerald-400' : selectedTrade.direction === 'SELL' ? 'text-red-400' : 'text-slate-500'}`}>
                      {selectedTrade.direction || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Precio entrada</span>
                    <span className="font-mono text-slate-200">{selectedTrade.entryPriceNexus?.toFixed(5) || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Stop Loss</span>
                    <span className="font-mono text-red-400">{selectedTrade.originalSl?.toFixed(5) || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Take Profit</span>
                    <span className="font-mono text-emerald-400">{selectedTrade.originalTp?.toFixed(5) || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">SL Pips / TP Pips</span>
                    <span className="font-mono text-slate-300">
                      {selectedTrade.slPips != null ? `${selectedTrade.slPips.toFixed(1)}p` : '—'} / {selectedTrade.tpPips != null ? `${selectedTrade.tpPips.toFixed(1)}p` : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Riesgo USD</span>
                    <span className="font-mono text-slate-300">{selectedTrade.riskAmount != null ? fmt$(selectedTrade.riskAmount) : '—'}</span>
                  </div>
                </div>
              </div>

              {/* Columna derecha — REALIDAD (Broker MT5) */}
              <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-4 space-y-2">
                <p className="text-xs font-bold text-emerald-400 uppercase tracking-widest mb-3">&#x1F3E6; Realidad Broker MT5</p>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Precio entrada real</span>
                    <span className="font-mono text-slate-200">{selectedTrade.openPrice > 0 ? selectedTrade.openPrice.toFixed(5) : '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Precio cierre real</span>
                    <span className="font-mono text-slate-200">{selectedTrade.closePrice > 0 ? selectedTrade.closePrice.toFixed(5) : '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Lotaje real</span>
                    <span className="font-mono text-slate-300">{selectedTrade.lotSize > 0 ? selectedTrade.lotSize.toFixed(2) : '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Comisión</span>
                    <span className="font-mono text-red-400">{selectedTrade.commission ? fmt$(selectedTrade.commission) : '$0.00'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Swap</span>
                    <span className="font-mono text-amber-400">{selectedTrade.swap ? fmt$(selectedTrade.swap) : '$0.00'}</span>
                  </div>
                  <div className="flex justify-between border-t border-white/5 pt-1.5">
                    <span className="text-slate-400 font-bold">Neto Real</span>
                    <span className={`font-mono font-bold text-sm ${(selectedTrade.netProfit ?? 0) >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {(selectedTrade.netProfit ?? 0) >= 0 ? '+' : ''}{fmt$(selectedTrade.netProfit ?? 0)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Pie de modal */}
            <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-xs text-slate-500">
              <span className="font-mono">ID: {selectedTrade.tradeId}</span>
              <span>{selectedTrade.closedAt ? fmtTime(selectedTrade.closedAt) : '—'}</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
export default ExecutionAuditPanel;
