"use client";
import { useEffect, useState } from "react";
import { useLiff } from "./use-liff";

export type Lease = {
  id: string;
  unit: string;
  floor: string | null;
  property: string;
  address: string | null;
  monthly_rent: number;
  deposit: number;
  start_date: string;
  end_date: string | null;
  status: string;
};

export type Invoice = {
  id: string;
  period: string;
  issue_date: string;
  due_date: string;
  status: string;
  unit: string;
  total: number;
  late_fee: number;
  paid_amount: number;
  paid_at: string | null;
  outstanding: number;
  items: { description: string; amount: number }[];
  payments: { method: string; amount: number; at: string }[];
};

export type TenantData =
  | { registered: false }
  | { registered: true; name: string | null; phone: string | null; leases: Lease[]; invoices: Invoice[] };

type State = { status: "loading"; message: string } | { status: "error"; message: string } | { status: "ready"; data: TenantData };

/** ล็อกอิน LINE ผ่าน LIFF แล้วโหลดข้อมูลของผู้เช่าเอง (สัญญา เงินประกัน บิล) */
export function useTenant(): State {
  const liff = useLiff();
  const [state, setState] = useState<State>({ status: "loading", message: "กำลังเชื่อมต่อ LINE…" });

  useEffect(() => {
    if (!liff.ready) return;
    fetch("/api/liff/me", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: liff.idToken }),
    })
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error ?? `โหลดข้อมูลไม่สำเร็จ (${r.status})`);
        setState({ status: "ready", data: json });
      })
      .catch((e) => setState({ status: "error", message: String(e?.message ?? e) }));
  }, [liff]);

  if (!liff.ready) return liff.error ? { status: "error", message: liff.error } : { status: "loading", message: "กำลังเชื่อมต่อ LINE…" };
  if (state.status === "loading") return { status: "loading", message: "กำลังโหลดข้อมูล…" };
  return state;
}

export const baht = (n: number) => `${n.toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} บาท`;

const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** '2026-12-05' → '5 ธ.ค. 2569' */
export function thaiDate(iso: string | null): string {
  if (!iso) return "-";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y + 543}`;
}

/** '2026-12' → 'ธ.ค. 2569' */
export function thaiMonth(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y + 543}`;
}

export const STATUS: Record<string, string> = { unpaid: "รอชำระ", partial: "ชำระบางส่วน", paid: "ชำระแล้ว" };
export const METHOD: Record<string, string> = { promptpay: "โอน PromptPay", cash: "เงินสด", transfer: "โอนเงิน" };
