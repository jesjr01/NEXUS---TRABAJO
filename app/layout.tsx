import type {Metadata} from 'next';
import { Inter, Space_Grotesk, JetBrains_Mono } from 'next/font/google';
import './globals.css'; // Global styles

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-display',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'Nexus Market Engine',
  description: 'Plataforma web para integración de MetaTrader 5 con modelos de Inteligencia Artificial para predicción de precios financieros.',
};

import { SettingsProvider } from './context/SettingsContext';
import { AuthProvider } from './context/AuthContext';

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="es" className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-slate-950 text-slate-50 antialiased selection:bg-indigo-500/30 min-h-screen" suppressHydrationWarning>
        <AuthProvider>
          <SettingsProvider>
            {/* Neo-SaaS Aurora Background */}
            <div className="fixed inset-0 z-[-1] overflow-hidden pointer-events-none">
              <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-indigo-600/20 blur-[120px] rounded-full mix-blend-screen" />
              <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-emerald-600/15 blur-[120px] rounded-full mix-blend-screen" />
              <div className="absolute top-[40%] left-[60%] w-[30%] h-[30%] bg-purple-600/15 blur-[100px] rounded-full mix-blend-screen" />
            </div>
            {children}
          </SettingsProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
