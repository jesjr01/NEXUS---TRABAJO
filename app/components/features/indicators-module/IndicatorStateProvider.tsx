'use client';
import React, { createContext, useContext, useState, ReactNode } from 'react';

export interface CustomIndicator {
  id: string;
  name: string;
  filename: string;
  version: string;
  type: 'compiled' | 'script';
  status: 'active' | 'inactive';
  signature: string;
  uploadDate: string;
  code?: string;
}

export interface SandboxMetrics {
  cpu: number;
  memory: number;
  status: 'idle' | 'provisioning' | 'isolated' | 'executing' | 'cleanup';
  logs: string[];
}

interface IndicatorState {
  activeIndicators: string[];
  customIndicators: CustomIndicator[];
  isScanning: boolean;
  lastScanResult: any | null;
  sandbox: SandboxMetrics;
  signalHistory: any[];
  isBacktesting: boolean;
  backtestResult: any | null;
  backtestProgress: number;
  isOptimizing: boolean;
  optimizationResult: any | null;
  optimizationProgress: number;
}

interface IndicatorStateContextType {
  state: IndicatorState;
  setActiveIndicators: (ids: string[]) => void;
  setScanning: (scanning: boolean) => void;
  setScanResult: (result: any) => void;
  addCustomIndicator: (indicator: CustomIndicator) => void;
  toggleCustomIndicatorStatus: (id: string) => void;
  deleteCustomIndicator: (id: string) => void;
  updateSandbox: (metrics: Partial<SandboxMetrics>) => void;
  addSandboxLog: (log: string) => void;
  addSignalToHistory: (signal: any) => void;
  setBacktesting: (active: boolean) => void;
  setBacktestResult: (result: any) => void;
  setBacktestProgress: (progress: number) => void;
  setOptimizing: (active: boolean) => void;
  setOptimizationResult: (result: any) => void;
  setOptimizationProgress: (progress: number) => void;
}

const IndicatorStateContext = createContext<IndicatorStateContextType | undefined>(undefined);

export function IndicatorStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<IndicatorState>({
    activeIndicators: [],
    customIndicators: [],
    isScanning: false,
    lastScanResult: null,
    sandbox: {
      cpu: 0,
      memory: 0,
      status: 'idle',
      logs: [],
    },
    signalHistory: [],
    isBacktesting: false,
    backtestResult: null,
    backtestProgress: 0,
    isOptimizing: false,
    optimizationResult: null,
    optimizationProgress: 0,
  });

  const setActiveIndicators = (ids: string[]) => setState(prev => ({ ...prev, activeIndicators: ids }));
  const setScanning = (scanning: boolean) => setState(prev => ({ ...prev, isScanning: scanning }));
  const setScanResult = (result: any) => {
    setState(prev => ({ ...prev, lastScanResult: result }));
    if (result && result.signal !== 'HOLD') {
      addSignalToHistory(result);
    }
  };
  
  const addCustomIndicator = (indicator: CustomIndicator) => 
    setState(prev => ({ ...prev, customIndicators: [...prev.customIndicators, indicator] }));

  const toggleCustomIndicatorStatus = (id: string) => {
    setState(prev => {
      const activeCount = prev.customIndicators.filter(i => i.status === 'active').length;
      return {
        ...prev,
        customIndicators: prev.customIndicators.map(ind => {
          if (ind.id !== id) return ind;
          const newStatus = ind.status === 'active' ? 'inactive' : 'active';
          if (newStatus === 'active' && activeCount >= 3) return ind;
          return { ...ind, status: newStatus };
        })
      };
    });
  };

  const deleteCustomIndicator = (id: string) => 
    setState(prev => ({ ...prev, customIndicators: prev.customIndicators.filter(i => i.id !== id) }));

  const updateSandbox = (metrics: Partial<SandboxMetrics>) =>
    setState(prev => ({ ...prev, sandbox: { ...prev.sandbox, ...metrics } }));

  const addSandboxLog = (log: string) =>
    setState(prev => ({ 
      ...prev, 
      sandbox: { 
        ...prev.sandbox, 
        logs: [...prev.sandbox.logs.slice(-19), `[${new Date().toLocaleTimeString()}] ${log}`] 
      } 
    }));

  const addSignalToHistory = (signal: any) => {
    setState(prev => {
      // Evitar duplicados consecutivos de la misma señal
      const last = prev.signalHistory[0];
      if (last && last.signal === signal.signal && (Date.now() - new Date(last.timestamp).getTime() < 10000)) {
        return prev;
      }
      return {
        ...prev,
        signalHistory: [signal, ...prev.signalHistory].slice(0, 50)
      };
    });
  };

  const setBacktesting = (active: boolean) => setState(prev => ({ ...prev, isBacktesting: active }));
  const setBacktestResult = (result: any) => setState(prev => ({ ...prev, backtestResult: result }));
  const setBacktestProgress = (progress: number) => setState(prev => ({ ...prev, backtestProgress: progress }));

  const setOptimizing = (active: boolean) => setState(prev => ({ ...prev, isOptimizing: active }));
  const setOptimizationResult = (result: any) => setState(prev => ({ ...prev, optimizationResult: result }));
  const setOptimizationProgress = (progress: number) => setState(prev => ({ ...prev, optimizationProgress: progress }));

  return (
    <IndicatorStateContext.Provider value={{ 
      state, 
      setActiveIndicators, 
      setScanning, 
      setScanResult,
      addCustomIndicator,
      toggleCustomIndicatorStatus,
      deleteCustomIndicator,
      updateSandbox,
      addSandboxLog,
      addSignalToHistory,
      setBacktesting,
      setBacktestResult,
      setBacktestProgress,
      setOptimizing,
      setOptimizationResult,
      setOptimizationProgress
    }}>
      {children}
    </IndicatorStateContext.Provider>
  );
}

export function useIndicatorState() {
  const context = useContext(IndicatorStateContext);
  if (context === undefined) {
    throw new Error('useIndicatorState must be used within an IndicatorStateProvider');
  }
  return context;
}
