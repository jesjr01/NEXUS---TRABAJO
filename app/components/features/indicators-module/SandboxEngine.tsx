'use client';
import React from 'react';
import { useIndicatorState } from './IndicatorStateProvider';
import { Shield, Cpu, Database, Network, Terminal, Lock, Activity } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export function SandboxEngine() {
  const { state } = useIndicatorState();
  const { sandbox } = state;

  const statusColors = {
    idle: 'text-slate-500',
    provisioning: 'text-blue-400',
    isolated: 'text-purple-400',
    executing: 'text-emerald-400',
    cleanup: 'text-amber-400',
  };

  return (
    <div className="bg-black/40 border border-white/5 rounded-2xl p-6 backdrop-blur-xl space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Shield className="text-purple-400" size={18} />
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Sandbox de Ejecución</h3>
        </div>
        <div className={`flex items-center gap-2 px-3 py-1 bg-white/5 rounded-full border border-white/5 ${statusColors[sandbox.status]}`}>
          <div className={`w-1.5 h-1.5 rounded-full animate-pulse bg-current`} />
          <span className="text-[10px] uppercase font-mono tracking-widest font-bold">{sandbox.status}</span>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 gap-4">
        <div className="p-4 bg-white/5 border border-white/5 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">CPU Usage</span>
            <Cpu size={14} className="text-blue-400" />
          </div>
          <div className="flex items-end gap-2">
            <span className="text-2xl font-bold text-white">{sandbox.cpu}%</span>
            <div className="flex-1 h-1 bg-white/5 rounded-full mb-2 overflow-hidden">
              <motion.div 
                className="h-full bg-blue-500"
                initial={{ width: 0 }}
                animate={{ width: `${sandbox.cpu}%` }}
              />
            </div>
          </div>
        </div>

        <div className="p-4 bg-white/5 border border-white/5 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Memory</span>
            <Database size={14} className="text-purple-400" />
          </div>
          <div className="flex items-end gap-2">
            <span className="text-2xl font-bold text-white">{sandbox.memory}MB</span>
            <div className="flex-1 h-1 bg-white/5 rounded-full mb-2 overflow-hidden">
              <motion.div 
                className="h-full bg-purple-500"
                initial={{ width: 0 }}
                animate={{ width: `${(sandbox.memory / 512) * 100}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Security Constraints */}
      <div className="grid grid-cols-3 gap-2">
        <div className="flex flex-col items-center gap-2 p-3 bg-emerald-500/5 border border-emerald-500/10 rounded-xl">
          <Network size={16} className="text-red-400" />
          <span className="text-[8px] text-slate-400 uppercase text-center">Network Blocked</span>
        </div>
        <div className="flex flex-col items-center gap-2 p-3 bg-emerald-500/5 border border-emerald-500/10 rounded-xl">
          <Lock size={16} className="text-emerald-400" />
          <span className="text-[8px] text-slate-400 uppercase text-center">Isolated FS</span>
        </div>
        <div className="flex flex-col items-center gap-2 p-3 bg-emerald-500/5 border border-emerald-500/10 rounded-xl">
          <Activity size={16} className="text-blue-400" />
          <span className="text-[8px] text-slate-400 uppercase text-center">Resource Cap</span>
        </div>
      </div>

      {/* Console Output */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 px-1">
          <Terminal size={14} className="text-slate-500" />
          <span className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Kernel Logs</span>
        </div>
        <div className="h-32 bg-black/60 border border-white/5 rounded-xl p-3 font-mono text-[10px] overflow-y-auto space-y-1 scrollbar-hide">
          <AnimatePresence mode="popLayout">
            {sandbox.logs.length === 0 ? (
              <span className="text-slate-700 italic">Esperando inicialización...</span>
            ) : (
              sandbox.logs.map((log, i) => (
                <motion.div
                  key={`${log}-${i}`}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="text-slate-400 border-l border-white/10 pl-2"
                >
                  {log}
                </motion.div>
              ))
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
