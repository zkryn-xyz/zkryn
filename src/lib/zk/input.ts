/* Shape checks for proof JSON sent to the server routes. Only proofs and public signals: never an amount. */

const FIELD_Q = 21888242871839275222246405745257275088696311157297823662689037894645226208583n;
const DEC = /^[0-9]{1,78}$/;

const big = (v: unknown): bigint | null => (typeof v === "string" && DEC.test(v) ? BigInt(v) : null);

export type ProofBody = { a: [bigint, bigint]; b: [[bigint, bigint], [bigint, bigint]]; c: [bigint, bigint]; signals: bigint[] };

/** Accepts { a: [x,y], b: [[x1,x0],[y1,y0]], c: [x,y], signals: [8 decimals] } with every value a decimal string. */
export function parseProofBody(raw: unknown): ProofBody | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const keys = Object.keys(o).sort().join(",");
  if (keys !== "a,b,c,signals") return null;
  const pair = (v: unknown): [bigint, bigint] | null => {
    if (!Array.isArray(v) || v.length !== 2) return null;
    const x = big(v[0]);
    const y = big(v[1]);
    return x !== null && y !== null && x < FIELD_Q && y < FIELD_Q ? [x, y] : null;
  };
  const a = pair(o.a);
  const c = pair(o.c);
  const b0 = Array.isArray(o.b) && o.b.length === 2 ? pair(o.b[0]) : null;
  const b1 = Array.isArray(o.b) && o.b.length === 2 ? pair(o.b[1]) : null;
  if (!a || !c || !b0 || !b1) return null;
  if (!Array.isArray(o.signals) || o.signals.length !== 8) return null;
  const signals = o.signals.map(big);
  if (signals.some((s) => s === null || s >= 1n << 256n)) return null;
  return { a, b: [b0, b1], c, signals: signals as bigint[] };
}
