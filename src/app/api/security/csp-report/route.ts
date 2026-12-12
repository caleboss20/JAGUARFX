/**
 * POST /api/security/csp-report: browsers send a short report here when the
 * content security policy blocks something on a Jaguar page
 * (src/config/security-headers.ts, `report-uri`). Reports become security
 * events (logged; many at once alert the founder). Browser extensions' own
 * code is ignored as noise.
 *
 * The report is outside data: only a few known fields are read, each cut
 * short, and nothing from it is ever shown on a page. Rate limited, so it
 * can't be used to flood the logs.
 */
import { overLimit, securityEvent } from "@/features/security/security-events";
import { cspNoise } from "@/features/security/security-alerts";
import { createRateLimit } from "@/lib/rate-limit";

/** A page with a real problem reports a few times; 30 a minute per address is plenty. */
const allow = createRateLimit(30, 60_000);
/** Reports are small; anything bigger is ignored (16 KB). */
const MAX_REPORT_BYTES = 16_000;

const field = (o: Record<string, unknown>, ...names: string[]) => {
  for (const n of names) if (typeof o[n] === "string") return (o[n] as string).slice(0, 200);
  return "";
};

export async function POST(request: Request) {
  const limited = overLimit(request, allow, "csp-report", 60);
  if (limited) return limited;
  const text = await request.text().catch(() => "");
  if (!text || text.length > MAX_REPORT_BYTES) return new Response(null, { status: 204 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 204 });
  }
  // Old format: { "csp-report": {...} }; new Reporting API: [{ body: {...} }].
  const raw =
    (body as { "csp-report"?: unknown })?.["csp-report"] ??
    (Array.isArray(body) ? (body[0] as { body?: unknown })?.body : undefined);
  if (!raw || typeof raw !== "object") return new Response(null, { status: 204 });
  const r = raw as Record<string, unknown>;
  const blocked = field(r, "blocked-uri", "blockedURL");
  const source = field(r, "source-file", "sourceFile");
  const directive = field(r, "violated-directive", "effectiveDirective", "effective-directive");
  if (!cspNoise(blocked, source))
    await securityEvent("csp", { route: "csp-report", note: `${directive} blocked ${blocked}` });
  return new Response(null, { status: 204 });
}
