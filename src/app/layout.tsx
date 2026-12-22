import { Suspense } from "react";
import type { Metadata } from "next";
import "./globals.css";
import Nav from "@/components/Nav";

export const metadata: Metadata = {
  title: "小红书爆款工作台",
  description: "内部使用：从考试热点到发布，一张选题单走到底",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen md:flex">
        <Suspense fallback={<header className="h-12 shrink-0 border-b border-line bg-white md:h-screen md:w-48 md:border-b-0 md:border-r" />}>
          <Nav />
        </Suspense>
        <main className="min-w-0 flex-1 px-4 py-6 md:px-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </body>
    </html>
  );
}
