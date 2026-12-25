import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { SAIStore } from '@/app/sistemas_autonomos/sai/SAIStore';
import { getNexusDataDir } from '@/app/lib/nexus-paths';

const DATA_DIR = getNexusDataDir();
const SAI_OUTPUT_DIR = path.join(DATA_DIR, 'sai_forense', 'super_jsons');

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action');

    if (action === 'compute') {
      const { AgenteAnalista_SAI } = await import('@/app/sistemas_autonomos/sai/AgenteAnalista_SAI');
      const { AgenteReporte_SAI } = await import('@/app/sistemas_autonomos/sai/AgenteReporte_SAI');
      await AgenteAnalista_SAI.compute();
      await AgenteReporte_SAI.generate();
      return NextResponse.json({ success: true, message: 'Analysis and Report computed' });
    }

    if (action !== 'migrate_legacy') {
      return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
    }

    if (!fs.existsSync(SAI_OUTPUT_DIR)) {
      return NextResponse.json({ success: false, error: 'Directory not found' }, { status: 404 });
    }

    const files = await fs.promises.readdir(SAI_OUTPUT_DIR);
    const superJsonFiles = files.filter(f => f.endsWith('.json'));
    
    let migratedCount = 0;

    for (const file of superJsonFiles) {
      try {
        const filePath = path.join(SAI_OUTPUT_DIR, file);
        const rawData = await fs.promises.readFile(filePath, 'utf-8');
        const superJson = JSON.parse(rawData);

        const sid = superJson?.intention?.strategyId || '';
        let style = 'SCALPING';
        if (sid.includes('INTRA')) style = 'INTRADAY';
        else if (sid.includes('SWING')) style = 'SWING';
        else if (sid.includes('POS')) style = 'POSITION';
        else if (sid.includes('SCALP')) style = 'SCALPING';

        const symbol = superJson?.reality?.symbol || 'UNKNOWN';
        const closeTime = superJson?.reality?.closeTime || Date.now();
        const tradeId = superJson?.reality?.tradeId || `MIGRATE-${Date.now()}`;

        await SAIStore.writeSuperJson(symbol, closeTime, tradeId, style, superJson);
        migratedCount++;
      } catch (err: any) {
        console.error(`Error migrating ${file}:`, err?.message);
      }
    }

    return NextResponse.json({
      success: true,
      migratedCount,
      totalFiles: superJsonFiles.length
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
