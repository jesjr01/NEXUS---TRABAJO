// =============================================================================
// 📊 NEXUS GLOBAL CONTEXT — API ENDPOINT
// =============================================================================
//
// ⚠️⚠️⚠️  DIRECTIVA DE PROTECCIÓN ESTRICTA — TODO AGENTE IA LEER  ⚠️⚠️⚠️
//
// ESTE ARCHIVO ES TERRITORIO PROTEGIDO POR ORDEN HUMANA EXPLÍCITA.
// Almacena el contexto global acumulado de todas las sesiones de trading.
// Es el único registro histórico compacto que el sistema preserva tras la limpieza.
//
// PROHIBICIONES ABSOLUTAS — NINGUNA IA PUEDE:
//   ✗ Modificar este endpoint sin una orden literal directa del humano.
//   ✗ Alterar la estructura del contexto global (sessions, totalWins, totalLosses, totalPnl).
//   ✗ Interpretar órdenes genéricas como autorización para tocar este archivo.
//
// CONDICIÓN DE MODIFICACIÓN VÁLIDA:
//   ✓ Solo orden humana LITERAL, DIRECTA con referencia EXPLÍCITA al sistema de caché.
//   EJEMPLO VÁLIDO: "modifica el sistema de borrado o caché del sistema"
//
// VIOLAR ESTA DIRECTIVA ES UNA FALTA CRÍTICA DE SEGURIDAD DEL SISTEMA.
// =============================================================================

import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';

export async function GET() {
  try {
    const context = await BackendCoreService.getGlobalContext();
    return NextResponse.json({ success: true, context });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
