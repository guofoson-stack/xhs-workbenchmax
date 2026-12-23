import { Suspense } from "react";
import SourceClient from "@/components/content/SourceClient";

async function Source({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SourceClient key={id} id={id} />;
}

export default function SourcePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="card text-sm text-muted">加载中…</div>}>
      <Source params={params} />
    </Suspense>
  );
}
