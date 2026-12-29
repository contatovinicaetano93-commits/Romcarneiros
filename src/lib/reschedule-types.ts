export type ReschedulePricePreview = {
  date: string;
  dateLabel: string;
  currentTotalCents: number | null;
  nextTotalCents: number | null;
  paidCents: number;
  currentRemainingCents: number;
  nextRemainingCents: number;
  remainingDeltaCents: number;
  overpaidCents: number;
  priceChanged: boolean;
  blockedReason: string | null;
  summary: string;
};

export type RescheduleDayOption = {
  date: string;
  dateLabel: string;
  slots: string[];
  preview: ReschedulePricePreview;
};

export type RescheduleOptions = {
  reservationId: string;
  currentDate: string;
  currentDateLabel: string;
  currentStartTime: string;
  days: RescheduleDayOption[];
};

export function statusAllowsReschedule(status: string): boolean {
  return status === "pending_deposit" || status === "confirmed";
}
