import { createHash } from "crypto";
export async function importFingerprint(stage: string, files: File[], studentIds: string[], contexts: Record<string, string> = {}) {
  const entries: string[] = [];
  const positions = new Map<string, number>();
  for (const [index, file] of files.entries()) {
    const studentId = studentIds[index];
    const position = positions.get(studentId) || 0;
    positions.set(studentId, position + 1);
    entries.push(JSON.stringify([studentId, position, file.name, file.type, file.size, createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex")]));
  }
  // Order within each student's work changes what reviewers see and is significant.
  // Interleaving files belonging to different students remains insignificant.
  // The work context is submission content, so changing it must produce a distinct import.
  const normalizedContexts = Object.entries(contexts).filter(([, value]) => value).sort(([left], [right]) => left.localeCompare(right));
  return createHash("sha256").update(JSON.stringify([stage, entries.sort(), normalizedContexts])).digest("hex");
}
