'use client';

import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { hasPublicSupabaseEnv } from '@/lib/supabase/env';

export function ClearLocalDataButton() {
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleClear() {
    setBusy(true);
    try {
      window.localStorage.removeItem('caida_nickname_v1');
      if (hasPublicSupabaseEnv()) {
        const supabase = createSupabaseBrowserClient();
        await supabase.auth.signOut();
      }
      setDone(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={busy || done}
      onClick={() => void handleClear()}
      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition cursor-pointer ${
        done
          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
          : 'bg-rose-600/80 text-white hover:bg-rose-600'
      }`}
    >
      {done ? (
        <>
          <Check className="h-4 w-4" />
          Datos locales y sesión eliminados
        </>
      ) : (
        <>
          <Trash2 className="h-4 w-4" />
          {busy ? 'Eliminando...' : 'Borrar mis datos locales y sesión'}
        </>
      )}
    </button>
  );
}
