import { NextRequest, NextResponse } from 'next/server';

const ADOBE_BEARER_TOKEN = process.env.ADOBE_BEARER_TOKEN || '';
const BASE_URL = 'https://phonos-server-flex.adobe.io';
const API_KEY = 'phonos-server-prod';

export async function POST(request: NextRequest) {
  console.log('[Adobe API] Upload request received');

  if (!ADOBE_BEARER_TOKEN) {
    return NextResponse.json(
      { error: 'Adobe bearer token not configured' },
      { status: 500 }
    );
  }

  try {
    const body = await request.json();
    const { filename, checksum, byteSize } = body;

    console.log(`[Adobe API] Requesting upload for: ${filename}`);

    const response = await fetch(`${BASE_URL}/rails/active_storage/direct_uploads`, {
      method: 'POST',
      headers: {
        'authorization': `Bearer ${ADOBE_BEARER_TOKEN}`,
        'x-api-key': API_KEY,
        'x-folder-path': 'QuickActionJobs',
        'content-type': 'application/json',
        'accept': 'application/json',
        'origin': 'https://podcast.adobe.com',
        'referer': 'https://podcast.adobe.com/',
      },
      body: JSON.stringify({
        blob: {
          filename,
          content_type: 'audio/mpeg',
          byte_size: byteSize,
          checksum,
        },
      }),
    });

    console.log(`[Adobe API] Upload request response: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[Adobe API] Upload request failed:`, errorText);
      return NextResponse.json(
        { error: 'Adobe upload request failed', details: errorText },
        { status: response.status }
      );
    }

    const data = await response.json();
    console.log(`[Adobe API] Got signed_id: ${data.signed_id?.substring(0, 20)}...`);

    return NextResponse.json(data);
  } catch (error) {
    console.error('[Adobe API] Upload request error:', error);
    return NextResponse.json(
      { error: 'Failed to request upload', details: String(error) },
      { status: 500 }
    );
  }
}
