"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

type PixQrCodeProps = {
  payload: string;
};

/** Payload EMV do PIX (BR Code) sempre começa com Payload Format Indicator 000201. */
export function isPixEmvPayload(payload: string): boolean {
  return payload.trim().startsWith("000201");
}

/**
 * Gera QR do PIX (EMV) no cliente — sem depender de API externa.
 */
export function PixQrCode({ payload }: PixQrCodeProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const normalized = payload.trim();
  const isEmv = isPixEmvPayload(normalized);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    setDataUrl(null);

    if (!isEmv) return;

    async function build() {
      try {
        const url = await QRCode.toDataURL(normalized, {
          errorCorrectionLevel: "M",
          margin: 2,
          width: 240,
          color: { dark: "#2c2a26", light: "#fffdf9" },
        });
        if (!cancelled) setDataUrl(url);
      } catch {
        if (!cancelled) setFailed(true);
      }
    }

    void build();
    return () => {
      cancelled = true;
    };
  }, [isEmv, normalized]);

  if (!isEmv) return null;

  if (failed) {
    return (
      <p className="text-xs text-ink/55">
        Não foi possível gerar o QR — use o código copia e cola abaixo.
      </p>
    );
  }

  if (!dataUrl) {
    return <p className="text-xs text-ink/45">Gerando QR Code…</p>;
  }

  return (
    <div className="flex flex-col items-center gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={dataUrl}
        alt="QR Code PIX"
        width={240}
        height={240}
        className="rounded-xl border border-ink/10 bg-foam"
      />
      <p className="text-xs text-ink/55">Abra o app do banco e escaneie o QR</p>
    </div>
  );
}
