import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { bookView } from "@/lib/server/book";
import { fail, ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/* GET /api/rules: every rule and seal from ZkrynGateBook's events (whole history, gaps reported). Seals carry no amount. */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "rules", 30, 600))) return tooMany();
  try {
    return ok(await bookView(), 15);
  } catch (e) {
    return fail(e);
  }
}
