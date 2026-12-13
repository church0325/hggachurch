"use server";
import { redirect } from "next/navigation";
import { changePin } from "../../../src/lib/auth/login";
import { getCurrentUser } from "../../../src/lib/auth/session";

export type FormState = { error?: string } | undefined;

export async function change(_: FormState, form: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  const err = await changePin(user.id, String(form.get("current") ?? ""), String(form.get("next") ?? ""), String(form.get("confirm") ?? ""));
  if (err) return { error: err };
  redirect("/admin");
}
