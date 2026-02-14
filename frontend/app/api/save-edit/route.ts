import { NextRequest, NextResponse } from "next/server";
import { writeFile } from "fs/promises";
import path from "path";

export async function POST(request: NextRequest) {
  try {
    const editData = await request.json();

    // Path to sampleEdit.json
    const filePath = path.join(process.cwd(), "lib", "sampleEdit.json");

    // Write the file with pretty formatting
    await writeFile(filePath, JSON.stringify(editData, null, 2), "utf-8");

    return NextResponse.json({ success: true, path: filePath });
  } catch (error) {
    console.error("Error saving edit file:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
