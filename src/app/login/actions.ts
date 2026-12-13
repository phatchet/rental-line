"use server";
import { timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { createAdminSession } from "@/lib/server/auth";

export async function login(_prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const given = Buffer.from(String(form.get("password") ?? ""));
  const expected = Buffer.from(process.env.ADMIN_PASSWORD ?? "");
  if (!expected.length || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { error: "รหัสผ่านไม่ถูกต้อง" };
  }
  await createAdminSession();
  redirect("/admin");
}
