import { apiClient } from "@/lib/api/client";

export interface PublicSiteConfig {
  enabled: boolean;
  slug: string;
  tagline: string;
  about: string;
  phone: string;
  address: string;
  show_classes: boolean;
  announcements: { title: string; detail: string }[];
  staff: { name: string; role: string }[];
}

export interface PublicSchool {
  name: string;
  slug: string;
  primary_color: string;
  accent_color: string;
  logo_url: string;
  contact_email: string;
  tagline: string;
  about: string;
  phone: string;
  address: string;
  announcements: { title: string; detail: string }[];
  staff: { name: string; role: string }[];
  classes: string[];
  grade_options?: { id: string; name: string }[];
}

const BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

/** Anonymous fetch: the public page must never depend on a login session. */
export async function fetchPublicSchool(slug: string): Promise<PublicSchool | null> {
  const res = await fetch(`${BASE}/public/school/${encodeURIComponent(slug)}/`);
  if (!res.ok) return null;
  return res.json();
}

export async function getPublicSiteConfig() {
  const { data } = await apiClient.get<PublicSiteConfig>("/tenant/public-site/");
  return data;
}

export async function updatePublicSiteConfig(partial: Partial<PublicSiteConfig>) {
  const { data } = await apiClient.patch<PublicSiteConfig>("/tenant/public-site/", partial);
  return data;
}
