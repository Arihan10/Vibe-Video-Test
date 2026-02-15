import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  console.log('[Adobe API] S3 download proxy request received');

  try {
    const body = await request.json();
    const { s3Url } = body;

    if (!s3Url) {
      return NextResponse.json(
        { error: 'Missing required field: s3Url' },
        { status: 400 }
      );
    }

    console.log(`[Adobe API] Downloading from S3: ${s3Url.substring(0, 60)}...`);

    // Server-side fetch from S3 bypasses CORS
    const response = await fetch(s3Url);

    console.log(`[Adobe API] S3 download response: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[Adobe API] S3 download failed:`, errorText);
      return NextResponse.json(
        { error: 'S3 download failed', details: errorText },
        { status: response.status }
      );
    }

    const blob = await response.blob();
    console.log(`[Adobe API] Downloaded ${blob.size} bytes (${(blob.size / 1024 / 1024).toFixed(2)} MB)`);

    // Return the audio file with proper headers
    return new NextResponse(blob, {
      headers: {
        'Content-Type': response.headers.get('Content-Type') || 'audio/mpeg',
        'Content-Length': blob.size.toString(),
      },
    });
  } catch (error) {
    console.error('[Adobe API] S3 download error:', error);
    return NextResponse.json(
      { error: 'Failed to download from S3', details: String(error) },
      { status: 500 }
    );
  }
}
