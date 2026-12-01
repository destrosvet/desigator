"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { uploadFileSizeLimit } from "@/lib/media";
import { extractStudentId, suggestStudent } from "@/lib/import-matching";
import { ArrowDown, ArrowLeft, ArrowUp } from "lucide-react";

type Student = { id: string; name: string; externalId: string | null; hasSubmission: boolean };
type Row = { file: File; studentId: string; excluded: boolean };
type ContextRow = { file: File; studentId: string; content: string; excluded: boolean };
type Roster = { students: Student[]; subject: string; className: string; year: number };

export default function BulkUploadPage() {
  return <Suspense fallback={<AppShell>Načítání importu…</AppShell>}><BulkUploadForm /></Suspense>;
}

function BulkUploadForm() {
  const { data: session } = useSession();
  const params = useSearchParams();
  const routeParams = useParams<{ locale: string }>();
  const router = useRouter();
  const targetStudentId = params.get("studentId") || "";
  const [taskId, setTaskId] = useState(params.get("taskId") || "");
  const [tasks, setTasks] = useState<Array<{ id: string; title: string }>>([]);
  const [roster, setRoster] = useState<Roster | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [contextRows, setContextRows] = useState<ContextRow[]>([]);
  const [manualContexts, setManualContexts] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [stage, setStage] = useState("FINAL");
  const [changeNote, setChangeNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [progress, setProgress] = useState<{ percent: number; sent: number; total: number; processing: boolean } | null>(null);
  const [uploadComplete, setUploadComplete] = useState(false);
  const canUpload = ["ADMIN", "TEACHER"].includes(session?.user?.role || "");
  useEffect(() => {
    if (!canUpload) return;
    let active = true;
    void (async () => {
      try {
        const all: Array<{ id: string; title: string }> = [];
        let page = 1;
        while (active) {
          const res = await fetch("/api/tasks?limit=100&page=" + page);
          if (!res.ok) throw new Error();
          const data = await res.json(); all.push(...data.tasks);
          if (all.length >= data.total || !data.tasks.length) break;
          page++;
        }
        if (active) setTasks(all);
      } catch { if (active) setMessage("Zadání se nepodařilo načíst."); }
    })();
    return () => { active = false; };
  }, [canUpload]);
  useEffect(() => {
    if (!taskId || !canUpload) return;
    let active = true;
    fetch("/api/submissions/bulk-upload?taskId=" + encodeURIComponent(taskId)).then(async (res) => { const data = await res.json(); if (!res.ok) throw new Error(data.error); return data; }).then((data) => { if (active) setRoster(data); }).catch((error) => { if (active) setMessage(error.message || "Seznam žáků se nepodařilo načíst."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [taskId, canUpload]);
  const selected = rows.filter((row) => !row.excluded);
  const selectedContexts = contextRows.filter((row) => !row.excluded);
  const selectedStudentIds = [...new Set(selected.map((row) => row.studentId).filter(Boolean))];
  const targetStudent = roster?.students.find((student) => student.id === targetStudentId);
  const invalid = selected.some((row) => !/[.](jpe?g|png|webp|gif|pdf|zip|mp4|webm|glb)$/i.test(row.file.name) || !row.studentId);
  const duplicates = new Set(selected.map((row) => JSON.stringify([row.studentId, row.file.name, row.file.size]))).size !== selected.length;
  const invalidContexts = selectedContexts.some((row) => !row.studentId || !/\.(txt|md)$/i.test(row.file.name) || row.content.length > 10000 || !selected.some((work) => work.studentId === row.studentId));
  const duplicateContexts = new Set(selectedContexts.map((row) => row.studentId)).size !== selectedContexts.length;
  const contextFor = (studentId: string) => Object.hasOwn(manualContexts, studentId) ? manualContexts[studentId] : selectedContexts.find((row) => row.studentId === studentId)?.content || "";
  const overLimit = selected.length > 100 || selected.some((row) => row.file.size > uploadFileSizeLimit(row.file.type)) || selected.reduce((sum, row) => sum + row.file.size, 0) > 100 * 1024 * 1024;
  function update(index: number, patch: Partial<Row>) { setConfirmed(false); setRows((items) => items.map((row, i) => i === index ? { ...row, ...patch } : row)); }
  function updateContext(index: number, patch: Partial<ContextRow>) { setConfirmed(false); setContextRows((items) => items.map((row, i) => i === index ? { ...row, ...patch } : row)); }
  function moveForAuthor(index: number, direction: -1 | 1) {
    setConfirmed(false);
    setRows((items) => {
      const current = items[index];
      if (!current?.studentId || current.excluded) return items;
      const authorRows = items.map((row, rowIndex) => ({ row, rowIndex })).filter(({ row }) => !row.excluded && row.studentId === current.studentId);
      const position = authorRows.findIndex(({ rowIndex }) => rowIndex === index);
      const target = authorRows[position + direction]?.rowIndex;
      if (target === undefined) return items;
      const next = [...items];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }
  async function saveExistingContexts() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/submissions/bulk-upload", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ taskId, contexts: Object.fromEntries(selectedContexts.map((row) => [row.studentId, row.content.trim()])) }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || "Kontexty se nepodařilo uložit.");
      setContextRows([]); setMessage(`Kontext byl uložen k existujícím pracím ${result.updated} autorů.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Kontexty se nepodařilo uložit."); }
    finally { setBusy(false); }
  }
  async function upload() {
    if (!confirmed || !selected.length || invalid || invalidContexts || duplicates || duplicateContexts || overLimit) return;
    setBusy(true); setMessage(""); setProgress({ percent: 0, sent: 0, total: selected.reduce((sum, row) => sum + row.file.size, 0), processing: false });
    try {
      const data = new FormData(); data.set("taskId", taskId); data.set("stage", stage); data.set("changeNote", changeNote); data.set("contexts", JSON.stringify(Object.fromEntries(selectedStudentIds.map((studentId) => [studentId, contextFor(studentId).trim()])))); data.set("confirmed", "true"); data.set("studentIds", JSON.stringify(selected.map((row) => row.studentId))); selected.forEach((row) => data.append("files", row.file));
      const result = await new Promise<{ replayed?: boolean; summary: { success: number } }>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open("POST", "/api/submissions/bulk-upload");
        request.upload.addEventListener("progress", (event) => {
          if (!event.lengthComputable) return;
          const percent = Math.min(100, Math.round(event.loaded / event.total * 100));
          setProgress({ percent, sent: event.loaded, total: event.total, processing: percent >= 100 });
        });
        request.upload.addEventListener("load", () => setProgress((current) => current ? { ...current, percent: 100, sent: current.total, processing: true } : current));
        request.addEventListener("load", () => {
          let response: { error?: string; replayed?: boolean; summary?: { success: number } } = {};
          try { response = JSON.parse(request.responseText); } catch { /* The fallback message below covers invalid server responses. */ }
          if (request.status >= 200 && request.status < 300 && response.summary) resolve({ replayed: response.replayed, summary: response.summary });
          else reject(new Error(response.error || "Import selhal."));
        });
        request.addEventListener("error", () => reject(new Error("Nahrávání přerušilo síťové připojení.")));
        request.addEventListener("abort", () => reject(new Error("Nahrávání bylo zrušeno.")));
        request.send(data);
      });
      setMessage((result.replayed ? "Tato dávka již byla importována. Další verze nevznikly. Evidováno " : "Uloženo ") + result.summary.success + " souborů pro " + new Set(selected.map((row) => row.studentId)).size + " žáků.");
      setRoster((current) => current ? { ...current, students: current.students.map((student) => selected.some((row) => row.studentId === student.id) ? { ...student, hasSubmission: true } : student) } : null);
      setRows([]); setContextRows([]); setManualContexts({}); setConfirmed(false); setUploadComplete(true);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Import selhal."); }
    finally { setBusy(false); setProgress(null); }
  }
  return <AppShell><div className="mx-auto max-w-5xl space-y-5">{taskId ? <Button variant="outline" onClick={() => router.push("/" + routeParams.locale + "/tasks/" + taskId)}><ArrowLeft className="size-4" />Zpět na výpis prací</Button> : null}<h1 className="text-2xl font-bold">Hromadný import prací</h1><p className="text-sm text-muted-foreground">Vyberte práce ze síťového disku. U názvu 4464341_02.jpg je 4464341 školní ID, _02 rozlišuje pohled. Před potvrzením se nic nenahrává ani nezapisuje.</p>{!canUpload ? <p>Import je dostupný učiteli a administrátorovi.</p> : <>
    <fieldset disabled={busy} className="space-y-4 rounded-xl border p-4">
      <div className="space-y-1"><Label htmlFor="import-task">Zadání</Label><select id="import-task" value={taskId} className="h-10 w-full rounded border bg-background px-2" onChange={(event) => { setTaskId(event.target.value); setRoster(null); setRows([]); setContextRows([]); setManualContexts({}); setConfirmed(false); setMessage(""); setLoading(Boolean(event.target.value)); }}><option value="">Vyberte zadání</option>{tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></div>
      {loading ? <p>Načítání žáků…</p> : null}
      {!rows.length && contextRows.length && roster ? <ExistingContextImport rows={contextRows} students={roster.students} busy={busy} onUpdate={updateContext} onSave={() => void saveExistingContexts()} /> : null}
      {roster ? <><p>{roster.subject} · {roster.className} · akademický rok {roster.year} · {roster.students.length} žáků</p>{targetStudent ? <div className="rounded-lg border border-primary/40 bg-primary/5 p-4"><p className="text-sm text-muted-foreground">Nahráváte práci za studenta</p><p className="text-lg font-semibold">{targetStudent.name}</p><p className="text-sm">Školní ID: <strong>{targetStudent.externalId || "není evidováno"}</strong></p></div> : null}<div className="space-y-1"><Label htmlFor="import-stage">Stav nové verze</Label><select id="import-stage" value={stage} onChange={(event) => { setStage(event.target.value); setConfirmed(false); }} className="h-10 w-full rounded border bg-background px-2"><option value="WIP">Rozpracováno (WIP)</option><option value="FINAL">Finální</option></select></div><Label htmlFor="import-note">Popis nové verze (volitelný)</Label><Input id="import-note" value={changeNote} maxLength={2000} onChange={(event) => { setChangeNote(event.target.value); setConfirmed(false); }} /><Label htmlFor="import-files">Soubory prací (max. 100, MP4 do 100 MB, ostatní do 25 MB, dávka celkem 100 MB)</Label><Input id="import-files" type="file" multiple accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.zip,.mp4,.webm,.glb" onChange={(event) => { setRows(Array.from(event.target.files || []).map((file) => ({ file, studentId: targetStudent?.id || suggestStudent(file.name, roster.students), excluded: false }))); setConfirmed(false); setUploadComplete(false); setMessage(""); event.target.value = ""; }} /><div className="space-y-1"><Label htmlFor="import-context-files">Kontextové soubory pro hodnotitele (.txt nebo .md)</Label><p className="text-xs text-muted-foreground">Název musí začínat školním ID stejně jako obrázek, například 4464341.md. Pro každého autora lze přidat jeden soubor.</p><Input id="import-context-files" type="file" multiple accept=".txt,.md,text/plain,text/markdown" onChange={(event) => { const files = Array.from(event.target.files || []); void Promise.all(files.map(async (file) => ({ file, studentId: targetStudent?.id || suggestStudent(file.name, roster.students), content: (await file.text()).slice(0, 10001), excluded: false }))).then(setContextRows); setConfirmed(false); setUploadComplete(false); setMessage(""); event.target.value = ""; }} /></div></> : null}
      {rows.length ? <><div className="space-y-1"><Label htmlFor="student-search">Hledat žáka ve výběrech</Label><Input id="student-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Jméno nebo školní ID" /></div><div className="space-y-3">{rows.map((row, index) => {
        const student = roster?.students.find((item) => item.id === row.studentId);
        const options = roster?.students.filter((item) => item.id === row.studentId || (item.name + " " + item.externalId).toLocaleLowerCase().includes(search.toLocaleLowerCase())) || [];
        return <div key={index} className="flex flex-wrap items-center gap-3 rounded-lg border p-3"><LocalPreview file={row.file} /><div className="min-w-40 flex-1"><p className="break-all font-medium">{row.file.name}</p><p className="text-xs text-muted-foreground">ID z názvu: {extractStudentId(row.file.name) || "nerozpoznáno"} · {Math.ceil(row.file.size / 1024)} KB</p>{!row.excluded && !row.studentId ? <p className="text-sm text-destructive">Vyberte žáka nebo soubor vyřaďte.</p> : null}{student?.hasSubmission ? <p className="text-sm text-destructive">Žák již má práci. Vznikne nová verze, předchozí soubory a hodnocení zůstanou zachované.</p> : null}{!/[.](jpe?g|png|webp|gif|pdf|zip|mp4|webm|glb)$/i.test(row.file.name) ? <p className="text-sm text-destructive">Opravte příponu souboru před importem.</p> : null}</div><div className="min-w-52 flex-1"><Label htmlFor={"author-" + index}>Autor souboru {index + 1}</Label><select id={"author-" + index} disabled={row.excluded} value={row.studentId} onChange={(event) => update(index, { studentId: event.target.value })} className="h-10 w-full rounded border bg-background px-2"><option value="">Vyberte žáka</option>{options.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.externalId || "bez ID"}{item.hasSubmission ? " · nová verze" : ""}</option>)}</select></div><AuthorOrder rows={rows} index={index} onMove={moveForAuthor} /><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={row.excluded} onChange={(event) => update(index, { excluded: event.target.checked })} />Vyřadit</label></div>;
      })}</div>{contextRows.length ? <div className="space-y-3 rounded-lg border bg-muted/20 p-4"><div><h2 className="font-semibold">Kontextové soubory</h2><p className="text-sm text-muted-foreground">Obsah TXT nebo Markdownu předvyplní editovatelný kontext autora.</p></div>{contextRows.map((row, index) => { const options = roster?.students.filter((item) => item.id === row.studentId || (item.name + " " + item.externalId).toLocaleLowerCase().includes(search.toLocaleLowerCase())) || []; return <div key={index} className="flex flex-wrap items-center gap-3 rounded-lg border bg-background p-3"><div className="min-w-40 flex-1"><p className="break-all font-medium">{row.file.name}</p><p className="text-xs text-muted-foreground">ID z názvu: {extractStudentId(row.file.name) || "nerozpoznáno"} · {row.content.length} znaků</p>{!row.excluded && row.content.length > 10000 ? <p className="text-sm text-destructive">Kontext překračuje limit 10000 znaků.</p> : null}{!row.excluded && row.studentId && !selected.some((work) => work.studentId === row.studentId) ? <p className="text-sm text-destructive">Pro tohoto autora není ve výběru žádný soubor práce.</p> : null}</div><div className="min-w-52 flex-1"><Label htmlFor={"context-author-" + index}>Autor kontextu {index + 1}</Label><select id={"context-author-" + index} disabled={row.excluded} value={row.studentId} onChange={(event) => updateContext(index, { studentId: event.target.value })} className="h-10 w-full rounded border bg-background px-2"><option value="">Vyberte žáka</option>{options.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.externalId || "bez ID"}</option>)}</select></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={row.excluded} onChange={(event) => updateContext(index, { excluded: event.target.checked })} />Vyřadit</label></div>; })}{duplicateContexts ? <p role="alert" className="text-sm text-destructive">Každý autor může mít pouze jeden kontextový soubor.</p> : null}</div> : null}{selectedStudentIds.length ? <div className="space-y-3 rounded-lg border p-4"><div><h2 className="font-semibold">Kontext pro hodnotitele</h2><p className="text-sm text-muted-foreground">Text můžete napsat ručně, nebo jej předvyplnit TXT/MD souborem a následně upravit.</p></div>{selectedStudentIds.map((studentId) => { const student = roster?.students.find((item) => item.id === studentId); const value = contextFor(studentId); return <div key={studentId} className="space-y-1"><Label htmlFor={"work-context-" + studentId}>Kontext díla · {student?.name || "student"}</Label><Textarea id={"work-context-" + studentId} value={value} maxLength={10000} rows={3} placeholder="Záměr, použité postupy, omezení nebo další informace důležité pro hodnocení…" onChange={(event) => { setManualContexts((current) => ({ ...current, [studentId]: event.target.value })); setConfirmed(false); }} /><p className="text-xs text-muted-foreground">{value.length} / 10000 znaků</p></div>; })}</div> : null}<p>{selected.length} souborů · {new Set(selected.map((row) => row.studentId).filter(Boolean)).size} žáků · {rows.length - selected.length} vyřazeno</p>{duplicates ? <p role="alert">Dávka obsahuje duplicitní soubory. Vyřaďte je.</p> : null}{overLimit ? <p role="alert">Dávka překračuje limity uploadu.</p> : null}<label className="flex items-center gap-2"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} disabled={invalid || invalidContexts || duplicates || duplicateContexts || overLimit || !selected.length} />Zkontroloval/a jsem autory všech vybraných souborů a kontextů.</label><div className="flex flex-wrap gap-3"><Button onClick={() => void upload()} disabled={!confirmed || invalid || invalidContexts || duplicates || duplicateContexts || overLimit || !selected.length}>{busy ? "Nahrávání…" : "Potvrdit párování a nahrát"}</Button><Button variant="outline" onClick={() => { setRows([]); setContextRows([]); setManualContexts({}); setConfirmed(false); setMessage(""); }}>Zrušit výběr</Button></div></> : null}
    </fieldset>{progress ? <div className="space-y-2 rounded-xl border p-4" role="status" aria-live="polite"><div className="flex items-center justify-between gap-3 text-sm"><span>{progress.processing ? "Soubory jsou nahrané, ukládám práce…" : "Nahrávání souborů…"}</span><strong>{progress.percent} %</strong></div><Progress value={progress.percent} aria-label="Průběh hromadného nahrávání" /><p className="text-xs text-muted-foreground">{formatBytes(progress.sent)} z {formatBytes(progress.total)}</p></div> : null}</>}{message ? <p role="status" className="rounded border p-3">{message}</p> : null}{uploadComplete && taskId ? <Button onClick={() => router.push("/" + routeParams.locale + "/tasks/" + taskId)}>Zpět do zadání a seznamu studentů</Button> : null}</div></AppShell>;
}

function ExistingContextImport({ rows, students, busy, onUpdate, onSave }: { rows: ContextRow[]; students: Student[]; busy: boolean; onUpdate: (index: number, patch: Partial<ContextRow>) => void; onSave: () => void }) {
  const [confirmed, setConfirmed] = useState(false);
  const selected = rows.filter((row) => !row.excluded);
  const duplicateAuthors = new Set(selected.map((row) => row.studentId)).size !== selected.length;
  const invalid = !selected.length || duplicateAuthors || selected.some((row) => !row.studentId || !row.content.trim() || row.content.length > 10000 || !/\.(txt|md)$/i.test(row.file.name) || !students.find((student) => student.id === row.studentId)?.hasSubmission);
  return <section className="space-y-3 rounded-lg border p-4"><div><h2 className="font-semibold">Přidat kontext k existujícím pracím</h2><p className="text-sm text-muted-foreground">Nevzniknou nové verze ani přílohy. Text se uloží k nejnovější finální práci daného autora.</p></div>{rows.map((row, index) => { const student = students.find((item) => item.id === row.studentId); return <div key={index} className="flex flex-wrap items-center gap-3 rounded-lg border p-3"><div className="min-w-40 flex-1"><p className="break-all font-medium">{row.file.name}</p><p className="text-xs text-muted-foreground">{row.content.length} znaků</p>{!row.excluded && row.studentId && !student?.hasSubmission ? <p className="text-sm text-destructive">Autor zatím nemá existující práci.</p> : null}</div><div className="min-w-52 flex-1"><Label htmlFor={`existing-context-author-${index}`}>Autor kontextu {index + 1}</Label><select id={`existing-context-author-${index}`} disabled={row.excluded || busy} value={row.studentId} onChange={(event) => { onUpdate(index, { studentId: event.target.value }); setConfirmed(false); }} className="h-10 w-full rounded border bg-background px-2"><option value="">Vyberte žáka</option>{students.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.externalId || "bez ID"}{item.hasSubmission ? "" : " · bez práce"}</option>)}</select></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={busy} checked={row.excluded} onChange={(event) => { onUpdate(index, { excluded: event.target.checked }); setConfirmed(false); }} />Vyřadit</label></div>; })}{duplicateAuthors ? <p role="alert" className="text-sm text-destructive">Každý autor může mít pouze jeden kontextový soubor.</p> : null}<label className="flex items-center gap-2"><input type="checkbox" checked={confirmed} disabled={invalid || busy} onChange={(event) => setConfirmed(event.target.checked)} />Zkontroloval/a jsem přiřazení textů k existujícím pracím.</label><div className="flex flex-wrap gap-3"><Button type="button" disabled={!confirmed || invalid || busy} onClick={onSave}>{busy ? "Ukládání…" : "Uložit kontexty k existujícím pracím"}</Button></div></section>;
}

function AuthorOrder({ rows, index, onMove }: { rows: Row[]; index: number; onMove: (index: number, direction: -1 | 1) => void }) {
  const row = rows[index];
  if (!row?.studentId || row.excluded) return null;
  const authorIndexes = rows.map((item, rowIndex) => ({ item, rowIndex })).filter(({ item }) => !item.excluded && item.studentId === row.studentId).map(({ rowIndex }) => rowIndex);
  if (authorIndexes.length < 2) return null;
  const position = authorIndexes.indexOf(index);
  return <div className="flex items-center gap-1" role="group" aria-label={`Pořadí souboru ${row.file.name} u autora`}><span className="mr-1 whitespace-nowrap text-sm">Pořadí {position + 1}/{authorIndexes.length}</span><Button type="button" variant="outline" size="icon" disabled={position === 0} aria-label={`Posunout ${row.file.name} nahoru`} onClick={() => onMove(index, -1)}><ArrowUp className="size-4" /></Button><Button type="button" variant="outline" size="icon" disabled={position === authorIndexes.length - 1} aria-label={`Posunout ${row.file.name} dolů`} onClick={() => onMove(index, 1)}><ArrowDown className="size-4" /></Button></div>;
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return Math.ceil(bytes / 1024) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function LocalPreview({ file }: { file: File }) {
  const ref = useRef<HTMLImageElement>(null);
  const supported = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type);
  useEffect(() => { if (!supported || !ref.current) return; const url = URL.createObjectURL(file); ref.current.src = url; return () => URL.revokeObjectURL(url); }, [file, supported]);
  return supported ? <img ref={ref} alt={file.name} className="h-16 w-20 object-contain" /> : <span className="text-xs text-muted-foreground">Bez náhledu</span>;
}
