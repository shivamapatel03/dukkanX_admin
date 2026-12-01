import { describe, it, expect } from "vitest";
import {
  computeEffectiveStatus,
  computeDaysRemaining,
  computeCouponDiscountAmounts,
} from "@/server/services/subscription.service";
import { formatInrFromPaise, toCsv } from "@/lib/utils";

describe("DukaanX Subscription & Formatting Logic", () => {
  it("computes effective subscription statuses accurately", () => {
    const now = new Date("2026-11-27T12:00:00Z");
    const inTwentyDays = new Date("2026-12-17T12:00:00Z");
    const inThreeDays = new Date("2026-11-30T12:00:00Z");
    const yesterday = new Date("2026-11-26T12:00:00Z");

    expect(computeEffectiveStatus("active", inTwentyDays, now)).toBe("active");
    expect(computeEffectiveStatus("active", inThreeDays, now)).toBe("expiring_soon");
    expect(computeEffectiveStatus("active", yesterday, now)).toBe("expired");
    expect(computeEffectiveStatus("free_trial", yesterday, now)).toBe("expired");
    expect(computeEffectiveStatus("free_trial", inThreeDays, now)).toBe("free_trial");
    expect(computeEffectiveStatus("cancelled", inTwentyDays, now)).toBe("cancelled");
  });

  it("computes days remaining accurately without negative numbers", () => {
    const now = new Date("2026-11-27T12:00:00Z");
    const inTenDays = new Date("2026-12-07T12:00:00Z");
    const past = new Date("2026-11-20T12:00:00Z");

    expect(computeDaysRemaining(inTenDays, now)).toBe(10);
    expect(computeDaysRemaining(past, now)).toBe(0);
  });

  it("formats INR paise amounts and escapes CSV cells properly", () => {
    expect(formatInrFromPaise(2900)).toBe("₹29");
    expect(formatInrFromPaise(300000)).toBe("₹3,000");

    const csv = toCsv(["Name", "Note"], [['Shop "A", Inc.', "Line 1"]]);
    expect(csv).toBe('Name,Note\n"Shop ""A"", Inc.",Line 1');
  });

  it("computes percentage, capped, and fixed coupon discounts accurately", () => {
    expect(
      computeCouponDiscountAmounts({
        baseAmountInPaise: 300000,
        discountType: "percentage",
        discountValue: 20,
      })
    ).toEqual({ discountInPaise: 60000, finalAmountInPaise: 240000 });

    expect(
      computeCouponDiscountAmounts({
        baseAmountInPaise: 300000,
        discountType: "percentage",
        discountValue: 50,
        maxDiscountInPaise: 50000,
      })
    ).toEqual({ discountInPaise: 50000, finalAmountInPaise: 250000 });

    expect(
      computeCouponDiscountAmounts({
        baseAmountInPaise: 2900,
        discountType: "fixed",
        discountValue: 5000,
      })
    ).toEqual({ discountInPaise: 2900, finalAmountInPaise: 0 });
  });
});
