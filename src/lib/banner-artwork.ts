export type BannerPresetKey = "upgrade" | "festive" | "offline";

export const BANNER_PRESETS: {
  key: BannerPresetKey;
  label: string;
  title: string;
  subtitle: string;
  badgeText: string;
  ctaText: string;
  accentColor: "#A3F45B" | "#FFE94A" | "#8CC8FF";
  targetScreen: "subscription" | "dashboard" | "feature_info";
}[] = [
  {
    key: "upgrade",
    label: "Yearly Plan Upgrade",
    title: "Save More with DukaanX Yearly Plan",
    subtitle: "Unlock uninterrupted billing alerts, priority support & multi-device sync.",
    badgeText: "BEST VALUE",
    ctaText: "View Plans",
    accentColor: "#A3F45B",
    targetScreen: "subscription",
  },
  {
    key: "festive",
    label: "Festive Offer Promo",
    title: "Festive Retail Booster Offer",
    subtitle: "Apply special promo code on checkout to unlock instant renewal savings.",
    badgeText: "LIMITED OFFER",
    ctaText: "Claim Offer",
    accentColor: "#FFE94A",
    targetScreen: "subscription",
  },
  {
    key: "offline",
    label: "Feature Spotlight",
    title: "Fast Offline GST & Barcode Billing",
    subtitle: "Generate thermal bills in seconds even without internet on your shop counter.",
    badgeText: "PRO TIP",
    ctaText: "Explore",
    accentColor: "#8CC8FF",
    targetScreen: "feature_info",
  },
];

export async function compressBannerImageFile(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid PNG, JPG, or WEBP image file.");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Source image file must be under 10 MB.");
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read selected image file."));
    reader.readAsDataURL(file);
  });

  if (file.type === "image/gif" && dataUrl.length <= 1_800_000) {
    return dataUrl;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Could not decode image."));
    el.src = dataUrl;
  });

  const maxWidth = 1200;
  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return dataUrl;
  }
  ctx.drawImage(img, 0, 0, width, height);

  const webp = canvas.toDataURL("image/webp", 0.84);
  if (webp.startsWith("data:image/webp") && webp.length <= 1_800_000) {
    return webp;
  }

  const jpeg = canvas.toDataURL("image/jpeg", 0.82);
  if (jpeg.length <= 1_800_000) {
    return jpeg;
  }
  return canvas.toDataURL("image/jpeg", 0.65);
}

export function generatePresetBannerDataUrl(presetKey: BannerPresetKey): string {
  const preset = BANNER_PRESETS.find((p) => p.key === presetKey) ?? BANNER_PRESETS[0];
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // Flat DukaanX Obsidian base surface (no gradients)
  ctx.fillStyle = "#090D07";
  ctx.fillRect(0, 0, 1200, 480);

  // Clean structural panels & accent blocks matching DukaanX visual language
  ctx.fillStyle = "#151515";
  ctx.fillRect(36, 36, 1128, 408);

  ctx.strokeStyle = "#303030";
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, 1128, 408);

  // Right-side geometric showcase block
  ctx.fillStyle = "#202020";
  ctx.fillRect(790, 68, 342, 344);
  ctx.strokeStyle = preset.accentColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(790, 68, 342, 344);

  // Accent bar + icon motif on right card
  ctx.fillStyle = preset.accentColor;
  ctx.fillRect(828, 108, 96, 16);
  ctx.fillRect(828, 148, 266, 8);
  ctx.fillStyle = "#303030";
  ctx.fillRect(828, 178, 220, 12);
  ctx.fillRect(828, 206, 180, 12);

  // Stat tiles inside right showcase
  ctx.fillStyle = "#151515";
  ctx.fillRect(828, 250, 124, 124);
  ctx.fillRect(970, 250, 124, 124);
  ctx.fillStyle = preset.accentColor;
  ctx.font = "bold 40px Inter, Arial, sans-serif";
  ctx.fillText(presetKey === "festive" ? "20%" : presetKey === "offline" ? "0ms" : "DX", 854, 326);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 26px Inter, Arial, sans-serif";
  ctx.fillText(presetKey === "festive" ? "OFF" : presetKey === "offline" ? "LAG" : "PRO", 996, 324);

  // Left-side badge pill
  ctx.fillStyle = preset.accentColor;
  ctx.fillRect(84, 88, 210, 38);
  ctx.fillStyle = "#050900";
  ctx.font = "bold 19px Inter, Arial, sans-serif";
  ctx.fillText(preset.badgeText, 104, 114);

  // Headline
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 44px Inter, Arial, sans-serif";
  const words = preset.title.split(" ");
  const line1 = words.slice(0, 3).join(" ");
  const line2 = words.slice(3).join(" ");
  ctx.fillText(line1, 84, 194);
  if (line2) {
    ctx.fillText(line2, 84, 248);
  }

  // Subtitle
  ctx.fillStyle = "#A5A5A5";
  ctx.font = "24px Inter, Arial, sans-serif";
  ctx.fillText(preset.subtitle.slice(0, 56), 84, 304);

  // CTA Pill
  ctx.fillStyle = preset.accentColor;
  ctx.fillRect(84, 344, 220, 54);
  ctx.fillStyle = "#050900";
  ctx.font = "bold 22px Inter, Arial, sans-serif";
  ctx.fillText(`${preset.ctaText} →`, 114, 378);

  const webp = canvas.toDataURL("image/webp", 0.88);
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
}
