import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ session: vi.fn(), manage: vi.fn(), task: vi.fn(), memberships: vi.fn(), versions: vi.fn(), update: vi.fn(), transaction: vi.fn() }));
vi.mock("next-auth", () => ({ getServerSession: m.session }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/authorization", () => ({ canManageTask: m.manage }));
vi.mock("@/lib/db", () => ({ db: { task: { findUnique: m.task }, classStudent: { findMany: m.memberships }, submission: { findMany: m.versions, update: m.update }, $transaction: m.transaction } }));

import { PATCH } from "@/app/api/submissions/bulk-upload/route";

const request = (contexts: Record<string, string>) => PATCH(new Request("http://localhost/api/submissions/bulk-upload", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ taskId: "task", contexts }) }));

describe("context-only bulk import", () => {
  beforeEach(() => { vi.resetAllMocks(); m.session.mockResolvedValue({ user: { id: "teacher", role: "TEACHER" } }); m.manage.mockResolvedValue(true); m.task.mockResolvedValue({ subject: { classes: [{ classId: "class" }] } }); m.memberships.mockResolvedValue([{ studentId: "student" }]); m.versions.mockResolvedValue([{ id: "final-2", studentId: "student", stage: "FINAL", version: 2 }, { id: "wip-3", studentId: "student", stage: "WIP", version: 3 }]); m.update.mockImplementation((args) => args); m.transaction.mockResolvedValue([]); });
  it("updates the newest final version without creating a submission", async () => { const response = await request({ student: "  Kontext díla  " }); expect(response.status).toBe(200); expect(m.update).toHaveBeenCalledWith({ where: { id: "final-2" }, data: { content: "Kontext díla" } }); expect(await response.json()).toEqual({ updated: 1 }); });
  it("falls back to the newest version when no final exists", async () => { m.versions.mockResolvedValue([{ id: "wip-3", studentId: "student", stage: "WIP", version: 3 }]); expect((await request({ student: "Kontext" })).status).toBe(200); expect(m.update).toHaveBeenCalledWith({ where: { id: "wip-3" }, data: { content: "Kontext" } }); });
  it("rejects authors without an existing work", async () => { m.versions.mockResolvedValue([]); expect((await request({ student: "Kontext" })).status).toBe(409); expect(m.transaction).not.toHaveBeenCalled(); });
  it("rejects authors outside the task class", async () => { m.memberships.mockResolvedValue([]); expect((await request({ student: "Kontext" })).status).toBe(400); expect(m.versions).not.toHaveBeenCalled(); });
});
