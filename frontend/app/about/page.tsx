import type { Metadata } from "next";
import { AboutContent } from "./AboutContent";

export const metadata: Metadata = {
  title: "عن المنصة",
  description:
    "ما هي منصة التعلم الذكية، ولمن صُممت، وكيف تستفيد منها المدارس والمراكز التعليمية والمعلمون والطلاب وأولياء الأمور، وكيف تبدأ مدرستك.",
};

export default function AboutPage() {
  return <AboutContent />;
}
