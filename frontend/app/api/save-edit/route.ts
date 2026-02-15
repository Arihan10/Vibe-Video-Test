import { NextRequest, NextResponse } from "next/server";
import { writeFile } from "fs/promises";
import path from "path";

export async function POST(request: NextRequest) {
  try {
    const editData = await request.json();

    // Save to the new unified format (project.json)
    // This contains both clips and segments from the Zustand store
    const filePath = path.join(process.cwd(), "lib", "project.json");

    // Expected format:
    // {
    //   clips: TimelineClip[],
    //   segments: Segment[],
    //   duration: number
    // }
    await writeFile(filePath, JSON.stringify(editData, null, 2), "utf-8");

    console.log(`✅ Saved project to ${filePath}`);
    console.log(`   - ${editData.clips?.length || 0} clips`);
    console.log(`   - ${editData.segments?.length || 0} segments`);
    console.log(`   - ${editData.duration || 0}s duration`);

    return NextResponse.json({
      success: true,
      path: filePath,
      stats: {
        clips: editData.clips?.length || 0,
        segments: editData.segments?.length || 0,
        duration: editData.duration || 0
      }
    });
  } catch (error) {
    console.error("Error saving project file:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
