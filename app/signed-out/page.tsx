"use client";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { useStore } from "@/lib/store";
import { Button, EmptyState } from "@/components/ui";

// App-wide: session expired
export default function SignedOut() {
  const router = useRouter();
  const { set } = useStore();
  return (
    <main className="screen" style={{ background: "white" }}>
      <EmptyState icon={<LogOut size={32} />} title="You've been signed out" text="Log in again to continue."
        action={<Button onClick={() => { set({ signedIn: false }); router.push("/login"); }}>Log in</Button>} />
    </main>
  );
}
