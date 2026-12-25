import React, { useState, useEffect } from 'react';
import { Folder, FolderOpen, Activity, Cpu, Network, Database, ChevronRight, ChevronDown, Power, TrendingUp, Calculator, BarChart2, Layers, AlertTriangle, RotateCcw } from 'lucide-react';
// [BYPASS - REGLA 14] ModelManager amputado
import type { IModel, ModelDomain, ModelCategory } from '../../../services/trading/library/core/interfaces';
import { useRisk } from '../../../context/RiskContext';
import { ModelManager } from '../../../services/trading/library/core/ModelManager';

export function ModelLibraryPanel() {
  const { selectedMarkets } = useRisk();
  const [models, setModels] = useState<IModel[]>([]); // [BYPASS - REGLA 14] Requiere API
  const [pendingToggleModel, setPendingToggleModel] = useState<IModel | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    'basic': false,
    'combined': false,
    'cuantitativos': false,
    'basic-Basic': false,
    'combined-Universales': false,
    'combined-EURO_USD': false,
    'combined-GBP_USD': false,
    'combined-BTC_USD': false,
    'combined-S_P500': false,
    'cuantitativos-Trend': false,
    'cuantitativos-Volatility': false,
    'cuantitativos-Statistical': false,
    'cuantitativos-Volume': false,
    'cuantitativos-Ensemble': false,
    'cuantitativos-Structure': false,
    'cuantitativos-Experimental': false
  });

  useEffect(() => {
    const manager = ModelManager.getInstance();
    const unsubscribe = manager.subscribe(() => {
      setModels(manager.getAllModels());
    });
    
    return () => unsubscribe();
  }, []);

  const toggleExpand = (key: string) => {
    setExpanded(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const isModelActive = (model: IModel) => {
    if (model.domain === 'combined') {
      if (model.metadata?.asset) {
        return selectedMarkets.includes(model.metadata.asset);
      }
      return model.status === 'active';
    }
    return model.status === 'active';
  };

  const handleToggle = (e: React.MouseEvent, model: IModel) => {
    e.stopPropagation();
    if (model.domain === 'combined') return; // Cannot toggle combined models manually
    setPendingToggleModel(model);
  };

  const confirmToggle = () => {
    if (pendingToggleModel) {
      ModelManager.getInstance().toggleModel(pendingToggleModel.id);
      setPendingToggleModel(null);
    }
  };

  const cancelToggle = () => {
    setPendingToggleModel(null);
  };

  const handleRestore = () => {
    ModelManager.getInstance().restoreDefaults();
  };

  const renderModelNode = (model: IModel) => {
    const active = isModelActive(model);
    const isCombined = model.domain === 'combined';

    return (
      <div key={model.id} className="flex items-center justify-between py-2 pl-8 pr-4 hover:bg-white/5 rounded-lg transition-colors group">
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${active ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]' : 'bg-slate-600'}`}></div>
          <span className="text-sm text-slate-300 font-medium">{model.name}</span>
          <span className="text-[10px] text-slate-500 font-mono ml-2">v{model.version}</span>
        </div>
        <div className="flex items-center gap-3">
          <div className={`text-[10px] font-bold px-2 py-0.5 rounded ${active ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-500'}`}>
            {active ? 'ACTIVE' : 'INACTIVE'}
          </div>
          {!isCombined && (
            <button 
              onClick={(e) => handleToggle(e, model)}
              className={`p-1.5 rounded-md transition-colors ${active ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30' : 'bg-white/5 text-slate-500 hover:bg-white/10 hover:text-slate-300'}`}
              title={active ? "Desactivar Modelo" : "Activar Modelo"}
            >
              <Power size={14} />
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderCategory = (domain: ModelDomain, category: string, icon: React.ReactNode) => {
    const categoryModels = domain === 'cuantitativos' 
      ? models.filter(m => m.domain === domain && m.metadata?.category === category)
      : models.filter(m => m.domain === domain && m.category === category);
    if (categoryModels.length === 0) return null;

    const key = `${domain}-${category}`;
    const isExpanded = expanded[key];

    return (
      <div key={key} className="ml-4 mt-1">
        <div 
          className="flex items-center gap-2 py-2 px-2 hover:bg-white/5 rounded-lg cursor-pointer text-slate-400 hover:text-slate-200 transition-colors"
          onClick={() => toggleExpand(key)}
        >
          {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          {icon}
          <span className="text-sm font-medium">{category}</span>
        </div>
        {isExpanded && (
          <div className="ml-2 border-l border-white/10 mt-1">
            {categoryModels.map(renderModelNode)}
          </div>
        )}
      </div>
    );
  };

  const renderCombinedEngines = () => {
    const combinedModels = models.filter(m => m.domain === 'combined' || m.metadata?.category === 'combined');
    if (combinedModels.length === 0) return null;

    const groupedByAsset = combinedModels.reduce((acc, model) => {
      const asset = model.metadata?.asset || "UNASSIGNED";
      if (!acc[asset]) {
        acc[asset] = [];
      }
      acc[asset].push(model);
      return acc;
    }, {} as Record<string, IModel[]>);

    return (
      <>
        {Object.entries(groupedByAsset).map(([asset, assetModels]) => {
          const key = `combined-${asset}`;
          const isExpanded = expanded[key];

          return (
            <div key={key} className="ml-4 mt-1">
              <div 
                className="flex items-center gap-2 py-2 px-2 hover:bg-white/5 rounded-lg cursor-pointer text-slate-400 hover:text-slate-200 transition-colors"
                onClick={() => toggleExpand(key)}
              >
                {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                <Layers size={16} className="text-emerald-400" />
                <span className="text-sm font-medium">{asset}</span>
              </div>
              {isExpanded && (
                <div className="ml-2 border-l border-white/10 mt-1">
                  {assetModels.map(renderModelNode)}
                </div>
              )}
            </div>
          );
        })}
      </>
    );
  };

  const renderDomain = (domain: ModelDomain, title: string, icon: React.ReactNode) => {
    const domainModels = models.filter(m => m.domain === domain);
    const isExpanded = expanded[domain];

    return (
      <div key={domain} className="mb-4">
        <div 
          className="flex items-center gap-2 py-2 px-3 bg-white/[0.03] border border-white/5 rounded-lg cursor-pointer hover:bg-white/[0.05] transition-colors"
          onClick={() => toggleExpand(domain)}
        >
          {isExpanded ? <FolderOpen size={18} className="text-blue-400" /> : <Folder size={18} className="text-blue-400" />}
          <span className="font-display font-medium text-white">{title}</span>
          <span className="ml-auto text-xs bg-black/50 px-2 py-0.5 rounded-full text-slate-400">{domainModels.length}</span>
        </div>
        
        {isExpanded && (
          <div className="mt-2 ml-2 border-l border-white/10">
            {domain === 'basic' && (
              <>
                {renderCategory('basic', 'Basic', <Layers size={16} className="text-emerald-400" />)}
              </>
            )}
            {domain === 'combined' && (
              <>
                {renderCombinedEngines()}
              </>
            )}
            {domain === 'cuantitativos' && (
              <>
                {renderCategory('cuantitativos', 'time_series', <Activity size={16} className="text-emerald-400" />)}
                {renderCategory('cuantitativos', 'risk', <Calculator size={16} className="text-emerald-400" />)}
                {renderCategory('cuantitativos', 'complexity', <Network size={16} className="text-emerald-400" />)}
                {renderCategory('cuantitativos', 'probabilistic', <BarChart2 size={16} className="text-emerald-400" />)}
                {renderCategory('cuantitativos', 'trend', <TrendingUp size={16} className="text-emerald-400" />)}
                {renderCategory('cuantitativos', 'volatility', <Activity size={16} className="text-emerald-400" />)}
                {renderCategory('cuantitativos', 'structure', <Layers size={16} className="text-emerald-400" />)}
                {renderCategory('cuantitativos', 'volume', <BarChart2 size={16} className="text-emerald-400" />)}
                {renderCategory('cuantitativos', 'experimental', <Activity size={16} className="text-emerald-400" />)}
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-6 backdrop-blur-xl shadow-2xl relative">
      {/* Red Warning Banner */}
      <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 mb-6 flex items-start gap-3">
        <AlertTriangle className="text-red-400 shrink-0 mt-0.5" size={18} />
        <div>
          <h3 className="text-red-400 font-bold text-sm">SYSTEM: MODEL RISK WARNING</h3>
          <p className="text-red-300/80 text-xs mt-1">
            Advertencia: Desactivar o modificar motores cuantitativos puede reducir significativamente la precisión del sistema.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <Database className="text-blue-400" size={24} />
          <div>
            <h2 className="font-display text-lg font-medium text-white">Library Core</h2>
            <p className="text-xs text-slate-400 font-mono">Framework Modular Institucional</p>
          </div>
        </div>
        <button
          onClick={handleRestore}
          className="flex items-center gap-2 px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-xs text-slate-300 transition-colors"
        >
          <RotateCcw size={14} />
          RESTAURAR MODELOS
        </button>
      </div>
      
      <div className="space-y-2">
        {renderDomain('basic', 'Modelos Básicos', <Activity size={18} />)}
        {renderDomain('cuantitativos', 'Modelos Cuantitativos', <Calculator size={18} />)}
        {renderDomain('combined', 'Modelos Combinados', <Layers size={18} />)}
      </div>

      {/* Confirmation Modal */}
      {pendingToggleModel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-slate-900 border border-red-500/30 rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl">
            <div className="flex items-center gap-3 mb-4 text-red-400">
              <AlertTriangle size={24} />
              <h3 className="text-lg font-bold">Advertencia</h3>
            </div>
            
            <div className="space-y-4 text-sm text-slate-300 mb-6">
              <p>Desactivar o modificar motores cuantitativos puede reducir significativamente la precisión del sistema.</p>
              <p>Los modelos activos están optimizados para máxima efectividad.</p>
              <p>Cualquier modificación es bajo su propio riesgo.</p>
              
              <div className="bg-red-500/10 border border-red-500/20 p-3 rounded-lg text-red-300 font-mono text-xs mt-4">
                <p className="font-bold mb-2">*** SI ES SU DESICION , PRIMERO AUDITE EN DEMO LAS SEÑALES, NO RECOMENDADO EJECUTAR EN CUENTA REAL SIN AUDITAR EN DEMO ***</p>
                <p className="font-bold">**SU IMPLEMENTACION ES DE SU TOTAL RIESGO**</p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button 
                onClick={cancelToggle}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-white/5 transition-colors"
              >
                Cancelar
              </button>
              <button 
                onClick={confirmToggle}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/30 transition-colors"
              >
                Aceptar y Continuar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
