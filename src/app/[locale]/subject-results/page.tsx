import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { managedSubjectScope } from "@/lib/authorization";
import { canTeach } from "@/lib/permissions";
import { db } from "@/lib/db";
import { AppShell } from "@/components/app-shell";
import { Link } from "@/components/navigation";

export const dynamic = "force-dynamic";

export default async function SubjectResultsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const session = await getServerSession(authOptions);
  if (!session) redirect(`/${locale}/auth/login`);
  if (!canTeach(session.user)) redirect(`/${locale}/evaluations`);

  const subjects = await db.subject.findMany({
    where: { isActive: true, ...managedSubjectScope(session.user) },
    select: {
      id: true,
      name: true,
      year: true,
      classes: { select: { class: { select: { name: true } } } },
      _count: { select: { tasks: { where: { isTemplate: false, status: { in: ["PUBLISHED", "CLOSED"] } } } } },
    },
    orderBy: [{ year: "desc" }, { name: "asc" }],
  });

  return <AppShell><div className="space-y-6">
    <header><h1 className="text-2xl font-bold">Výsledky</h1><p className="mt-2 text-sm text-muted-foreground">Souhrnné výsledky studentů a jednotlivá hodnocení všech hodnotitelů. Hodnoticí fronta zůstává oddělená v sekci Hodnocení.</p></header>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {subjects.map((subject) => <Link key={subject.id} href={`/subjects/${subject.id}/results`} className="space-y-3 rounded-xl border bg-card p-5 transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary">
        <div><h2 className="font-semibold">{subject.name}</h2><p className="mt-1 text-sm text-muted-foreground">{subject.classes.map((item) => item.class.name).join(", ") || "Bez třídy"} · {subject.year}</p></div>
        <p className="text-xs text-muted-foreground">{subject._count.tasks} zadání ve výsledcích</p>
      </Link>)}
    </div>
    {!subjects.length ? <p className="rounded-xl border border-dashed p-8 text-muted-foreground">Zatím nemáte žádný předmět s výsledky.</p> : null}
  </div></AppShell>;
}
