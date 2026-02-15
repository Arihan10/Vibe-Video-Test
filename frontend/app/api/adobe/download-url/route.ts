import { NextRequest, NextResponse } from 'next/server';

const ADOBE_BEARER_TOKEN = process.env.ADOBE_BEARER_TOKEN || '';
const BASE_URL = 'https://phonos-server-flex.adobe.io';
const API_KEY = 'phonos-server-prod';

export async function POST(request: NextRequest) {
  console.log('[Adobe API] Download URL request received');

  if (!ADOBE_BEARER_TOKEN) {
    return NextResponse.json(
      { error: 'Adobe bearer token not configured' },
      { status: 500 }
    );
  }

  try {
    const body = await request.json();
    const { audioPath } = body;

    console.log(`[Adobe API] Getting download URL for: ${audioPath}`);

    const response = await fetch(
      `${BASE_URL}${audioPath}?time=${Date.now()}`,
      {
        method: 'GET',
        headers: {
          'authorization': `Bearer ${ADOBE_BEARER_TOKEN}`,
          'x-api-key': API_KEY,
          'accept': 'application/json',
          'origin': 'https://podcast.adobe.com',
          'referer': 'https://podcast.adobe.com/',
        },
      }
    );

    console.log(`[Adobe API] Download URL response: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[Adobe API] Failed to get download URL:`, errorText);
      return NextResponse.json(
        { error: 'Failed to get download URL', details: errorText },
        { status: response.status }
      );
    }

    const data = await response.json();
    console.log(`[Adobe API] Got S3 URL: ${data.url?.substring(0, 60)}...`);

    return NextResponse.json(data);
  } catch (error) {
    console.error('[Adobe API] Download URL error:', error);
    return NextResponse.json(
      { error: 'Failed to get download URL', details: String(error) },
      { status: 500 }
    );
  }
}
