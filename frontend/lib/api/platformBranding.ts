"use client";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "./client";

export interface PlatformBranding {
  platform_name: string; logo_url: string; primary_color: string; accent_color: string;
  hero_eyebrow: string; hero_title: string; hero_subtitle: string;
  contact_email: string; contact_phone: string;
  announcements: { title: string; detail: string }[];
}
export const DEFAULT_BRANDING: PlatformBranding = {
  platform_name: "منصة التعلم الذكية", logo_url: "", primary_color: "#0E7C86", accent_color: "#F59E0B",
  hero_eyebrow: "منصة عربية للمدارس والمراكز التعليمية", hero_title: "كل مدرستك في مكان واحد",
  hero_subtitle: "الطلاب والمعلمون والامتحانات والحضور والرسوم والإعلانات — منظمة بوضوح لكل دور، من الإدارة إلى ولي الأمر.",
  contact_email: "oa10003000@gmail.com", contact_phone: "",
  announcements: [
    { title: "اجتماع أولياء الأمور", detail: "الخميس القادم · ٥ مساءً" },
    { title: "بدء الامتحانات الشهرية", detail: "الأسبوع المقبل" },
    { title: "رحلة إلى المتحف", detail: "الصف الثاني · الأحد" },
    { title: "يوم الرياضة المدرسي", detail: "الأربعاء · في الفناء" },
  ],
};
const HEX = /^#[0-9a-fA-F]{6}$/;
export function safeBranding(b?: Partial<PlatformBranding> | null): PlatformBranding {
  const d = { ...DEFAULT_BRANDING, ...(b ?? {}) };
  if (!HEX.test(d.primary_color)) d.primary_color = DEFAULT_BRANDING.primary_color;
  if (!HEX.test(d.accent_color)) d.accent_color = DEFAULT_BRANDING.accent_color;
  if (d.logo_url && !d.logo_url.startsWith("https://")) d.logo_url = "";
  return d;
}
export async function getPlatformBranding() {
  const { data } = await apiClient.get<PlatformBranding>("/platform/branding/");
  return safeBranding(data);
}
export async function updatePlatformBranding(partial: Partial<PlatformBranding>) {
  const { data } = await apiClient.patch<PlatformBranding>("/platform/branding/", partial);
  return safeBranding(data);
}
export function usePlatformBranding() {
  const q = useQuery({ queryKey: ["platform-branding"], queryFn: getPlatformBranding, staleTime: 60_000 });
  return { ...q, branding: q.data ?? DEFAULT_BRANDING };
}
