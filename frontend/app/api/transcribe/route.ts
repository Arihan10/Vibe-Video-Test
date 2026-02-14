import { NextRequest, NextResponse } from "next/server";
import { AssemblyAI } from "assemblyai";

const client = new AssemblyAI({
  apiKey: process.env.ASSEMBLYAI_API_KEY!,
});

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json(
        { error: "No file provided" },
        { status: 400 }
      );
    }

    // Convert File to Buffer
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Upload the file to AssemblyAI
    console.log("Uploading file to AssemblyAI...");
    const uploadUrl = await client.files.upload(buffer);

    // Create a transcript
    console.log("Creating transcript...");
    const transcript = await client.transcripts.transcribe({
      audio: uploadUrl,
      speaker_labels: true, // Enable speaker diarization
    });

    if (transcript.status === "error") {
      console.error("Transcription error:", transcript.error);
      return NextResponse.json(
        { error: transcript.error || "Transcription failed" },
        { status: 500 }
      );
    }

    // Format the response to match the expected structure
    const response = {
      transcript_id: transcript.id,
      language_code: transcript.language_code || "en",
      text: transcript.text || "",
      segments: transcript.utterances?.map((utterance) => ({
        start: utterance.start / 1000, // Convert ms to seconds
        end: utterance.end / 1000,
        text: utterance.text,
        speaker: utterance.speaker,
      })) || [],
      words: transcript.words?.map((word) => ({
        text: word.text,
        start: word.start / 1000, // Convert ms to seconds
        end: word.end / 1000,
        speaker: word.speaker || "A",
      })) || [],
    };

    console.log("Transcription complete:", response.transcript_id);
    return NextResponse.json(response);
  } catch (error) {
    console.error("Transcription error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
