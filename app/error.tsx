"use client";
import { ServerCrash } from "lucide-react";
import { Button, EmptyState } from "@/components/ui";

// App-wide: server or unexpected error
export default function ErrorScreen({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="screen" style={{ background: "white" }}>
      <EmptyState icon={<ServerCrash size={32} />} title="Something went wrong" text="Something went wrong on our side. Please try again in a minute."
        action={<Button onClick={reset}>Retry</Button>} />
    </main>
  );
}
