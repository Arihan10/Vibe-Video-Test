import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';

export async function POST(request: NextRequest) {
  console.log('[Save Audio] Request received');

  try {
    const formData = await request.formData();
    const file = formData.get('file') as Blob;
    const filename = formData.get('filename') as string;

    if (!file || !filename) {
      return NextResponse.json(
        { error: 'Missing required fields: file, filename' },
        { status: 400 }
      );
    }

    // Ensure the audios directory exists
    const audiosDir = path.join(process.cwd(), 'public', 'audios');
    await mkdir(audiosDir, { recursive: true });

    // Save the file
    const buffer = Buffer.from(await file.arrayBuffer());
    const filePath = path.join(audiosDir, filename);

    await writeFile(filePath, buffer);

    const publicUrl = `/audios/${filename}`;
    console.log(`[Save Audio] Saved ${filename} (${buffer.length} bytes) to ${filePath}`);
    console.log(`[Save Audio] Public URL: ${publicUrl}`);

    return NextResponse.json({
      success: true,
      url: publicUrl,
      filename,
      size: buffer.length,
    });
  } catch (error) {
    console.error('[Save Audio] Error saving audio:', error);
    return NextResponse.json(
      { error: 'Failed to save audio', details: String(error) },
      { status: 500 }
    );
  }
}
