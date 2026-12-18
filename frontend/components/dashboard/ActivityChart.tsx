"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TimeSeriesPoint } from "@/types";

export function ActivityChart({ data }: { data: TimeSeriesPoint[] }) {
  const formatted = data.map((p) => ({
    ...p,
    label: new Date(p.date).toLocaleDateString("ar-EG", {
      month: "short",
      day: "numeric",
    }),
  }));

  return (
    <div className="card p-5">
      <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-base font-bold text-ink">أداء الطلاب والنشاط</h2><span className="rounded-full bg-blue-50 px-3 py-1 text-[11px] font-extrabold text-blue-700">بيانات حقيقية من مدرستك</span></div>
      <div style={{ width: "100%", height: 240 }}>
        <ResponsiveContainer>
          <LineChart data={formatted} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6B7280" }} />
            <YAxis tick={{ fontSize: 11, fill: "#6B7280" }} />
            <Tooltip
              contentStyle={{
                direction: "rtl",
                fontFamily: "inherit",
                fontSize: 12,
                borderRadius: 8,
              }}
            />
            <Line
              type="monotone"
              dataKey="attempts"
              name="المحاولات"
              stroke="#2563EB"
              strokeWidth={2}
              dot={{ r: 3 }}
            />
            <Line
              type="monotone"
              dataKey="avg_percentage"
              name="متوسط النسبة %"
              stroke="#7C3AED"
              strokeWidth={2}
              dot={{ r: 3 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}