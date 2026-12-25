import { despacharAlMotor } from '@/app/sistemas_autonomos/motor_cuantico';

// ==============================================================================
// ⚡ DEMONIO CLON HFT — PUERTA DE DELEGACIÓN AL MOTOR CUÁNTICO
// ==============================================================================
// Este archivo mantiene su firma pública intacta para que el Recepcionista
// lo llame exactamente igual que antes. Internamente, ya no ejecuta matemáticas.
// Su única responsabilidad es recibir el paquete y despacharlo al Motor Autónomo.
//
// La lógica matemática completa (evaluateSignals, gestión de señales, telemetría)
// reside ahora en:
//   app/sistemas_autonomos/motor_cuantico/MotorController.ts
//
// ⚠️  NO SE MODIFICÓ TradingEngineService.ts NI BackendCoreService.ts
// ==============================================================================

export class DemonioClonHFT {
  public static async procesarVelas(symbol: string, timeframe: string, chartData: any[]) {
    // Despacha el paquete al Motor Cuántico Autónomo y regresa inmediatamente.
    // El Motor procesará la matemática en su propio ciclo asíncrono aislado.
    despacharAlMotor(symbol, timeframe, chartData);
  }
}
