import type { Metadata } from "next";
import { DetalheDaNota } from "@/features/nota";

export const metadata: Metadata = { title: "Nota" };

export default async function PaginaDaNota({ params }: PageProps<"/notas/[id]">) {
  const { id } = await params;
  return <DetalheDaNota id={id} />;
}
