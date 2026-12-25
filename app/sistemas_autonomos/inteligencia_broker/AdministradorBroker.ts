import fs from 'fs';
import fsPromises from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { nexusPath } from '@/app/lib/nexus-paths';

// ==============================================================================
// 🏢 EDIFICIO: ADMINISTRACIÓN DE DATOS BROKER (INTELIGENCIA DE ENTORNO)
// ==============================================================================
// AGENTE: AdministradorBroker (El Recepcionista)
// RESPONSABILIDAD: Recibir el reporte del EA, ordenarlo, sobreescribir basura vieja,
// y mantener vigilancia pasiva (0% CPU) contra modificaciones manuales.
// ==============================================================================

export interface BrokerPayload {
  brokerName: string;
  accountCurrency: string;
  accountLeverage: number;
  timestamp: number;
  symbols: Record<string, any>;
  [key: string]: any; // Acepta cualquier otro dato que mande el EA
}

export class AdministradorBroker {
  private static instance: AdministradorBroker;
  private readonly BASE_DIR = nexusPath('brokers_admin');
  private watchers: Map<string, fs.FSWatcher> = new Map();

  private constructor() {
    // Asegurar que el edificio (carpeta principal) exista al nacer
    if (!fs.existsSync(this.BASE_DIR)) {
      fs.mkdirSync(this.BASE_DIR, { recursive: true });
    }
  }

  public static getInstance(): AdministradorBroker {
    if (!AdministradorBroker.instance) {
      AdministradorBroker.instance = new AdministradorBroker();
    }
    return AdministradorBroker.instance;
  }

  /**
   * 0. PUNTO DE ENTRADA DESDE API ROUTER (FASE 4)
   * Recibe el array crudo del EA, empaqueta, sella en bóveda y distribuye a la RAM Vital.
   */
  public async procesarReglasDesdeAPI(paramsArray: any[]): Promise<void> {
    if (!Array.isArray(paramsArray) || paramsArray.length === 0) return;
    
    const brokerName = "NEXUS_DEFAULT_BROKER";
    const symbolsData: Record<string, any> = {};

    for (const params of paramsArray) {
      if (!params.symbol) continue;
      symbolsData[params.symbol] = params;
    }

    const payload: BrokerPayload = {
      brokerName,
      accountCurrency: 'USD',
      accountLeverage: paramsArray[0]?.leverage || 1,
      timestamp: Date.now(),
      symbols: symbolsData
    };

    // 1. Guardar en el Búnker (Encriptar y escribir a disco)
    await this.procesarReporteEA(payload);

    // 2. Extraer y empujar a la RAM Vital (Capa 8.1)
    // Import dinámico para evitar ciclos de dependencia
    const { AgenteVitalCapa7 } = await import('@/app/sistemas_autonomos/receptor_vital/AgenteVitalCapa7');
    for (const params of paramsArray) {
      if (!params.symbol) continue;
      await AgenteVitalCapa7.setBrokerParams(params.symbol, {
        brokerSymbol: params.brokerSymbol || params.symbol,
        stopLevel: Number(params.stopLevel) || 0,
        volumeMin: Number(params.volumeMin) || 0.01,
        volumeStep: Number(params.volumeStep) || 0.01,
        volumeMax: Number(params.volumeMax) || 1000,
        digits: Number(params.digits) || 5,
        tickSize: Number(params.tickSize) || 0.00001,
        tickValue: Number(params.tickValue) || 1.0,
        contractSize: Number(params.contractSize) || 100000,
        swapLong: Number(params.swapLong) || 0,
        swapShort: Number(params.swapShort) || 0,
        leverage: Number(params.leverage) || 1,
      });
      console.log(`[INTELIGENCIA BROKER] → Inyectado a Capa Vital: ${params.symbol} (stopLevel: ${params.stopLevel}, volumeStep: ${params.volumeStep})`);
    }
  }

  /**
   * 1. RECIBIR Y GUARDAR (Sobreescritura limpia)
   */
  public async procesarReporteEA(payload: BrokerPayload): Promise<void> {
    if (!payload.brokerName) throw new Error("Paquete rechazado: Falta nombre del broker");

    // Normalizar nombre para evitar problemas de carpetas (ej. "Exness-Real" -> "Exness_Real")
    const brokerSeguro = payload.brokerName.replace(/[^a-z0-9]/gi, '_');
    const brokerDir = path.join(this.BASE_DIR, brokerSeguro);

    if (!fs.existsSync(brokerDir)) {
      await fsPromises.mkdir(brokerDir, { recursive: true });
      console.log(`[INTELIGENCIA BROKER] 🏗️ Nueva oficina construida para broker: ${brokerSeguro}`);
    }

    const archivoDatos = path.join(brokerDir, 'reglas.json');
    const archivoHash = path.join(brokerDir, 'seguridad.hash');

    // Preparar el paquete
    const dataString = JSON.stringify(payload, null, 2);
    
    // Crear Sello Criptográfico (Firma digital de los datos)
    const hash = crypto.createHash('sha256').update(dataString).digest('hex');

    // Escribir a disco (Sobreescribe destruyendo lo viejo)
    await fsPromises.writeFile(archivoDatos, dataString, 'utf-8');
    await fsPromises.writeFile(archivoHash, hash, 'utf-8');

    console.log(`[INTELIGENCIA BROKER] ✅ Datos actualizados y sellados para ${brokerSeguro} (${Object.keys(payload.symbols || {}).length} símbolos).`);

    // Activar sistema de alarma pasivo
    this.armarVigilancia(brokerSeguro, archivoDatos, archivoHash);
  }

  /**
   * 1.5 RECIBIR REPORTE DE OPERACIÓN (Aprobada / Rechazada)
   */
  public async procesarOperacionEA(payload: any): Promise<void> {
    if (!payload.brokerName || !payload.tradeId || !payload.actionType) {
      throw new Error("Paquete de operación rechazado: Faltan datos vitales.");
    }

    const brokerSeguro = payload.brokerName.replace(/[^a-z0-9]/gi, '_');

    // [INTERCEPCIÓN VITAL] Inyectar strategyId si la señal sigue activa en RAM
    // Esto asegura que el historial conserve el estilo (SCALPING, SWING, etc.)
    const globalStore = global as any;
    if (globalStore.__nexus_store?.signals && !payload.strategyId) {
      const activeSignal = globalStore.__nexus_store.signals.get(payload.tradeId);
      if (activeSignal && activeSignal.strategyId) {
        payload.strategyId = activeSignal.strategyId;
      }
    }

    // [FASE 1] Routing institucional por tipo de operación — cada ticket en su carpeta exacta
    // tickets_aprobacion/ → confirmaciones del EA (APPROVED)
    // tickets_cierre/     → cierres con PnL real (CLOSED)
    // operaciones_rechazadas/ → rechazos del broker (REJECTED/BLOCKED)
    let subcarpeta: string;
    switch (payload.actionType) {
      case 'APPROVED':    subcarpeta = 'tickets_aprobacion';    break; // Confirmaciones EA
      case 'CLOSED':      subcarpeta = 'tickets_cierre';        break; // PnL real, cierre TP/SL/Manual
      case 'FAILED':      subcarpeta = 'operaciones_fallidas';  break; // Error en broker
      case 'RECONCILED':  subcarpeta = 'reconciliacion';        break; // Ticket MT5 vs sistema
      default:            subcarpeta = 'operaciones_rechazadas'; break; // REJECTED u otros rechazos
    }

    const targetDir = path.join(this.BASE_DIR, brokerSeguro, subcarpeta);
    if (!fs.existsSync(targetDir)) {
      await fsPromises.mkdir(targetDir, { recursive: true });
    }

    const fileName = `${payload.tradeId}_${payload.timestamp || Date.now()}.json`;
    const filePath = path.join(targetDir, fileName);

    const dataString = JSON.stringify(payload, null, 2);
    await fsPromises.writeFile(filePath, dataString, 'utf-8');

    console.log(`[INTELIGENCIA BROKER] 🗃️ Operación ${payload.tradeId} archivada en /${subcarpeta}`);

    // [FASE 3] Actualizar capital ledger si es un cierre con profit real
    if (payload.actionType === 'CLOSED' && payload.profit !== undefined && payload.profit !== 0) {
      await this.actualizarCapitalLedger(payload.profit, payload.tradeId);
    }
  }

  /**
   * [FASE 3] ACTUALIZAR CAPITAL LEDGER — Acumula profit/loss real tras cada cierre
   * Solo se llama cuando actionType === 'CLOSED' y profit !== 0
   */
  private async actualizarCapitalLedger(profit: number, tradeId: string): Promise<void> {
    const ledgerPath = nexusPath('gestion_riesgo', 'capital_ledger.json');
    try {
      const raw  = await fsPromises.readFile(ledgerPath, 'utf-8');
      const ledger = JSON.parse(raw.trim());

      // Acumular profit o loss real del broker
      if (profit > 0) {
        ledger.totalProfit = parseFloat(((ledger.totalProfit || 0) + profit).toFixed(2));
      } else {
        ledger.totalLoss = parseFloat(((ledger.totalLoss || 0) + Math.abs(profit)).toFixed(2));
      }

      // Construir punto de curva de equidad para el dashboard
      ledger.equityHistory = ledger.equityHistory || [];
      ledger.equityHistory.push({
        tradeId,
        profit: parseFloat(profit.toFixed(2)),
        timestamp: Date.now(),
        balance: parseFloat(((ledger.totalBalance || 0) + ledger.totalProfit - ledger.totalLoss).toFixed(2))
      });

      await fsPromises.writeFile(ledgerPath, JSON.stringify(ledger, null, 2), 'utf-8');
      console.log(`[CAPITAL LEDGER] ✅ Actualizado | Profit: ${profit > 0 ? '+' : ''}${profit} | TradeId: ${tradeId}`);
    } catch (e: any) {
      console.error(`[CAPITAL LEDGER] ❌ Error actualizando ledger para ${tradeId}:`, e?.message || e);
    }
  }

  /**
   * 2. OBTENER DATOS (Para cuando Node o Auditoría lo pidan en el futuro)
   */
  public async leerReglas(brokerName: string): Promise<BrokerPayload | null> {
    const brokerSeguro = brokerName.replace(/[^a-z0-9]/gi, '_');
    const archivoDatos = path.join(this.BASE_DIR, brokerSeguro, 'reglas.json');
    
    if (!fs.existsSync(archivoDatos)) return null;

    try {
      const data = await fsPromises.readFile(archivoDatos, 'utf-8');
      return JSON.parse(data) as BrokerPayload;
    } catch (e) {
      console.error(`[INTELIGENCIA BROKER] ❌ Error leyendo archivo de ${brokerSeguro}`);
      return null;
    }
  }

  /**
   * 3. SISTEMA DE VIGILANCIA PASIVO (0% CPU)
   * Usa interrupciones del Sistema Operativo para despertar solo si se toca el archivo.
   */
  private armarVigilancia(brokerName: string, archivoDatos: string, archivoHash: string) {
    // Si ya había un vigilante en esta puerta, lo quitamos para poner el nuevo
    if (this.watchers.has(brokerName)) {
      this.watchers.get(brokerName)?.close();
    }

    // Ponemos al Agente a dormir pegado a la puerta (0% CPU)
    const watcher = fs.watch(archivoDatos, async (eventType) => {
      if (eventType === 'change') {
        // ¡Alguien tocó la puerta! Despierta el Agente y revisa el sello
        try {
          // Pequeña pausa para asegurar que el SO terminó de escribir el archivo
          await new Promise(resolve => setTimeout(resolve, 100));

          if (!fs.existsSync(archivoDatos) || !fs.existsSync(archivoHash)) return;

          const newData = await fsPromises.readFile(archivoDatos, 'utf-8');
          const savedHash = await fsPromises.readFile(archivoHash, 'utf-8');
          const currentHash = crypto.createHash('sha256').update(newData).digest('hex');

          if (currentHash !== savedHash) {
            console.error(`\n🚨🚨 [ALERTA DE SEGURIDAD - INTELIGENCIA BROKER] 🚨🚨`);
            console.error(`⚠️ INTENTO DE SABOTAJE O MODIFICACIÓN MANUAL DETECTADO EN: ${brokerName}`);
            console.error(`⚠️ El sello criptográfico está ROTO.`);
            console.error(`🛡️ ACCIÓN: Archivo corrupto purgado. Esperando nuevo reporte del EA.\n`);
            
            // Destruir evidencia corrupta para evitar que el sistema la use
            await fsPromises.unlink(archivoDatos).catch(()=>{});
            await fsPromises.unlink(archivoHash).catch(()=>{});
            
            // El vigilante cierra la puerta rota y se retira hasta que llegue data nueva
            watcher.close();
            this.watchers.delete(brokerName);
          } else {
            // Falsa alarma (fue el mismo sistema escribiendo el archivo limpio)
          }
        } catch (e) {
          // Ignorar errores de lectura si el archivo está bloqueado temporalmente
        }
      }
    });

    this.watchers.set(brokerName, watcher);
  }

  /**
   * 4. GUARDAR TICK DE MERCADO (Un archivo por símbolo — se sobreescribe en cada tick)
   * Destino: nexus_data/brokers_admin/ticks_mercado/{SYMBOL}.json
   * No es histórico — es el estado actual del precio del activo.
   * Fuente: /api/mt5/market (bid/ask/price en vivo del EA)
   */
  public async guardarTick(symbol: string, data: { price: number; bid: number; ask: number; timestamp: number }): Promise<void> {
    try {
      const ticksDir = path.join(this.BASE_DIR, 'ticks_mercado');
      if (!fs.existsSync(ticksDir)) {
        await fsPromises.mkdir(ticksDir, { recursive: true });
      }
      const filePath = path.join(ticksDir, `${symbol.toUpperCase().replace(/[^A-Z0-9]/g, '_')}.json`);
      await fsPromises.writeFile(filePath, JSON.stringify({ symbol, ...data }, null, 2), 'utf-8');
    } catch (e) {
      // No bloquear el pipeline por un error de tick — dato pasivo no crítico
    }
  }
}
