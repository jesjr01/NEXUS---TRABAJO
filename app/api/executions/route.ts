import { NextResponse } from 'next/server';
import { redis } from '@/app/services/trading/library/execution/RedisClient';
import { RedisCrypto } from '@/app/services/security/SecurityService';

export async function GET() {
  const keys = await redis.keys("execution:*");

  const executions = await Promise.all(
    keys.map(async (key: string) => {
      const data = await redis.get(key);
      if (!data) return null;
      return RedisCrypto.decrypt(data, 'REDIS_KEY_TRADES');
    })
  );

  return NextResponse.json({ executions: executions.filter(Boolean) });
}
