"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { Aviso } from "./aviso";

type ApiDoTurnstile = {
  render: (
    elemento: HTMLElement,
    opcoes: {
      sitekey: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
      language: string;
    },
  ) => string;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: ApiDoTurnstile;
  }
}

const ENDERECO = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** Verificação anti-robô. Entrega o token por `aoMudar`; `null` quando expira ou falha. */
export function Turnstile({ aoMudar }: { aoMudar: (token: string | null) => void }) {
  const chave = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const lugar = useRef<HTMLDivElement>(null);
  const [pronto, setPronto] = useState(
    () => typeof window !== "undefined" && Boolean(window.turnstile),
  );
  const aoMudarRef = useRef(aoMudar);
  useEffect(() => {
    aoMudarRef.current = aoMudar;
  });

  useEffect(() => {
    if (!pronto || !chave || !lugar.current || !window.turnstile) return;
    const id = window.turnstile.render(lugar.current, {
      sitekey: chave,
      callback: (token) => aoMudarRef.current(token),
      "expired-callback": () => aoMudarRef.current(null),
      "error-callback": () => aoMudarRef.current(null),
      language: "pt-br",
    });
    return () => window.turnstile?.remove(id);
  }, [pronto, chave]);

  if (!chave) {
    return (
      <Aviso tom="atencao">A verificação anti-robô não está configurada neste ambiente.</Aviso>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <Script src={ENDERECO} strategy="afterInteractive" onReady={() => setPronto(true)} />
      <div ref={lugar} />
    </div>
  );
}
