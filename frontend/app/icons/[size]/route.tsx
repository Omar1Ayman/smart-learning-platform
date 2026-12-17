import { ImageResponse } from "next/og";

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size: raw } = await params;
  const size = [180, 192, 512].includes(Number(raw)) ? Number(raw) : 192;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg,#0d263f,#0e7c86)", color: "#f59e0b", fontSize: size * 0.52, fontWeight: 800, fontFamily: "sans-serif" }}>
        ت
      </div>
    ),
    { width: size, height: size }
  );
}
