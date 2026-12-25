import { NextResponse } from 'next/server';
import { BackendCoreService } from '@/app/services/trading/backend/BackendCoreService';
import fs from 'fs';
import path from 'path';

export async function POST() {
  try {
    const startTime = Date.now();

    // Step 1: Archive closed signals → global context BEFORE wiping
    const archiveResult = await BackendCoreService.archiveClosedSignals();

    // Step 2: Wipe all transient data (Redis + RAM)
    const resetResult = await BackendCoreService.systemCacheReset();

    // Step 3: Delete the OHLCV file from disk (bot regenerates it)
    let ohlcvDeleted = false;
    try {
      const ohlcvPath = path.join(process.cwd(), 'data', 'ohlcv_store.json');
      if (fs.existsSync(ohlcvPath)) {
        fs.unlinkSync(ohlcvPath);
        ohlcvDeleted = true;
      }
    } catch (fileErr) {
      console.warn('[Cache Reset] Could not delete ohlcv_store.json:', fileErr);
    }

    const durationMs = Date.now() - startTime;

    return NextResponse.json({
      success: true,
      message: '✅ Sistema limpiado correctamente. El bot MT5 regenerará los datos en el próximo ciclo.',
      summary: {
        archived: archiveResult,
        cleared: {
          redisKeys: resetResult.clearedKeys,
          ramStores: resetResult.clearedMemory,
          ohlcvFile: ohlcvDeleted,
        },
        durationMs,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    console.error('[Cache Reset] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
