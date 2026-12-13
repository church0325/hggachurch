"use server";
import { redirect } from "next/navigation";
import { endSession } from "../../src/lib/auth/session";

export async function logout() {
  await endSession();
  redirect("/"); // 로그아웃하면 홈(메인 페이지)으로 보낸다
}
