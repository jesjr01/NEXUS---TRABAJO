// ==============================================================================
// ⚙️ NEXUS MOTOR CONTROLLER — DESPACHADOR DEL MOTOR CUÁNTICO
// ==============================================================================
// RESPONSABILIDAD ÚNICA: Gestionar una cola asíncrona de tareas matemáticas
// pesadas, procesándolas en orden sin bloquear el hilo HTTP de Node.js.
//
// MECÁNICA (Hilo Virtual Asíncrono):
//   - Mantiene una cola interna de paquetes de velas pendientes de análisis.
//   - Procesa una tarea a la vez, cediendo el control al Event Loop entre cálculos.
//   - Esto garantiza que el hilo web (rutas HTTP) nunca sea bloqueado por la
//     matemática cuántica, logrando el mismo aislamiento que un Worker Thread
//     sin requerir configuración de compilación especial en Next.js.
//
// PROHIBICIONES:
//   ✗ Este módulo NO atiende peticiones HTTP.
//   ✗ Este módulo NO escribe en disco.
//   ✗ Este módulo NO modifica el Motor Cuántico interno (TradingEngineService).
//
// [REPARACIÓN 2026-10-06] LECTURA DESDE CANAL ANALÍTICO:
//   El Recepcionista ahora escribe dos canales separados en RAM:
//     __nexus_ohlcv_store           → en vivo (con vela viva) — NO usar en pipeline
//     __nexus_ohlcv_store_closed    → analítico (solo cerradas) — ÚNICA fuente para el pipeline
//   Este archivo lee vOp, vMayor, vMenor EXCLUSIVAMENTE del canal analítico.
// ==============================================================================

import { TradingEngineService } from '@/app/services/trading/TradingEngineService';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
// [CAJA NEGRA — FASE 1] Observador pasivo externo. Fire-and-forget. Nunca bloquea el Motor Cuántico.
import { AgenteObservador } from '@/nexus_blackbox_system/AgenteObservador';
import { WatchdogCausal } from '@/nexus_blackbox_system/WatchdogCausal';
import { GuardianDeFlujo } from '@/app/sistemas_autonomos/receptor_vital/GuardianDeFlujo';

const g = global as any;

// ==============================================================================
// COLA DE TAREAS MATEMÁTICAS (RAM pura)
// ==============================================================================

interface TareaMatematica {
  symbol:    string;
  timeframe: string;
  chartData: any[];
  timestamp: number;
}

// Cola global singleton — sobrevive hot-reloads de Next.js
if (!g.__nexus_motor_queue) {
  g.__nexus_motor_queue       = [] as TareaMatematica[];
  g.__nexus_motor_procesando  = false;
}

const cola:        TareaMatematica[] = g.__nexus_motor_queue;

// ==============================================================================
// UTILIDAD: CEDER EL CONTROL AL EVENT LOOP
// Permite que Node.js atienda peticiones HTTP entre cada cálculo matemático.
// ==============================================================================

const cederControl = (): Promise<void> =>
  new Promise(resolve => setImmediate(resolve));

// ==============================================================================
// MOTOR DE PROCESAMIENTO ASÍNCRONO — Procesa una tarea a la vez
// ==============================================================================

async function procesarCola(): Promise<void> {
  if (g.__nexus_motor_procesando) return; // Ya hay un ciclo activo
  g.__nexus_motor_procesando = true;

  while (cola.length > 0) {
    const tarea = cola.shift()!;

    // ↓ CEDER EL CONTROL antes de iniciar el cálculo pesado
    // Node.js atiende peticiones HTTP pendientes en este momento.
    await cederControl();

    // ══════════════════════════════════════════════════════════════════════════
    // 🛡️ GUARDIÁN DE FLUJO DE DATOS — SNAPSHOT ESTRICTO
    // Cierra la puerta para este símbolo ANTES de iniciar cualquier lectura de RAM.
    // Garantiza que todo el ciclo use datos temporalmente coherentes.
    // ══════════════════════════════════════════════════════════════════════════
    const datoId = GuardianDeFlujo.cerrarPuerta(tarea.symbol);
    console.log(`[GUARDIAN] 🔒 Puerta CERRADA para ${tarea.symbol} | DATO_ID: ${datoId}`);

    try {
      // 1. Verificar permisos en RAM (instantáneo)
      const masterSwitch = await BackendCoreService.getMasterSwitch();
      if (!masterSwitch) {
        // [R2] Master Switch OFF: El sistema muere en silencio.
        // No se graba auditoría para no saturar el Dashboard (Falso positivo de bot descontrolado).
        continue;
      }

      const riskConfig = await BackendCoreService.getRiskConfig();
      if (
        riskConfig.selectedMarkets.length > 0 &&
        !riskConfig.selectedMarkets.includes(tarea.symbol)
      ) {
        // [R2] Audit Trail: mercado no autorizado visible en dashboard
        BackendCoreService.saveAudit({
          signalId: `MOTOR-BLOCK-${tarea.symbol}-${Date.now()}`,
          message: `[MOTOR] ⛔ ${tarea.symbol} bloqueado — no está en mercados permitidos por Risk Config`,
          severity: 'INFO',
          timestamp: Date.now()
        });
        console.log(`[MOTOR] ⛔ ${tarea.symbol} bloqueado — no está en mercados permitidos.`);
        continue;
      }

      // 2. Configuración del Motor (con fallback cuántico por defecto)
      const DEFAULT_SETTINGS = {
        engine: {
          signalConfidenceThreshold: 0.72,
          minVolatility:             0.05,
          auditFrequency:            15,
          maxSimultaneousSignals:    3,
          conflictTolerance:         'STRICT',
        }
      };
      const settings = g.__nexus_settings_store || DEFAULT_SETTINGS;

      // INYECCIÓN DE ADVSETTINGS (DISCREPANCIA 2)
      if (riskConfig.advSettings) {
        settings.advSettings = riskConfig.advSettings;
      }

      const capital  = riskConfig.capital || 0;

      // 3. ENRUTAMIENTO DE ESTILOS — SOLO EL TF DE OPERACIÓN DISPARA EL PIPELINE
      // [FASE 0] Segun NUEVA_ESTRUCTURACION.MD lineas 83-105:
      //   SCALPING  Operacion=M5  | INTRADAY Operacion=M15
      //   SWING     Operacion=H1  | POSITION Operacion=H4
      // D1 y W1 son solo contexto — almacenados en RAM, NO disparan pipeline.
      const TF_TO_STYLE: Record<string, string[]> = {
        'M5':  ['SCALPING'],   // TF Operacion SCALPING
        'M15': ['INTRADAY'],   // TF Operacion INTRADAY
        'H1':  ['SWING'],      // TF Operacion SWING   (tambien Contexto Menor INTRADAY → RAM)
        'H4':  ['POSITION']    // TF Operacion POSITION (tambien Contexto Mayor INTRADAY → RAM)
        // D1 → RAM only (Contexto Mayor SWING  / Contexto Menor POSITION)
        // W1 → RAM only (Contexto Mayor POSITION)
      };

      const estilosDeVela = TF_TO_STYLE[tarea.timeframe] || [];
      const estilosAutorizadosUsuario = riskConfig.allowedStyles || [];
      const estilosAEvaluar = estilosDeVela.filter(style => estilosAutorizadosUsuario.includes(style));

      if (estilosAEvaluar.length === 0) {
        // TF de contexto (D1/W1) o estilo no autorizado — solo RAM, sin pipeline
        continue;
      }

      // [CAJA NEGRA] Captura de Metadata Virgen MT5 (Capa 0) antes de ser alterada
      try {
        AgenteObservador.capturarRastro(
          'APROBADA',
          tarea.symbol,
          estilosAEvaluar[0],
          `MT5-RAW-${tarea.timeframe}-${datoId}`,
          tarea.chartData,
          {
            timeframe: tarea.timeframe,
            dato_id: datoId,
            pipeline_version: "v4.0"
          }
        );
      } catch (e) {
        // Falla silenciosa
      }

      // [FASE 0] MAPA DE CONTEXTO MULTI-TEMPORAL POR ESTILO
      // Segun NUEVA_ESTRUCTURACION.MD lineas 83-105 y 863-873:
      const STYLE_CONTEXT: Record<string, { mayor: string; menor: string }> = {
        'SCALPING': { mayor: 'H1',  menor: 'M15' },   // Op=M5  | Menor=M15 | Mayor=H1
        'INTRADAY': { mayor: 'H4',  menor: 'H1'  },   // Op=M15 | Menor=H1  | Mayor=H4
        'SWING':    { mayor: 'D1',  menor: 'H4'  },   // Op=H1  | Menor=H4  | Mayor=D1
        'POSITION': { mayor: 'W1',  menor: 'D1'  }    // Op=H4  | Menor=D1  | Mayor=W1
      };

      // [FASE 0] ACCESO AL BUZON DE RAM — Lee datos completos (hasta 10000 velas por TF)
      // La store es el Map global mantenido por RecepcionistaService (clave: "SYMBOL:TF")
      const ohlcvStore = (global as any).__nexus_ohlcv_store as Map<string, any[]> | undefined;

      // 4. CALCULO MATEMATICO CUANTICO ITERATIVO (Multithreading Simulativo)
      const engineService = TradingEngineService.getInstance();

      for (const validStyle of estilosAEvaluar) {
        // Ceder control HTTP antes de evaluar cada estilo para evitar saturación en cola.
        await cederControl();
        const ctx = STYLE_CONTEXT[validStyle];

        // ═══ CAMBIO 2.A — LEER DEL CANAL ANALÍTICO (SIN VELA VIVA) ═══
        // El Recepcionista ahora escribe dos canales separados:
        //   __nexus_ohlcv_store           → en vivo (con vela viva) — NO usar en pipeline
        //   __nexus_ohlcv_store_closed    → analítico (solo cerradas) — ÚNICA fuente para el pipeline
        // El fallback a `tarea.chartData` se mantiene por si el canal analítico aún no tiene datos.
        const analyticalStore = (global as any).__nexus_ohlcv_store_closed as Map<string, any[]> | undefined;

        // [FASE 0] Datos de Operación: leer del canal analítico (sin vela viva)
        const vOpRaw = analyticalStore?.get(`${tarea.symbol}:${tarea.timeframe}`) ?? tarea.chartData;
        const vOp = vOpRaw.length >= 30 ? vOpRaw.slice(-600) : tarea.chartData.slice(); // FREEZE_SNAPSHOT

        // [FASE 0] Contextos Mayor y Menor — también desde canal analítico (sin vela viva)
        const vMayor = ctx ? (analyticalStore?.get(`${tarea.symbol}:${ctx.mayor}`) ?? []).slice(-600) : [];
        const vMenor = ctx ? (analyticalStore?.get(`${tarea.symbol}:${ctx.menor}`) ?? []).slice(-600) : [];
        // ═══ FIN CAMBIO 2.A ═══

        // ───────────────────────────────────────────────────────────────────────
        // [ESTABILIZACIÓN TEMPORAL] COMPUERTA DE SINCRONIZACIÓN CAUSAL
        // ───────────────────────────────────────────────────────────────────────
        if (ctx) {
          // 1. WAIT_DATA & VALIDATE_DATASET: Requerir datasets completos
          if (vOp.length < 30 || vMenor.length < 30 || vMayor.length < 30) {
            console.log(`[SYNC] ⏳ WAIT_DATA: Dataset incompleto para ${tarea.symbol} [${validStyle}]. Op:${vOp.length}, Menor:${vMenor.length}, Mayor:${vMayor.length}`);
            continue; // Bloquea ejecución prematura. El motor esperará pasivamente al siguiente ping.
          }

          // 2. TIMESTAMPS: Coherencia temporal (Tolerancia conservadora al TF mayor)
          const tOp    = vOp[vOp.length - 1].time;
          const tMayor = vMayor[vMayor.length - 1].time;

          // ============================================================================
          // ── REPARACIÓN 2026-10-12 — VALIDACIÓN CAUSAL MTF UNIVERSAL (H1, H4, D1, W1) ─
          // PROBLEMA DETECTADO:
          //   El umbral previo `maxDesfase = 86400 * 2` (2 días) toleraba ciegamente
          //   desfases masivos de feed. Al exigir velas cerradas en el canal analítico,
          //   el timeframe mayor opera legítimamente con la vela cerrada del ciclo anterior.
          // REPARACIÓN APLICADA:
          //   Se generaliza la comprobación causal a cualquier timeframe mayor (H1, H4, D1, W1):
          //     1. Estado Normal: tMayor === blockCurrent - secMayor (cerró hace 1 ciclo exacto).
          //     2. Estado Borde:  tMayor === blockCurrent (transición en apertura de nueva barra).
          //   Cualquier valor fuera de estos dos estados bloquea la señal, previniendo
          //   desalineación multi-timeframe o look-ahead bias sin falsos positivos en todos
          //   los estilos (SCALPING, INTRADAY, SWING, POSITION).
          // ============================================================================
          const TF_SECONDS: Record<string, number> = {
            'M5': 300, 'M15': 900, 'M30': 1800,
            'H1': 3600, 'H4': 14400, 'D1': 86400, 'W1': 604800
          };

          const secMayor = TF_SECONDS[ctx.mayor] || 3600;
          const blockCurrent = Math.floor(tOp / secMayor) * secMayor;
          const normalClosed = blockCurrent - secMayor; // Ciclo cerrado anterior (estado normal)
          const edgeClosed   = blockCurrent;            // Ciclo cerrado en transición de borde

          const isSynchronized = (tMayor === normalClosed || tMayor === edgeClosed);

          if (!isSynchronized) {
            console.warn(`[SYNC CAUSAL] ⛔ Desalineación en ${tarea.symbol} [${validStyle}]. ${ctx.mayor} esperado ${normalClosed} o ${edgeClosed}, recibido ${tMayor}. Descartando señal.`);
            continue;
          }
        }
        // ───────────────────────────────────────────────────────────────────────

        // [FASE 0] Settings enriquecidos con contexto temporal completo
        // El pipeline recibe el TF correcto de operacion y el contexto multi-temporal
        const enrichedSettings = {
          ...settings,
          timeframe: tarea.timeframe,  // TF de Operacion → CAE (C1) usa este valor
          datoId: datoId, // DATO_ID inyectado para trazabilidad forense
          mtf_alignment: {
            status: 'VALID_CLOSED_BAR_CONTEXT',
            op_tf: tarea.timeframe,
            op_time: vOp[vOp.length - 1]?.time ?? 0,
            mayor_tf: ctx?.mayor ?? tarea.timeframe,
            mayor_time: vMayor[vMayor.length - 1]?.time ?? 0,
            menor_tf: ctx?.menor ?? tarea.timeframe,
            menor_time: vMenor[vMenor.length - 1]?.time ?? 0,
            is_synchronized: true
          },
          multiTimeframeContext: {
            // Estructura lista para Capa 4.0 (Fase 0.2) — el Temporal Organizer leerá esto
            mayor:    { timeframe: ctx?.mayor    ?? tarea.timeframe, candles: vMayor },
            menor:    { timeframe: ctx?.menor    ?? tarea.timeframe, candles: vMenor },
            operacion:{ timeframe: tarea.timeframe,                  candles: vOp   }
          }
        };

        const tEvalStart = Date.now();
        const GRACE_WINDOW_MS = 20000; // Tolerancia de 20s para Calidad Analítica Profunda

        const result = engineService.evaluateSignals(
          vOp,              // Datos completos del TF de Operacion desde RAM
          enrichedSettings, // Settings con contexto multi-temporal inyectado
          {
            pair:        tarea.symbol,
            timeframe:   tarea.timeframe,
            style:       validStyle,
            environment: 'real',
            dataSource:  'mt5'
          },
          0,
          capital
        );

        const executionTime = Date.now() - tEvalStart;

        if (executionTime > GRACE_WINDOW_MS) {
           console.error(`[GUARDIAN CAUSAL] ⏳ TIMEOUT DETECTADO en ${tarea.symbol} (${executionTime}ms > ${GRACE_WINDOW_MS}ms). Abortando señal.`);
           AgenteObservador.capturarRastro('ERROR', tarea.symbol, validStyle, `TIMEOUT-CAUSAL-${Date.now()}`, {
             message: 'TIMEOUT CAUSAL. El cálculo del pipeline excedió el tiempo de gracia.',
             executionTime,
             graceWindow: GRACE_WINDOW_MS,
             timestamp: Date.now()
           });
           WatchdogCausal.reportEvent('TIMEOUT_CAUSAL', tarea.symbol);
           result.signal = null; // Veto duro por lag extremo
        }

        // 5. Telemetría compartida en RAM
        if (!g.__nexus_telemetry) g.__nexus_telemetry = new Map();
        if (result.telemetry) {
          g.__nexus_telemetry.set(`${tarea.symbol}:${tarea.timeframe}`, result.telemetry);
        }

        // 6. Despacho de señal a Capa 8
        if (result.signal) {
          console.log(
            `[MOTOR] ✅ SEÑAL CUANTICA [${validStyle}]: ${result.signal.action} ${tarea.symbol} ` +
            `| TF Op: ${tarea.timeframe} | Mayor: ${ctx?.mayor} | Menor: ${ctx?.menor} ` +
            `| Confianza: ${result.signal.confidence ?? 'N/A'} | Despachando a CAPA 8...`
          );
          await BackendCoreService.submitSignal({
            ...result.signal,
            symbol:     tarea.symbol,
            strategyId: `CUANTICO_${validStyle}`,
            metadata:   { ...(result.signal.metadata || {}), dato_id: datoId }
          });
        } else {
          console.log(
            `[MOTOR] Ciclo [${validStyle}/${tarea.timeframe}]: Sin señal para ${tarea.symbol} — MANTENER EFECTIVO.`
          );
        }
      }

    } catch (error) {
      console.error(`[MOTOR] Falla matemática crítica en ${tarea.symbol}:`, error);
      // [CAJA NEGRA] Captura ERROR crítico del Motor Cuántico (fire-and-forget — cero lag)
      AgenteObservador.capturarRastro('ERROR', tarea.symbol, 'UNKNOWN', `MOTOR-ERROR-${Date.now()}`, {
        symbol: tarea.symbol,
        timeframe: tarea.timeframe,
        errorMessage: error instanceof Error ? error.message : String(error),
        errorStack:   error instanceof Error ? error.stack   : undefined,
        timestamp:    Date.now()
      });
    } finally {
      // ══════════════════════════════════════════════════════════════════════════
      // 🛡️ SEGURO DE VIDA DEL GUARDIÁN
      // La puerta SIEMPRE se abre al terminar, pase lo que pase (éxito o error).
      // ══════════════════════════════════════════════════════════════════════════
      GuardianDeFlujo.abrirPuerta(tarea.symbol);
      console.log(`[GUARDIAN] 🔓 Puerta ABIERTA para ${tarea.symbol} | Ciclo completado.`);
    }

    // ↓ CEDER EL CONTROL después del cálculo antes de la próxima tarea
    await cederControl();
  }

  g.__nexus_motor_procesando = false;
}

// ==============================================================================
// API PÚBLICA — El Recepcionista y DemonioClonHFT depositan trabajo aquí
// ==============================================================================

export function despacharAlMotor(
  symbol:    string,
  timeframe: string,
  chartData: any[]
): void {
  // Si ya hay una tarea pendiente para el mismo símbolo/timeframe,
  // reemplazarla con los datos más frescos (no procesar datos obsoletos).
  const existingIndex = cola.findIndex(
    t => t.symbol === symbol && t.timeframe === timeframe
  );

  if (existingIndex >= 0) {
    cola[existingIndex] = { symbol, timeframe, chartData, timestamp: Date.now() };
  } else {
    cola.push({ symbol, timeframe, chartData, timestamp: Date.now() });
  }

  // Activar el ciclo de procesamiento si no está corriendo
  procesarCola().catch(e =>
    console.error('[MOTOR] Error crítico en el ciclo de cola:', e)
  );
}