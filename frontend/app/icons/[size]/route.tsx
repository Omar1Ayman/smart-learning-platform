import { ImageResponse } from "next/og";

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size: raw } = await params;
  const size = [180, 192, 512].includes(Number(raw)) ? Number(raw) : 192;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0e7c86" }}>
        <svg width={size * 0.72} height={size * 0.72} viewBox="0 0 64 64" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M32 13 54 23 32 33 10 23Z" fill="#fff" stroke="none" />
          <path d="M20 28v9c0 3.4 5.4 6 12 6s12-2.6 12-6v-9" />
          <path d="M54 23v11" />
          <circle cx="54" cy="37.5" r="2.4" fill="#fff" stroke="none" />
          <path d="M14 52c6-2.7 12-2.7 18 .6 6-3.3 12-3.3 18-.6" />
        </svg>
      </div>
    ),
    { width: size, height: size }
  );
}
