import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  console.log('[Adobe API] S3 upload proxy request received');

  try {
    const formData = await request.formData();
    const file = formData.get('file') as Blob;
    const uploadUrl = formData.get('uploadUrl') as string;
    const headersJson = formData.get('headers') as string;

    if (!file || !uploadUrl || !headersJson) {
      return NextResponse.json(
        { error: 'Missing required fields: file, uploadUrl, headers' },
        { status: 400 }
      );
    }

    const headers = JSON.parse(headersJson);

    console.log(`[Adobe API] Uploading ${file.size} bytes to S3...`);

    // Server-side fetch to S3 bypasses CORS
    const response = await fetch(uploadUrl, {
      method: 'PUT',
      headers,
      body: file,
    });

    console.log(`[Adobe API] S3 upload response: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[Adobe API] S3 upload failed:`, errorText);
      return NextResponse.json(
        { error: 'S3 upload failed', details: errorText },
        { status: response.status }
      );
    }

    console.log(`[Adobe API] S3 upload complete`);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Adobe API] S3 upload error:', error);
    return NextResponse.json(
      { error: 'Failed to upload to S3', details: String(error) },
      { status: 500 }
    );
  }
}
