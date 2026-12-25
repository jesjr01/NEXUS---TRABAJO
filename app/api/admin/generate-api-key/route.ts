import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { SecurityService } from '@/app/services/security/SecurityService';

export async function POST(request: Request) {
  try {
    // In a real app, we would get the userId from the session (Google Auth)
    // For this implementation, we'll accept it in the body or use a mock
    const { userId } = await request.json();

    if (!userId) {
      return NextResponse.json({ success: false, error: "Missing userId" }, { status: 400 });
    }

    // Generate API Key and Secret
    const apiKey = crypto.randomBytes(16).toString('hex');
    const apiSecret = crypto.randomBytes(32).toString('hex');

    // Store in Redis
    await SecurityService.registerApiKey(userId, apiKey, apiSecret);

    return NextResponse.json({
      success: true,
      message: "API Key generated successfully. Store the secret safely, it won't be shown again.",
      credentials: {
        apiKey,
        apiSecret
      }
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
