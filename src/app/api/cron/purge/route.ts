import { NextRequest, NextResponse } from "next/server";
import { purgeExpired } from "@/lib/server/purge";

export const dynamic = "force-dynamic";

// Appelé chaque nuit par Vercel Cron (voir vercel.json).
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }
  const purged = await purgeExpired(null);
  return NextResponse.json({ purged });
}
