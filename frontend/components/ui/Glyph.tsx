import {
  AlertTriangle, Apple, BarChart3, Bell, BookOpen, Building2, Calendar, Camera, CheckCircle2, ClipboardList,
  FileText, Flag, GraduationCap, Inbox, Laptop, Link2, Lock, Mail, Notebook, Package, PenLine, Printer,
  RefreshCw, School, Search, Settings, Shield, Sparkles, Target, Ticket, UserRound, Users, XCircle, Database,
  Smartphone, Tablet, Globe, KeyRound, Rocket, Wrench, Lightbulb, Save, Star, Moon, Shuffle, Clock, Info, Monitor, Megaphone, MessageCircle, Wallet, type LucideIcon,
} from "lucide-react";

/** Emoji strings used as `icon` props across the app, mapped to SVG icons so they render on every device. */
const MAP: Record<string, LucideIcon> = {
  "📭": Inbox, "📬": Mail, "🔍": Search, "🔒": Lock, "⚠️": AlertTriangle, "⚠": AlertTriangle,
  "📝": ClipboardList, "🎓": GraduationCap, "👥": Users, "👤": UserRound, "🏫": School, "🏢": Building2,
  "📚": BookOpen, "📋": ClipboardList, "📊": BarChart3, "🎯": Target, "✍️": PenLine, "✍": PenLine,
  "✅": CheckCircle2, "❌": XCircle, "🔔": Bell, "💻": Laptop, "🗄️": Database, "🗄": Database,
  "📅": Calendar, "🗓": Calendar, "📦": Package, "🔄": RefreshCw, "🔀": Shuffle, "🚩": Flag,
  "📷": Camera, "🖨": Printer, "🎫": Ticket, "📄": FileText, "📱": Smartphone, "🔐": KeyRound, "🔑": KeyRound,
  "🚀": Rocket, "🔧": Wrench, "⚙": Settings, "💡": Lightbulb, "💾": Save, "🌟": Star, "🎉": Sparkles,
  "🛡": Shield, "💤": Moon, "🔗": Link2, "🍎": Apple, "📓": Notebook, "🎨": Sparkles, "👁": Search,
  "⏰": Clock, "ℹ️": Info, "ℹ": Info, "🖥️": Monitor, "🖥": Monitor,
  "👨‍👩‍👧": Users, "👨‍🏫": GraduationCap, "👧": UserRound,
  "📥": Inbox, "📟": Tablet, "🌐": Globe, "⏳": Clock, "📢": Megaphone, "💰": Wallet, "💬": MessageCircle,
};

export function Glyph({ name, size = 24, className = "" }: { name?: string; size?: number; className?: string }) {
  if (!name) return null;
  const Icon = MAP[name.trim()];
  if (!Icon) return <span className={className} aria-hidden="true">{name}</span>;
  return <Icon size={size} className={className} aria-hidden="true" />;
}
