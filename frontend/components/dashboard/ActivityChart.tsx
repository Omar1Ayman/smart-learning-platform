"use client";

import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TimeSeriesPoint } from "@/types";
import { formatNumber, formatPercent } from "@/lib/utils/numbers";

export function ActivityChart({ data }: { data: TimeSeriesPoint[] }) {
  const formatted = [...data].sort((a,b)=>a.date.localeCompare(b.date)).map((p) => ({...p,label:new Date(p.date).toLocaleDateString("ar-EG",{month:"short",day:"numeric"})}));
  const hasAttempts=formatted.some(p=>p.attempts>0);
  const hasAverage=formatted.some(p=>p.avg_percentage!==null);
  return <div className="card p-5">
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-base font-bold text-ink">أداء الطلاب والنشاط</h2><span className="rounded-full bg-blue-50 px-3 py-1 text-[11px] font-extrabold text-blue-700">بيانات حقيقية من مدرستك</span></div>
    <p className="mb-3 text-xs leading-5 text-ink-400">الخط الأزرق: عدد محاولات الامتحان كل يوم (المحور الأيمن). الخط البنفسجي: متوسط نسبة النجاح ٪ (المحور الأيسر).</p>
    {(!hasAttempts&&!hasAverage)?<div className="grid h-60 place-items-center rounded-2xl bg-paper-muted/50 px-6 text-center text-sm leading-7 text-ink-500">لا توجد محاولات امتحان في هذه الفترة بعد.<br/>سيظهر الرسم هنا تلقائيًا بعد أول محاولة.</div>:<div dir="ltr" style={{width:"100%",height:260}}><ResponsiveContainer><LineChart data={formatted} margin={{top:8,right:4,left:4,bottom:4}}>
      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12}/>
      <XAxis dataKey="label" tick={{fontSize:11,fill:"#6B7280"}} minTickGap={24}/>
      <YAxis yAxisId="attempts" orientation="right" allowDecimals={false} width={44} tickFormatter={(v:number)=>formatNumber(v)} tick={{fontSize:11,fill:"#2563EB"}} label={{value:"محاولات",angle:90,position:"insideRight",fontSize:11,fill:"#2563EB"}}/>
      <YAxis yAxisId="average" orientation="left" domain={[0,100]} width={52} tickFormatter={(v:number)=>formatPercent(v,0)} tick={{fontSize:11,fill:"#7C3AED"}} label={{value:"متوسط ٪",angle:-90,position:"insideLeft",fontSize:11,fill:"#7C3AED"}}/>
      <Tooltip contentStyle={{direction:"rtl",fontFamily:"inherit",fontSize:12,borderRadius:8}} formatter={(value,name)=>[name==="متوسط النسبة ٪"&&value!==null?formatPercent(Number(value)):formatNumber(Number(value ?? 0)),name]}/>
      <Legend verticalAlign="bottom" wrapperStyle={{fontSize:12,paddingTop:8}}/>
      <Line yAxisId="attempts" type="monotone" dataKey="attempts" name="عدد المحاولات" stroke="#2563EB" strokeWidth={2.5} dot={false} activeDot={{r:4}} connectNulls/>
      <Line yAxisId="average" type="monotone" dataKey="avg_percentage" name="متوسط النسبة ٪" stroke="#7C3AED" strokeWidth={2.5} dot={false} activeDot={{r:4}} connectNulls/>
    </LineChart></ResponsiveContainer></div>}
  </div>;
}
