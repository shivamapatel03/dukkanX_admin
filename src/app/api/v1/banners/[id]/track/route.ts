import { eq, and, isNull, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { promotionalBanners } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError } from "@/server/auth/guards";
import { androidBannerTrackSchema } from "@/server/validators/schemas";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const input = androidBannerTrackSchema.parse(body);
    const db = getDb();

    const [updated] = await db
      .update(promotionalBanners)
      .set({
        ...(input.event === "impression"
          ? { impressionCount: sql`${promotionalBanners.impressionCount} + 1` }
          : { clickCount: sql`${promotionalBanners.clickCount} + 1` }),
      })
      .where(and(eq(promotionalBanners.id, id), isNull(promotionalBanners.deletedAt)))
      .returning({
        id: promotionalBanners.id,
        impressionCount: promotionalBanners.impressionCount,
        clickCount: promotionalBanners.clickCount,
      });

    if (!updated) {
      throw new ApiError(404, "BANNER_NOT_FOUND", "Promotional banner not found");
    }

    return apiOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
