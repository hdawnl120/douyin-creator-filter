import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "择达 · 达人筛选",
  description: "按可配置条件筛选巨量星图达人，控制大小号配比，并导出 Excel 与 CSV。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
