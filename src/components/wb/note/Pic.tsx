import { fileUrl } from "@/lib/ticketTypes";

/** 存好的一张图 */
export const Pic = ({ path, label }: { path: string; label: string }) => (
  <span className="pg sh">
    {/* eslint-disable-next-line @next/next/no-img-element -- 本机数据目录里的图，不走图片优化 */}
    <img src={fileUrl(path)} alt={label} loading="lazy" />
  </span>
);
