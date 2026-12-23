import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    proxyClientMaxBodySize: "20mb", // 稿定导出的图可能超过默认的 10MB，超过会被截断
  },
  // 旧页面都撤掉了。收藏的旧网址、装过的采集书签（/ingest#xhs=…）转到新页面，# 后面的内容浏览器会带过来
  async redirects() {
    const to = (list: string[], destination: string) => list.map((source) => ({ source, destination, permanent: false }));
    return [
      ...to(["/topics", "/exams", "/radar"], "/hot"),
      ...to(["/materials", "/materials/:id"], "/content"),
      ...to(["/ingest", "/library", "/review"], "/hits"),
      ...to(["/yati", "/yati/index.html", "/generate", "/history"], "/"),
      ...to(["/tickets/:id"], "/note/:id"),
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
