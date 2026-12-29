import { Suspense } from "react";
import RadarDoc from "@/components/kaoqing/RadarDoc";
import { Wait } from "@/components/wb/ui";

async function Doc({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RadarDoc key={id} id={id} />;
}

export default function RadarDocPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Wait />}>
      <Doc params={params} />
    </Suspense>
  );
}
