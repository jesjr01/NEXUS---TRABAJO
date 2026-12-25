'use client';
import React, { useState, useRef } from 'react';
import { Upload, FileCode, CheckCircle2, AlertCircle, X, ShieldCheck } from 'lucide-react';
import { useIndicatorState, CustomIndicator } from './IndicatorStateProvider';
import { ExecutionGateway } from './core/ExecutionGateway';



export function IndicatorUploadManager() {
  const { addCustomIndicator } = useIndicatorState();
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setUploading(true);
    setError(null);

    const result = await ExecutionGateway.processUpload(file);

    if (!result.success) {
      setError(result.error || 'Error de validación');
      setUploading(false);
      return;
    }

    const newIndicator: CustomIndicator = {
      id: crypto.randomUUID(),
      name: file.name.split('.')[0],
      filename: file.name,
      version: '1.0.0',
      type: (file.name.endsWith('.ex5') || file.name.endsWith('.mq5')) ? 'compiled' : 'script',
      status: 'inactive',
      signature: result.signature || 'SIG_UNKNOWN',
      uploadDate: new Date().toISOString(),
      code: result.code,
    };

    addCustomIndicator(newIndicator);
    setUploading(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={onDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`relative border-2 border-dashed rounded-2xl p-8 transition-all duration-300 cursor-pointer flex flex-col items-center justify-center text-center ${
          isDragging ? 'border-purple-500 bg-purple-500/5' : 'border-white/10 hover:border-white/20 bg-white/5'
        }`}
      >
        <input
          type="file"
          ref={fileInputRef}
          className="hidden"
          onChange={(e) => e.target.files && handleFile(e.target.files[0])}
          accept=".ex5,.mq5,.py,.js"
        />

        {uploading ? (
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 border-4 border-purple-500/20 border-t-purple-500 rounded-full animate-spin" />
            <p className="text-sm font-medium text-white">Validando Firma Digital...</p>
          </div>
        ) : (
          <>
            <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4 border border-white/5">
              <Upload className={isDragging ? 'text-purple-400' : 'text-slate-400'} size={32} />
            </div>
            <h4 className="text-lg font-bold text-white mb-1">Subir Indicador MT5</h4>
            <p className="text-xs text-slate-500 max-w-[200px]">Arrastra archivos .ex5, .mq5 o scripts personalizados</p>
          </>
        )}
      </div>

      {error && (
        <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center gap-3 text-red-400 text-xs">
          <AlertCircle size={16} />
          {error}
          <button onClick={() => setError(null)} className="ml-auto"><X size={14} /></button>
        </div>
      )}

      <div className="flex items-center gap-2 px-2">
        <ShieldCheck className="text-emerald-400" size={14} />
        <span className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Validación de Compatibilidad Activa</span>
      </div>
    </div>
  );
}
