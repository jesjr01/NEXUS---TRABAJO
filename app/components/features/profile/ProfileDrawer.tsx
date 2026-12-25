'use client';
import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, User, Camera, Image as ImageIcon, Check, Copy, ExternalLink, Shield, Plus, Users, FlaskConical, Settings, Trash2, Ban, CheckCircle, Menu, LogOut, ChevronRight, Activity, Bell, BookOpen, ShieldCheck } from 'lucide-react';
import { useSettings } from '../../../hooks/useSettings';
import { useAuth } from '../../../context/AuthContext';

interface ProfileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate?: (view: string) => void;
}

const generateAvatar = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

const DEFAULT_AVATARS = [
  generateAvatar(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g1" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#4f46e5"/><stop offset="100%" stop-color="#06b6d4"/></linearGradient></defs><rect width="100" height="100" fill="url(#g1)"/><polygon points="50,20 80,40 80,70 50,90 20,70 20,40" fill="white" opacity="0.8"/></svg>`),
  generateAvatar(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g2" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#9333ea"/><stop offset="100%" stop-color="#ec4899"/></linearGradient></defs><rect width="100" height="100" fill="url(#g2)"/><circle cx="50" cy="50" r="35" fill="white" opacity="0.8"/><circle cx="60" cy="40" r="10" fill="url(#g2)"/></svg>`),
  generateAvatar(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g3" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#059669"/><stop offset="100%" stop-color="#10b981"/></linearGradient></defs><rect width="100" height="100" fill="url(#g3)"/><polygon points="50,15 85,50 50,85 15,50" fill="white" opacity="0.8"/></svg>`),
  generateAvatar(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g4" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#d97706"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient></defs><rect width="100" height="100" fill="url(#g4)"/><polygon points="50,20 85,80 15,80" fill="white" opacity="0.8"/></svg>`),
  generateAvatar(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g5" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#e11d48"/><stop offset="100%" stop-color="#f43f5e"/></linearGradient></defs><rect width="100" height="100" fill="url(#g5)"/><path d="M0,50 Q25,20 50,50 T100,50 L100,100 L0,100 Z" fill="white" opacity="0.5"/><circle cx="50" cy="30" r="15" fill="white" opacity="0.9"/></svg>`),
  generateAvatar(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g6" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#0891b2"/><stop offset="100%" stop-color="#3b82f6"/></linearGradient></defs><rect width="100" height="100" fill="url(#g6)"/><path d="M20,20 L80,20 L80,80 L20,80 Z M40,20 L40,80 M60,20 L60,80 M20,40 L80,40 M20,60 L80,60" stroke="white" stroke-width="4" fill="none" opacity="0.8"/></svg>`),
  generateAvatar(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g7" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#312e81"/><stop offset="100%" stop-color="#6366f1"/></linearGradient></defs><rect width="100" height="100" fill="url(#g7)"/><polygon points="50,10 60,40 90,50 60,60 50,90 40,60 10,50 40,40" fill="white" opacity="0.8"/></svg>`),
  generateAvatar(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g8" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#475569"/></linearGradient></defs><rect width="100" height="100" fill="url(#g8)"/><circle cx="35" cy="50" r="20" fill="white" opacity="0.9"/><circle cx="65" cy="50" r="20" fill="white" opacity="0.5"/></svg>`),
];

import Image from 'next/image';

export function ProfileDrawer({ isOpen, onClose, onNavigate }: ProfileDrawerProps) {
  const { settings, updateSettings } = useSettings();
  const { user, authorizedUsers, addAuthorizedUser, updateUserStatus, removeAuthorizedUser, mockLoginForSandbox, mockUserLoginForSandbox, logout } = useAuth();
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);

  const copyId = () => {
    navigator.clipboard.writeText(settings.userProfile.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const selectAvatar = (url: string) => {
    updateSettings({
      userProfile: { ...settings.userProfile, avatar: url }
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        updateSettings({
          userProfile: { ...settings.userProfile, avatar: reader.result as string }
        });
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Overlay */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
          />

          {/* Drawer */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed top-0 right-0 h-full w-full max-w-md bg-slate-950/90 backdrop-blur-2xl border-l border-white/10 z-[101] shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="p-6 border-b border-white/5 flex justify-between items-center bg-white/5">
              <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
                <Menu className="text-indigo-400" /> Menú General
              </h2>
              <button 
                onClick={() => { onClose(); setShowSettingsPanel(false); }}
                className="p-2 hover:bg-white/10 rounded-full transition-colors text-slate-400 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            {showSettingsPanel ? (
              <div className="flex-1 overflow-y-auto p-8 space-y-6 custom-scrollbar">
                <button onClick={() => setShowSettingsPanel(false)} className="text-indigo-400 hover:text-indigo-300 text-sm flex items-center gap-2 mb-4">
                  Volver al Perfil
                </button>
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  <Settings className="text-indigo-400" /> Configuración de Perfil
                </h3>

                <div className="w-full flex flex-col items-center gap-2 bg-white/5 p-4 rounded-xl border border-white/5">
                  <span className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">ID Único de Operador</span>
                  <div className="flex items-center gap-2 bg-black/40 px-3 py-1.5 rounded-lg border border-white/5 w-full justify-center group/id">
                    <code className="text-xs text-emerald-400 font-mono">{settings?.userProfile?.id || 'ID-PENDING'}</code>
                    <button 
                      onClick={copyId}
                      className="text-slate-500 hover:text-white transition-colors"
                    >
                      {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="text-sm font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                    <User size={16} className="text-indigo-400" /> Datos Personales
                  </h4>
                  <div className="space-y-3">
                    <div>
                      <label className="text-[10px] text-slate-500 uppercase font-bold mb-1 block">Nombre de Usuario</label>
                      <input 
                        type="text" 
                        value={settings.userProfile.name}
                        onChange={(e) => updateSettings({ userProfile: { ...settings.userProfile, name: e.target.value } })}
                        className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 uppercase font-bold mb-1 block">Título / Rol</label>
                      <input 
                        type="text" 
                        value={settings.userProfile.role}
                        onChange={(e) => updateSettings({ userProfile: { ...settings.userProfile, role: e.target.value } })}
                        className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] text-slate-500 uppercase font-bold mb-1 block">Nivel de Experiencia</label>
                        <select 
                          value={settings.userProfile.experienceLevel || 'Intermedio'}
                          onChange={(e) => updateSettings({ userProfile: { ...settings.userProfile, experienceLevel: e.target.value as any } })}
                          className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 appearance-none"
                        >
                          <option value="Principiante">Principiante</option>
                          <option value="Intermedio">Intermedio</option>
                          <option value="Avanzado">Avanzado</option>
                          <option value="Institucional">Institucional</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-500 uppercase font-bold mb-1 block">Zona Horaria</label>
                        <select 
                          value={settings.userProfile.timezone || 'UTC'}
                          onChange={(e) => updateSettings({ userProfile: { ...settings.userProfile, timezone: e.target.value } })}
                          className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 appearance-none"
                        >
                          <option value="UTC">UTC</option>
                          <option value="America/New_York">New York (EST)</option>
                          <option value="Europe/London">London (GMT)</option>
                          <option value="Asia/Tokyo">Tokyo (JST)</option>
                          <option value="Australia/Sydney">Sydney (AEST)</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="text-sm font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                    <ImageIcon size={16} className="text-indigo-400" /> Seleccionar Avatar
                  </h4>
                  <div className="grid grid-cols-4 gap-3">
                    {DEFAULT_AVATARS.map((url, idx) => (
                      <button
                        key={idx}
                        onClick={() => selectAvatar(url)}
                        className={`relative aspect-square rounded-xl border-2 transition-all hover:scale-105 overflow-hidden bg-white/5
                          ${settings.userProfile.avatar === url ? 'border-indigo-500 shadow-[0_0_15px_rgba(99,102,241,0.4)]' : 'border-white/5 hover:border-white/20'}
                        `}
                      >
                        <Image 
                          src={url} 
                          alt={`Avatar ${idx}`} 
                          fill
                          className="object-cover" 
                          referrerPolicy="no-referrer"
                        />
                        {settings.userProfile.avatar === url && (
                          <div className="absolute inset-0 bg-indigo-500/20 flex items-center justify-center">
                            <Check size={20} className="text-white drop-shadow-lg" />
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="pt-2">
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full py-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-sm font-medium text-white transition-colors flex items-center justify-center gap-2"
                    >
                      <Camera size={16} /> Subir Imagen Personalizada
                    </button>
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      onChange={handleFileUpload} 
                      className="hidden" 
                      accept="image/*"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-white/5 p-4 rounded-xl border border-white/5">
                    <p className="text-[10px] text-slate-500 uppercase font-bold mb-1">Miembro desde</p>
                    <p className="text-sm text-white font-mono">
                      {settings?.userProfile?.joinedAt ? new Date(settings.userProfile.joinedAt).toLocaleDateString() : 'N/A'}
                    </p>
                  </div>
                  <div className="bg-white/5 p-4 rounded-xl border border-white/5">
                    <p className="text-[10px] text-slate-500 uppercase font-bold mb-1">Nivel</p>
                    <p className="text-sm text-white font-mono">{settings?.userProfile?.experienceLevel || 'Elite Pro'}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar flex flex-col">
                {/* Compact Profile Card */}
                <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center gap-4 shadow-lg relative overflow-hidden group">
                  <div className="absolute inset-0 bg-gradient-to-r from-indigo-500/10 to-emerald-500/10 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                  
                  <div className="h-16 w-16 rounded-full border-2 border-indigo-500/50 p-0.5 bg-black/40 overflow-hidden relative shrink-0 shadow-[0_0_15px_rgba(99,102,241,0.2)]">
                    {settings?.userProfile?.avatar ? (
                      <Image 
                        src={settings.userProfile.avatar} 
                        alt="Avatar" 
                        fill
                        className="rounded-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-indigo-500/20 rounded-full">
                        <User size={24} className="text-indigo-400" />
                      </div>
                    )}
                  </div>
                  
                  <div className="flex-1 min-w-0 z-10">
                    <h3 className="text-lg font-display font-bold text-white truncate">{user?.name || settings?.userProfile?.name || 'Operador'}</h3>
                    <p className="text-indigo-400 text-xs font-mono font-medium truncate">{user?.role || settings?.userProfile?.role || 'Trader'}</p>
                    <div className="flex items-center gap-2 mt-1.5">
                      <div className="flex items-center gap-1 bg-black/40 border border-white/10 px-2 py-0.5 rounded text-slate-400 font-mono truncate max-w-[120px] group/id cursor-pointer hover:text-white transition-colors" onClick={copyId} title="Copiar ID">
                        <span className="text-[10px]">ID: {settings?.userProfile?.id?.substring(0,8) || 'PENDING'}</span>
                        {copied ? <Check size={10} className="text-emerald-500" /> : <Copy size={10} className="opacity-0 group-hover/id:opacity-100 transition-opacity" />}
                      </div>
                      <span className="text-[10px] text-slate-500 truncate">{settings?.userProfile?.experienceLevel || 'Intermedio'}</span>
                    </div>
                  </div>

                  <button 
                    onClick={() => setShowSettingsPanel(true)}
                    className="p-2.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-slate-300 hover:text-white transition-colors shrink-0 flex flex-col items-center justify-center gap-1 z-10"
                    title="Editar Perfil"
                  >
                    <Settings size={16} />
                    <span className="text-[8px] uppercase font-bold">Editar</span>
                  </button>
                </div>

                {/* Quick Actions / Suggestions for UX */}
                <div className="grid grid-cols-2 gap-3">
                  <button className="bg-white/5 hover:bg-white/10 border border-white/5 rounded-xl p-4 flex flex-col items-center justify-center gap-2 transition-colors group">
                    <Activity size={20} className="text-emerald-400 group-hover:scale-110 transition-transform" />
                    <span className="text-xs font-medium text-slate-300">Mi Rendimiento</span>
                  </button>
                  <button className="bg-white/5 hover:bg-white/10 border border-white/5 rounded-xl p-4 flex flex-col items-center justify-center gap-2 transition-colors group">
                    <Bell size={20} className="text-amber-400 group-hover:scale-110 transition-transform" />
                    <span className="text-xs font-medium text-slate-300">Notificaciones</span>
                  </button>
                </div>

                {/* Menu Options */}
                <div className="space-y-1">
                  <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 px-2">Opciones del Sistema</h4>
                  
                  {user?.role === 'CREADOR' && (
                    <>
                      <button 
                        onClick={() => {
                          if (onNavigate) onNavigate('admin');
                        }}
                        className="w-full p-3 bg-gradient-to-r from-emerald-600/10 to-teal-600/10 hover:from-emerald-500/20 hover:to-teal-500/20 border border-emerald-500/20 text-emerald-400 rounded-xl font-medium transition-all flex items-center justify-between group"
                      >
                        <div className="flex items-center gap-3">
                          <Shield size={18} />
                          Administrar Usuarios
                        </div>
                        <ExternalLink size={16} className="opacity-50 group-hover:opacity-100 transition-all" />
                      </button>

                      <button className="w-full p-3 bg-white/5 hover:bg-white/10 border border-white/5 text-slate-300 hover:text-white rounded-xl font-medium transition-all flex items-center justify-between group">
                        <div className="flex items-center gap-3">
                          <BookOpen size={18} className="text-blue-400" />
                          Documentación API
                        </div>
                        <ChevronRight size={16} className="opacity-50 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                      </button>
                    </>
                  )}

                  <button className="w-full p-3 bg-white/5 hover:bg-white/10 border border-white/5 text-slate-300 hover:text-white rounded-xl font-medium transition-all flex items-center justify-between group">
                    <div className="flex items-center gap-3">
                      <ShieldCheck size={18} className="text-purple-400" />
                      Seguridad y Privacidad
                    </div>
                    <ChevronRight size={16} className="opacity-50 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                  </button>
                </div>

                <div className="flex-1"></div>

                {/* Action Buttons */}
                <div className="space-y-3 mt-auto pt-6 border-t border-white/5">
                  {!user ? (
                    <div className="grid grid-cols-1 gap-3">
                      <button 
                        onClick={mockLoginForSandbox}
                        className="w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl font-bold shadow-lg shadow-purple-500/20 transition-all flex items-center justify-center gap-2 group text-sm"
                      >
                        <FlaskConical size={16} />
                        Simular Admin (Demo)
                      </button>
                      <button 
                        onClick={mockUserLoginForSandbox}
                        className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl font-bold shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 group text-sm"
                      >
                        <User size={16} />
                        Simular Usuario Básico (Demo)
                      </button>
                    </div>
                  ) : (
                    <button 
                      onClick={logout}
                      className="w-full py-3 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 rounded-xl font-bold transition-all flex items-center justify-center gap-2 group text-sm"
                    >
                      <LogOut size={16} className="group-hover:-translate-x-1 transition-transform" />
                      Cerrar Sesión
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Footer */}
            <div className="p-6 border-t border-white/5 text-center">
              <p className="text-[10px] text-slate-600 uppercase tracking-widest font-bold">
                Nexus Market Engine v2.6.0 (Admin & RBAC Active)
              </p>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
