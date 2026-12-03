"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export function WithdrawReviewAssignment({ subjectId, evaluatorId }: { subjectId: string; evaluatorId: string }) {
  const router = useRouter();
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function withdraw() {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/subjects/${subjectId}/evaluators`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ evaluatorId }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Odebrání selhalo.");
      router.push(`/${locale}/evaluations`);
      router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Odebrání selhalo."); }
    finally { setBusy(false); }
  }
  return (
    <section aria-label="Zrušení přiřazení k předmětu" className="mt-8 space-y-3 rounded-xl border border-destructive/50 bg-destructive/5 p-5">
      <h2 className="flex items-center gap-2 font-semibold text-destructive"><TriangleAlert aria-hidden="true" className="size-5 shrink-0" />Destruktivní akce</h2>
      <p className="text-sm text-muted-foreground">Odebere nevyplněná hodnocení v celém předmětu a zastaví přiřazování nových prací. Rozpracovaná a dokončená hodnocení zůstanou zachována.</p>
      <Button variant="destructive" className="h-auto whitespace-normal text-left" disabled={busy} onClick={() => void withdraw()}>Zrušit moje přiřazení k předmětu</Button>
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
