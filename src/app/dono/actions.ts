"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { credentialsMatch, DONO_COOKIE, donoSessionToken } from "@/lib/dono-auth";

export async function signInDono(formData: FormData) {
  const login = String(formData.get("login") ?? "");
  const password = String(formData.get("password") ?? "");
  const token = donoSessionToken();

  if (!token || !credentialsMatch(login, password)) {
    redirect(token ? "/dono/login?erro=1" : "/dono/login?erro=config");
  }

  const jar = await cookies();
  jar.set(DONO_COOKIE, token, {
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
