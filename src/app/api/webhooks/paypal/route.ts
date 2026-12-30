import { paypalDisabledResponse } from "@/lib/paypal-disabled";

export const dynamic = "force-dynamic";

export async function POST() {
  return paypalDisabledResponse();
}
