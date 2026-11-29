import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { promotionalBanners } from "@/server/db/schema";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = getDb();

    const [banner] = await db
      .select({
        imageUrl: promotionalBanners.imageUrl,
      })
      .from(promotionalBanners)
      .where(and(eq(promotionalBanners.id, id), isNull(promotionalBanners.deletedAt)))
      .limit(1);

    if (!banner || !banner.imageUrl.trim()) {
      return new NextResponse("Banner image not found", { status: 404 });
    }

    if (banner.imageUrl.startsWith("data:")) {
      const match = banner.imageUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/i);
      if (!match) {
        return new NextResponse("Invalid image format", { status: 400 });
      }
      const [, mimeType, base64Data] = match;
      const bytes = Buffer.from(base64Data, "base64");
      return new NextResponse(bytes, {
        status: 200,
        headers: {
          "Content-Type": mimeType,
          "Cache-Control": "public, max-age=86400",
        },
      });
    }

    return NextResponse.redirect(banner.imageUrl);
  } catch {
    return new NextResponse("Failed to load banner image", { status: 500 });
  }
}
