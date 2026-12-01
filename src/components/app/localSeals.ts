"use client";

import { storageKey } from "@/config/storage";

/* Verification codes made in this browser (they hold a proof, public signals and a binding signature, never an amount). */
export type LocalSeal = { code: string; ruleId: string; label: string; threshold: string; recordTime: number; account: string; madeAt: number };

const KEY = storageKey("seals");

export function readLocalSeals(): LocalSeal[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as LocalSeal[];
    return Array.isArray(v) ? v.slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function saveLocalSeal(s: LocalSeal) {
  try {
    const all = [s, ...readLocalSeals().filter((x) => x.code !== s.code)].slice(0, 20);
    localStorage.setItem(KEY, JSON.stringify(all));
    window.dispatchEvent(new Event("zk-seals"));
  } catch {
    // storage unavailable: the link still works
  }
}
