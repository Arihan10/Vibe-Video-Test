import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8000';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { message, currentTimeline } = body;

    if (!message) {
      return NextResponse.json(
        { error: "No message provided" },
        { status: 400 }
      );
    }

    if (!currentTimeline?.sequencing || !currentTimeline?.metadata) {
      return NextResponse.json(
        { error: "No timeline data provided. Please upload and process videos first." },
        { status: 400 }
      );
    }

    console.log("🤖 AI Request received:", {
      message: message.substring(0, 100) + (message.length > 100 ? "..." : ""),
      hasTimeline: !!currentTimeline,
      timelineEntries: currentTimeline?.sequencing?.timeline?.length || 0,
    });

    // Format request to match backend's RefineRequest model
    // Backend expects: { sequencing, metadata, user_request }
    const backendRequest = {
      sequencing: currentTimeline.sequencing,
      metadata: currentTimeline.metadata,
      user_request: message,
    };

    // Forward request to backend AI endpoint
    const response = await fetch(`${BACKEND_URL}/api/ai`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(backendRequest),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("❌ Backend AI error:", data);
      
      // Handle Pydantic validation errors (422)
      let errorMessage = "AI request failed";
      if (data.detail) {
        if (Array.isArray(data.detail)) {
          // Pydantic validation errors come as an array
          errorMessage = data.detail.map((err: { msg: string; loc?: string[] }) => 
            `${err.loc?.join('.') || 'field'}: ${err.msg}`
          ).join('; ');
        } else if (typeof data.detail === 'string') {
          errorMessage = data.detail;
        } else if (typeof data.detail === 'object') {
          errorMessage = JSON.stringify(data.detail);
        }
      }
      
      return NextResponse.json(
        { error: errorMessage },
        { status: response.status }
      );
    }

    console.log("✅ AI Response received:", {
      hasSequencing: !!data.sequencing,
      hasMetadata: !!data.metadata,
    });

    // Backend returns EditResult { sequencing, metadata }
    // Transform to what frontend expects: { response, timeline }
    return NextResponse.json({
      response: "I've updated your video based on your request.",
      timeline: data, // Pass the full EditResult as the new timeline
    });
  } catch (error) {
    console.error("❌ AI API error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
