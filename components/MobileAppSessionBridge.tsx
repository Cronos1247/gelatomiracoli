"use client";

import { useEffect } from "react";
import type { Session } from "@supabase/supabase-js";

type MobileAppSessionBridgeProps = {
  session: Session;
  supabaseUrl: string;
  targetPath?: string;
};

function getSupabaseStorageKey(supabaseUrl: string) {
  const host = new URL(supabaseUrl).hostname;
  const projectRef = host.split(".")[0];

  return `sb-${projectRef}-auth-token`;
}

export function MobileAppSessionBridge({
  session,
  supabaseUrl,
  targetPath = "/mobile-app/index.html",
}: MobileAppSessionBridgeProps) {
  useEffect(() => {
    const storageKey = getSupabaseStorageKey(supabaseUrl);

    window.localStorage.setItem(storageKey, JSON.stringify(session));
    window.location.replace(targetPath);
  }, [session, supabaseUrl, targetPath]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-black px-6 text-center text-white">
      <div className="max-w-sm rounded-3xl border border-white/10 bg-white/[0.04] p-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.32em] text-[#D6B84C]">
          Gelato Miracoli
        </p>
        <h1 className="mt-4 text-2xl font-semibold">Opening the App</h1>
        <p className="mt-3 text-sm leading-6 text-white/55">
          Preparing your session for the shared mobile and web app.
        </p>
      </div>
    </main>
  );
}
