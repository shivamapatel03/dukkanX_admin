import { NextResponse } from "next/server";
import { handleApiError } from "@/server/auth/guards";
import { getPublicWebsiteAnnouncementsPayload } from "@/server/services/website-announcement.service";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  try {
    const payload = await getPublicWebsiteAnnouncementsPayload();
    return NextResponse.json({ success: true, data: payload }, { status: 200, headers: CORS_HEADERS });
  } catch (error) {
    const errRes = handleApiError(error);
    Object.entries(CORS_HEADERS).forEach(([k, v]) => errRes.headers.set(k, v));
    return errRes;
  }
}
