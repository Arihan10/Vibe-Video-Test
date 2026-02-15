import { NextRequest, NextResponse } from 'next/server';

const ADOBE_BEARER_TOKEN = process.env.ADOBE_BEARER_TOKEN || '';
const BASE_URL = 'https://phonos-server-flex.adobe.io';
const API_KEY = 'phonos-server-prod';

export async function POST(request: NextRequest) {
  console.log('[Adobe API] Create job request received');

  if (!ADOBE_BEARER_TOKEN) {
    return NextResponse.json(
      { error: 'Adobe bearer token not configured' },
      { status: 500 }
    );
  }

  try {
    const body = await request.json();
    const { id, trackName, signedId, modelVersion = 'v2' } = body;

    console.log(`[Adobe API] Creating enhancement job: ${id}`, { trackName, modelVersion });

    const response = await fetch(
      `${BASE_URL}/api/v1/enhance_speech_tracks?time=${Date.now()}`,
      {
        method: 'POST',
        headers: {
          'authorization': `Bearer ${ADOBE_BEARER_TOKEN}`,
          'x-api-key': API_KEY,
          'content-type': 'application/json',
          'accept': 'application/json',
          'origin': 'https://podcast.adobe.com',
          'referer': 'https://podcast.adobe.com/',
        },
        body: JSON.stringify({
          id,
          track_name: trackName,
          model_version: modelVersion,
          signed_id: signedId,
        }),
      }
    );

    console.log(`[Adobe API] Job creation response: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[Adobe API] Job creation failed:`, errorText);
      return NextResponse.json(
        { error: 'Job creation failed', details: errorText },
        { status: response.status }
      );
    }

    const data = await response.json();
    console.log(`[Adobe API] Job created successfully: ${data.id}`);

    return NextResponse.json(data);
  } catch (error) {
    console.error('[Adobe API] Create job error:', error);
    return NextResponse.json(
      { error: 'Failed to create job', details: String(error) },
      { status: 500 }
    );
  }
}
