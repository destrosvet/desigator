import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { canManageTask } from "@/lib/authorization";
import { db } from "@/lib/db";

const inputSchema = z.object({ attachmentIds: z.array(z.string().min(1)).min(1).max(100) }).strict();

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const submission = await db.submission.findUnique({ where: { id }, select: { taskId: true, attachments: { select: { id: true } } } });
  if (!submission || !(await canManageTask(session.user, submission.taskId))) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = inputSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || new Set(parsed.data.attachmentIds).size !== parsed.data.attachmentIds.length) return NextResponse.json({ error: "Neplatné pořadí souborů." }, { status: 400 });
  const currentIds = new Set(submission.attachments.map((file) => file.id));
  if (parsed.data.attachmentIds.length !== currentIds.size || parsed.data.attachmentIds.some((attachmentId) => !currentIds.has(attachmentId))) return NextResponse.json({ error: "Pořadí musí obsahovat všechny soubory práce právě jednou." }, { status: 400 });
  await db.$transaction(parsed.data.attachmentIds.map((attachmentId, sortOrder) => db.attachment.updateMany({ where: { id: attachmentId, submissionId: id }, data: { sortOrder } })));
  return NextResponse.json({ attachmentIds: parsed.data.attachmentIds });
}
