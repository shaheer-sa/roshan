"use client";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { useStore } from "@/lib/store";
import { Button, EmptyState } from "@/components/ui";
import { useT } from "@/lib/i18n";

// App-wide: session expired
export default function SignedOut() {
  const router = useRouter();
  const { logout } = useStore();
  const { t, dir } = useT();
  return (
    <main className="screen" dir={dir} style={{ background: "white" }}>
      <EmptyState
        icon={<LogOut size={32} />}
        title={t("You've been signed out")}
        text={t("Log in again to continue.")}
        action={
          <Button
            onClick={async () => {
              await logout();
              router.push("/login");
            }}
          >
            {t("Log in")}
          </Button>
        }
      />
    </main>
  );
}
