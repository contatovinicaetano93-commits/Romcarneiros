"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

type PixQrCodeProps = {
  payload: string;
};

/**
 * Gera QR do PIX (EMV) no cliente — sem depender de API externa.
 */
export function PixQrCode({ payload }: PixQrCodeProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    setDataUrl(null);

    async function build() {
      try {
        const url = await QRCode.toDataURL(payload, {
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
  }, [payload]);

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
