import type { Metadata } from "next";
import { Suspense } from "react";
import { AppHeader } from "@/components/AppHeader";
import { Workspace } from "@/components/Workspace";

export const metadata: Metadata = { title: "Furnish your room | Alcove+" };

export default function RoomPage() {
  return (
    <Suspense fallback={<AppHeader step={1} />}>
      <Workspace />
    </Suspense>
  );
}
