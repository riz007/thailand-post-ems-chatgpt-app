import { normalizeTpResponse, trackByBarcode } from "@/app/lib/thailandpost";
import { NextResponse } from "next/server";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const barcode = url.searchParams.get("barcode");
    if (!barcode) {
      return NextResponse.json({ error: "Missing barcode query param" }, { status: 400 });
    }
    const raw = await trackByBarcode([barcode.trim().toUpperCase()]);
    const normalized = normalizeTpResponse(raw);
    return NextResponse.json({ success: true, raw, items: normalized });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? "unknown" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const barcode = body?.barcode ?? body?.codes ?? null;
    if (!barcode) {
      return NextResponse.json({ error: "Missing barcode in body" }, { status: 400 });
    }
    const arr = Array.isArray(barcode) ? barcode : [barcode];
    const raw = await trackByBarcode(arr.map((c) => String(c).trim().toUpperCase()));
    const normalized = normalizeTpResponse(raw);
    return NextResponse.json({ success: true, raw, items: normalized });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "unknown" }, { status: 500 });
  }
}