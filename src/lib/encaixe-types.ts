export type EncaixePaymentMode = "pix_whatsapp" | "rede_machine" | "pay_later";

export type EncaixeChargeView = {
  reservationId: string;
  customerName: string;
  customerPhone: string;
  date: string;
  startTime: string;
  serviceLabel: string;
  amountCents: number;
  mode: "pix" | "machine" | "paid" | "cancelled";
  paymentUrl: string | null;
  confirmed: boolean;
};
