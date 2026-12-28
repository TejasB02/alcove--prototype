import { Suspense } from "react";
import { AppHeader } from "@/components/AppHeader";
import { RoomSetup } from "@/components/RoomSetup";

export default function StartPage() {
  return (
    <Suspense fallback={<AppHeader step={0} />}>
      <RoomSetup />
    </Suspense>
  );
}
