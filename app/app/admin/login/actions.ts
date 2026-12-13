"use server";
import { redirect } from "next/navigation";
import { loginWithPin } from "../../../src/lib/auth/login";

export type FormState = { error?: string } | undefined;

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const r = await loginWithPin(String(form.get("pin") ?? "").trim());
  if (!r.ok) return { error: r.error };
  redirect(r.mustChangePin ? "/admin/change-pin" : "/admin");
}
