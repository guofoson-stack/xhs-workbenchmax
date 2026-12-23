import { Suspense } from "react";
import type { Metadata } from "next";
import "./globals.css";
import "./wb.css";
import LibTabs from "@/components/wb/LibTabs";
import Side from "@/components/wb/Side";
import { Toaster } from "@/components/wb/ui";

export const metadata: Metadata = {
  title: "小红书爆款工作台",
  description: "内部使用：选考试、选样式、选内容，组装一篇笔记",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="wb">
        <div id="app">
          <Suspense fallback={<aside id="side" />}>
            <Side />
          </Suspense>
          <main>
            <Suspense>
              <LibTabs />
            </Suspense>
            {children}
          </main>
        </div>
        <Toaster />
      </body>
    </html>
  );
}
