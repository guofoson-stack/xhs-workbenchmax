import { Suspense } from "react";
import TicketClient from "./TicketClient";

async function Load({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TicketClient key={id} id={id} />;
}

export default function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="card text-sm text-muted">加载中…</div>}>
      <Load params={params} />
    </Suspense>
  );
}
