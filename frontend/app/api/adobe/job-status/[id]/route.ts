import { NextRequest, NextResponse } from 'next/server';

const ADOBE_BEARER_TOKEN = process.env.ADOBE_BEARER_TOKEN || '';
const BASE_URL = 'https://phonos-server-flex.adobe.io';
const API_KEY = 'phonos-server-prod';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: jobId } = await params;
  console.log(`[Adobe API] Job status request for: ${jobId}`);

  if (!ADOBE_BEARER_TOKEN) {
    return NextResponse.json(
      { error: 'Adobe bearer token not configured' },
      { status: 500 }
    );
  }

  try {
    const response = await fetch(
      `${BASE_URL}/api/v1/enhance_speech_tracks/${jobId}?time=${Date.now()}`,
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

    console.log(`[Adobe API] Job status response: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[Adobe API] Status fetch failed:`, errorText);
      return NextResponse.json(
        { error: 'Status fetch failed', details: errorText },
        { status: response.status }
      );
    }

    const data = await response.json();
    const isComplete = !!data.enhance_speech_audio_url;
    console.log(`[Adobe API] Job status: ${isComplete ? 'COMPLETE' : 'PROCESSING'}`);

    return NextResponse.json(data);
  } catch (error) {
    console.error('[Adobe API] Job status error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch status', details: String(error) },
      { status: 500 }
    );
  }
}
