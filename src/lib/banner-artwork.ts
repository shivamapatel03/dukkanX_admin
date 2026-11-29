export type BannerPresetKey = "upgrade" | "festive" | "offline" | "partner";

export interface BannerThemePreset {
  id: string;
  label: string;
  backgroundColor: string;
  accentColor: string;
  titleColor: string;
  subtitleColor: string;
  ctaBgColor: string;
  ctaTextColor: string;
}

export const BANNER_THEME_PRESETS: BannerThemePreset[] = [
  {
    id: "obsidian",
    label: "DukaanX Dark Lime",
    backgroundColor: "#151515",
    accentColor: "#A3F45B",
    titleColor: "#FFFFFF",
    subtitleColor: "#A5A5A5",
    ctaBgColor: "#A3F45B",
    ctaTextColor: "#050900",
  },
  {
    id: "lime_pop",
    label: "Neon Lime Solid",
    backgroundColor: "#A3F45B",
    accentColor: "#276800",
    titleColor: "#050900",
    subtitleColor: "#1B3B05",
    ctaBgColor: "#050900",
    ctaTextColor: "#A3F45B",
  },
  {
    id: "solar_yellow",
    label: "Partner Gold",
    backgroundColor: "#262107",
    accentColor: "#FFE94A",
    titleColor: "#FFFFFF",
    subtitleColor: "#E5D9A0",
    ctaBgColor: "#FFE94A",
    ctaTextColor: "#050900",
  },
  {
    id: "ocean_blue",
    label: "Slate Blue",
    backgroundColor: "#14202E",
    accentColor: "#8CC8FF",
    titleColor: "#FFFFFF",
    subtitleColor: "#B7CCE0",
    ctaBgColor: "#8CC8FF",
    ctaTextColor: "#050900",
  },
  {
    id: "clean_light",
    label: "Crisp White Light",
    backgroundColor: "#FFFFFF",
    accentColor: "#276800",
    titleColor: "#11180B",
    subtitleColor: "#4E5C46",
    ctaBgColor: "#276800",
    ctaTextColor: "#FFFFFF",
  },
  {
    id: "crimson_alert",
    label: "Flash Sale Red",
    backgroundColor: "#2B1414",
    accentColor: "#FF7B7B",
    titleColor: "#FFFFFF",
    subtitleColor: "#E5B4B4",
    ctaBgColor: "#FF7B7B",
    ctaTextColor: "#050900",
  },
];

export const BANNER_PRESETS: {
  key: BannerPresetKey;
  label: string;
  title: string;
  subtitle: string;
  badgeText: string;
  ctaText: string;
  accentColor: "#A3F45B" | "#FFE94A" | "#8CC8FF";
  actionType: "screen" | "external_url";
  targetScreen: "subscription" | "dashboard" | "feature_info";
  sampleUrl?: string;
}[] = [
  {
    key: "partner",
    label: "Brand / Partner Website",
    title: "Fresh Juice Distributors — Bulk Margin Offer",
    subtitle: "Stock summer beverage packs at wholesale distributor rates for your shop.",
    badgeText: "PARTNER OFFER",
    ctaText: "Explore",
    accentColor: "#FFE94A",
    actionType: "external_url",
    targetScreen: "dashboard",
    sampleUrl: "https://example.com/offer",
  },
  {
    key: "upgrade",
    label: "Yearly Plan Upgrade",
    title: "Save More with DukaanX Yearly Plan",
    subtitle: "Unlock uninterrupted billing alerts, priority support & multi-device sync.",
    badgeText: "BEST VALUE",
    ctaText: "View Plans",
    accentColor: "#A3F45B",
    actionType: "screen",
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
    actionType: "screen",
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
    actionType: "screen",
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

  ctx.fillStyle = "#090D07";
  ctx.fillRect(0, 0, 1200, 480);

  ctx.fillStyle = "#151515";
  ctx.fillRect(36, 36, 1128, 408);

  ctx.strokeStyle = "#303030";
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, 1128, 408);

  ctx.fillStyle = "#202020";
  ctx.fillRect(790, 68, 342, 344);
  ctx.strokeStyle = preset.accentColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(790, 68, 342, 344);

  ctx.fillStyle = preset.accentColor;
  ctx.fillRect(828, 108, 96, 16);
  ctx.fillRect(828, 148, 266, 8);
  ctx.fillStyle = "#303030";
  ctx.fillRect(828, 178, 220, 12);
  ctx.fillRect(828, 206, 180, 12);

  ctx.fillStyle = "#151515";
  ctx.fillRect(828, 250, 124, 124);
  ctx.fillRect(970, 250, 124, 124);
  ctx.fillStyle = preset.accentColor;
  ctx.font = "bold 40px Inter, Arial, sans-serif";
  ctx.fillText(presetKey === "festive" ? "20%" : presetKey === "offline" ? "0ms" : "DX", 854, 326);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 26px Inter, Arial, sans-serif";
  ctx.fillText(presetKey === "festive" ? "OFF" : presetKey === "offline" ? "LAG" : "PRO", 996, 324);

  ctx.fillStyle = preset.accentColor;
  ctx.fillRect(84, 88, 210, 38);
  ctx.fillStyle = "#050900";
  ctx.font = "bold 19px Inter, Arial, sans-serif";
  ctx.fillText(preset.badgeText, 104, 114);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 44px Inter, Arial, sans-serif";
  const words = preset.title.split(" ");
  const line1 = words.slice(0, 3).join(" ");
  const line2 = words.slice(3).join(" ");
  ctx.fillText(line1, 84, 194);
  if (line2) {
    ctx.fillText(line2, 84, 248);
  }

  ctx.fillStyle = "#A5A5A5";
  ctx.font = "24px Inter, Arial, sans-serif";
  ctx.fillText(preset.subtitle.slice(0, 56), 84, 304);

  ctx.fillStyle = preset.accentColor;
  ctx.fillRect(84, 344, 220, 54);
  ctx.fillStyle = "#050900";
  ctx.font = "bold 22px Inter, Arial, sans-serif";
  ctx.fillText(`${preset.ctaText} →`, 114, 378);

  const webp = canvas.toDataURL("image/webp", 0.88);
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
}
