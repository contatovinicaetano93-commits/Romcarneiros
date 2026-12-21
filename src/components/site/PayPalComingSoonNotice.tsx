import { paypalComingSoonNotice } from "@/lib/constants";

export function PayPalComingSoonNotice({ tone = "light" }: { tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  return (
    <p
      className={
        dark
          ? "rounded-2xl border border-foam/25 bg-foam/10 px-4 py-3 text-sm leading-relaxed text-foam"
          : "rounded-2xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm leading-relaxed text-ink"
      }
    >
      {paypalComingSoonNotice()}
    </p>
  );
}
