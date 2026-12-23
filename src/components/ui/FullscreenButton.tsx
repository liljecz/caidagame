'use client';

import { useCallback, useEffect, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';

interface WebkitDocument extends Document {
  readonly webkitFullscreenElement?: Element | null;
  readonly webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitHTMLElement extends HTMLElement {
  readonly webkitRequestFullscreen?: () => Promise<void> | void;
}

export function isCurrentlyFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitDocument;
  return Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

/**
 * Intenta activar pantalla completa aprovechando un gesto directo del usuario.
 * Si el navegador o WebView no lo soporta (p. ej. iOS Safari), falla en silencio.
 */
export async function tryEnterFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  if (isCurrentlyFullscreen()) return;
  try {
    const el = document.documentElement as WebkitHTMLElement;
    if (typeof el.requestFullscreen === 'function') {
      await el.requestFullscreen();
    } else if (typeof el.webkitRequestFullscreen === 'function') {
      await el.webkitRequestFullscreen();
    }
  } catch {
    // Algunos navegadores móviles bloquean o no implementan Fullscreen API
  }
}

export async function toggleFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitDocument;
  try {
    if (isCurrentlyFullscreen()) {
      if (typeof doc.exitFullscreen === 'function') {
        await doc.exitFullscreen();
      } else if (typeof doc.webkitExitFullscreen === 'function') {
        await doc.webkitExitFullscreen();
      }
      return false;
    }
    await tryEnterFullscreen();
    return isCurrentlyFullscreen();
  } catch {
    return isCurrentlyFullscreen();
  }
}

export function FullscreenButton({
  showLabel = false,
  className = '',
}: {
  readonly showLabel?: boolean;
  readonly className?: string;
}) {
  const [active, setActive] = useState(false);
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const el = document.documentElement as WebkitHTMLElement;
    const canFullscreen =
      typeof el.requestFullscreen === 'function' ||
      typeof el.webkitRequestFullscreen === 'function';
    setSupported(canFullscreen);
    setActive(isCurrentlyFullscreen());

    const sync = () => setActive(isCurrentlyFullscreen());
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  const handleToggle = useCallback(async () => {
    const next = await toggleFullscreen();
    setActive(next);
  }, []);

  if (!supported) return null;

  return (
    <button
      type="button"
      onClick={() => void handleToggle()}
      title={active ? 'Salir de pantalla completa' : 'Pantalla completa'}
      aria-label={active ? 'Salir de pantalla completa' : 'Activar pantalla completa'}
      className={
        className ||
        'inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#2E5441] bg-[#091811] px-2.5 py-2 text-xs font-semibold text-[#DCE8E1] hover:bg-[#143023] cursor-pointer'
      }
    >
      {active ? (
        <Minimize2 className="h-4 w-4 text-[#D9A438]" />
      ) : (
        <Maximize2 className="h-4 w-4 text-[#D9A438]" />
      )}
      {showLabel ? (
        <span>{active ? 'Ventana' : 'Pantalla completa'}</span>
      ) : null}
    </button>
  );
}
