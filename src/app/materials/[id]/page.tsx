import { Suspense } from "react";
import PackClient from "./PackClient";

async function Pack({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PackClient key={id} id={id} />;
}

export default function PackPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="card text-sm text-muted">加载中…</div>}>
      <Pack params={params} />
    </Suspense>
  );
}
