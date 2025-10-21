import { getToken } from "@/app/lib/thailandpost";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const token = await getToken();
    return NextResponse.json({ token });
  } catch (error) {
    return NextResponse.json({ error: (error as any)?.message ?? "unknown" }, { status: 500 });
  }
}