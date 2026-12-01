import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ session: vi.fn(), manage: vi.fn(), submission: vi.fn(), transaction: vi.fn(), update: vi.fn() }));
vi.mock("next-auth", () => ({ getServerSession: m.session }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/authorization", () => ({ canManageTask: m.manage }));
vi.mock("@/lib/db", () => ({ db: { submission: { findUnique: m.submission }, attachment: { updateMany: m.update }, $transaction: m.transaction } }));

import { PATCH } from "@/app/api/submissions/[id]/attachment-order/route";

const request = (attachmentIds: string[]) => PATCH(new Request("http://localhost/api/submissions/work/attachment-order", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attachmentIds }) }), { params: Promise.resolve({ id: "work" }) });

describe("attachment display order", () => {
  beforeEach(() => { vi.resetAllMocks(); m.session.mockResolvedValue({ user: { id: "teacher", role: "TEACHER" } }); m.manage.mockResolvedValue(true); m.submission.mockResolvedValue({ taskId: "task", attachments: [{ id: "a" }, { id: "b" }] }); m.update.mockImplementation((args) => args); m.transaction.mockResolvedValue([]); });
  it("stores every attachment position", async () => { const response = await request(["b", "a"]); expect(response.status).toBe(200); expect(m.update.mock.calls.map(([args]) => args)).toEqual([{ where: { id: "b", submissionId: "work" }, data: { sortOrder: 0 } }, { where: { id: "a", submissionId: "work" }, data: { sortOrder: 1 } }]); expect(m.transaction).toHaveBeenCalledOnce(); });
  it.each([["a"], ["a", "a"], ["a", "foreign"]])("rejects incomplete, duplicate, or foreign order %j", async (...ids) => { expect((await request(ids)).status).toBe(400); expect(m.transaction).not.toHaveBeenCalled(); });
  it("rejects a user who cannot manage the task", async () => { m.manage.mockResolvedValue(false); expect((await request(["a", "b"])).status).toBe(403); expect(m.transaction).not.toHaveBeenCalled(); });
});
