"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authenticateDono, DONO_COOKIE, donoSessionValue } from "@/lib/dono-auth";
import { allowLoginAttempt, ipFromServerHeaders } from "@/lib/rate-limit";

export async function signInDono(formData: FormData) {
  const login = String(formData.get("login") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!(await allowLoginAttempt(await ipFromServerHeaders()))) {
    redirect("/dono/login?erro=limite");
  }
  const user = authenticateDono(login, password);

  if (!user) {
    redirect("/dono/login?erro=1");
  }

  const jar = await cookies();
  jar.set(DONO_COOKIE, donoSessionValue(user), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });

  redirect("/dono");
}

export async function signOutDono() {
  const jar = await cookies();
  jar.delete(DONO_COOKIE);
  redirect("/dono/login");
}
