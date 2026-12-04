"use client";
import { ServerCrash } from "lucide-react";
import { Button, EmptyState } from "@/components/ui";
import { useT } from "@/lib/i18n";

// App-wide: server or unexpected error
export default function ErrorScreen({ reset }: { error: Error; reset: () => void }) {
  const { t, dir } = useT();
  return (
    <main className="screen" dir={dir} style={{ background: "white" }}>
      <EmptyState icon={<ServerCrash size={32} />} title={t("Something went wrong")} text={t("Something went wrong on our side. Please try again in a minute.")}
        action={<Button onClick={reset}>{t("Retry")}</Button>} />
    </main>
  );
}
