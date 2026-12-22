'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Flame,
  Hand,
  ShieldCheck,
  Sparkles,
  Users,
  UserRound,
  WifiOff,
} from 'lucide-react';
import {
  BOT_DIFFICULTIES,
  BOT_PROFILES,
  createCard,
  type BotDifficulty,
  type PlayerCountMode,
  type PlayStyleMode,
} from '@/lib/game-engine';
import { ensureAnonymousSession } from '@/lib/supabase/client';
import { SpanishCard } from '@/components/cards/SpanishCard';

const NICKNAME_STORAGE_KEY = 'caida_nickname_v1';

const HERO_CARDS = [
  createCard('oros', 1),
  createCard('copas', 11),
  createCard('espadas', 12),
] as const;

export function HomeClient() {
  const router = useRouter();
  const [nickname, setNickname] = useState('');
  const [mode, setMode] = useState<PlayerCountMode>('2p');
  const [playStyle, setPlayStyle] = useState<PlayStyleMode>('automatic');
  const [joinCode, setJoinCode] = useState('');
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [busyAction, setBusyAction] = useState<'create' | 'join' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(NICKNAME_STORAGE_KEY);
      if (saved) setNickname(saved);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  function persistNickname(name: string) {
    try {
      window.localStorage.setItem(NICKNAME_STORAGE_KEY, name);
    } catch {
      // Ignore storage access errors
    }
  }

  async function handleCreateRoom(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = nickname.trim();
    if (!cleanName) {
      setErrorMsg('Escribe tu apodo para sentarte en la mesa.');
      return;
    }

    setErrorMsg(null);
    setBusyAction('create');
    try {
      persistNickname(cleanName);
      await ensureAnonymousSession(cleanName);

      const res = await fetch('/api/rooms/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nickname: cleanName,
          mode,
          settings: {
            playStyle,
            enableMariquera: playStyle === 'manual',
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'No se pudo crear la sala.');
      }
      router.push(`/sala/${data.room.code}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error creando la sala.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleJoinRoom(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = nickname.trim();
    const cleanCode = joinCode.trim().toUpperCase();
    if (!cleanName) {
      setErrorMsg('Escribe tu apodo antes de entrar a una mesa.');
      return;
    }
    if (cleanCode.length < 4) {
      setErrorMsg('Ingresa un código de sala válido (ej. CAIDA7).');
      return;
    }

    setErrorMsg(null);
    setBusyAction('join');
    try {
      persistNickname(cleanName);
      await ensureAnonymousSession(cleanName);

      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: cleanCode,
          nickname: cleanName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'No se pudo entrar a la sala.');
      }
      router.push(`/sala/${data.room.code}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error uniéndose a la sala.'
      );
    } finally {
      setBusyAction(null);
    }
  }

  function handlePlayAgainstBots() {
    const cleanName = nickname.trim() || 'Jugador';
    persistNickname(cleanName);
    const params = new URLSearchParams({
      difficulty: botDifficulty,
      mode,
      style: playStyle,
      nickname: cleanName,
    });
    router.push(`/solo?${params.toString()}`);
  }

  return (
    <main className="tapete-surface relative min-h-screen overflow-hidden px-4 py-8 sm:py-12 flex flex-col items-center justify-center">
      {/* Marco sutil de mesa */}
      <div className="pointer-events-none absolute inset-3 sm:inset-6 rounded-3xl border border-amber-400/15" />

      <div className="relative z-10 w-full max-w-2xl space-y-7">
        {/* Encabezado con abanico de Registro (1, 11, 12) */}
        <header className="flex flex-col items-center text-center">
          <div className="mb-5 flex items-end justify-center -space-x-5">
            {HERO_CARDS.map((card, i) => (
              <motion.div
                key={card.id}
                initial={{ opacity: 0, y: 20, rotate: (i - 1) * 14 }}
                animate={{ opacity: 1, y: i === 1 ? -8 : 0, rotate: (i - 1) * 10 }}
                transition={{ delay: i * 0.08, type: 'spring', stiffness: 260, damping: 22 }}
              >
                <SpanishCard card={card} size="sm" />
              </motion.div>
            ))}
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-semibold tracking-wider text-amber-300 uppercase">
            Baraja Española · 40 Cartas · 24 Puntos
          </span>

          <h1 className="mt-3 font-display text-4xl sm:text-5xl font-black tracking-tight text-amber-50">
            Caída Venezolana
          </h1>
          <p className="mt-2 max-w-md text-sm sm:text-base text-emerald-100/80">
            Partidas en tiempo real con amigos. Elige entre juego ágil automático o la mesa tradicional de piedras y palitos.
          </p>
        </header>

        {/* Tarjeta principal */}
        <section className="mahogany-frame rounded-3xl border border-amber-400/25 bg-[#122D21]/90 p-5 sm:p-7 backdrop-blur-md space-y-6">
          {!isOnline ? (
            <div className="flex items-center gap-2.5 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-xs font-bold text-amber-200">
              <WifiOff className="h-4 w-4 shrink-0 text-amber-300" />
              <span>
                Modo sin internet: puedes jugar contra los Bots normalmente. Las salas online se habilitarán al recuperar conexión.
              </span>
            </div>
          ) : null}
          {/* Apodo */}
          <div>
            <label
              htmlFor="nickname"
              className="block text-xs font-bold uppercase tracking-wider text-amber-300/90"
            >
              Tu apodo en la mesa
            </label>
            <input
              id="nickname"
              type="text"
              maxLength={24}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Ej. El Catire, Chamo99..."
              className="mt-2 w-full rounded-xl border border-amber-400/25 bg-[#082016] px-4 py-3 text-base font-medium text-amber-50 placeholder:text-emerald-200/35 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
            />
          </div>

          {/* Selector de Estilo de Juego */}
          <div>
            <span className="block text-xs font-bold uppercase tracking-wider text-amber-300/90">
              Estilo de partida
            </span>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPlayStyle('automatic')}
                className={`rounded-2xl border p-4 text-left transition ${
                  playStyle === 'automatic'
                    ? 'border-amber-400 bg-amber-400/15 ring-1 ring-amber-400/50'
                    : 'border-emerald-200/15 bg-[#0A251A]/70 hover:border-amber-400/40'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-amber-100">
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  Modo Dinámico
                </div>
                <p className="mt-1 text-xs leading-relaxed text-emerald-100/75">
                  Cantos asistidos al inicio de cada reparto, recogida de escaleras y puntaje automáticos con caídas a color.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setPlayStyle('manual')}
                className={`rounded-2xl border p-4 text-left transition ${
                  playStyle === 'manual'
                    ? 'border-amber-400 bg-amber-400/15 ring-1 ring-amber-400/50'
                    : 'border-emerald-200/15 bg-[#0A251A]/70 hover:border-amber-400/40'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-amber-100">
                  <Hand className="h-4 w-4 text-rose-300" />
                  Modo Tradicional
                </div>
                <p className="mt-1 text-xs leading-relaxed text-emerald-100/75">
                  Piedras y palitos manuales, cantos a ciegas, Mariquera mata-partida, reclamo de Mal dan y robo de cartas olvidadas.
                </p>
              </button>
            </div>
          </div>

          {/* Jugadores + Botón Crear */}
          <form onSubmit={handleCreateRoom} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMode('2p')}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-bold transition ${
                  mode === '2p'
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-emerald-200/15 bg-[#0A251A]/70 text-emerald-100/70 hover:border-emerald-400/40'
                }`}
              >
                <UserRound className="h-4 w-4" />
                Mano a mano (2)
              </button>
              <button
                type="button"
                onClick={() => setMode('4p')}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-bold transition ${
                  mode === '4p'
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-emerald-200/15 bg-[#0A251A]/70 text-emerald-100/70 hover:border-emerald-400/40'
                }`}
              >
                <Users className="h-4 w-4" />
                Parejas (4)
              </button>
            </div>

            <button
              type="submit"
              disabled={busyAction !== null || !isOnline}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 px-5 py-3.5 text-base font-extrabold text-[#1E1305] shadow-lg shadow-amber-500/25 transition hover:brightness-105 active:scale-[0.99] disabled:opacity-45 cursor-pointer"
            >
              <Flame className="h-5 w-5" />
              {!isOnline
                ? 'Mesa online (requiere internet)'
                : busyAction === 'create'
                  ? 'Armando mesa...'
                  : 'Crear mesa online'}
            </button>
          </form>

          {/* Jugar contra Bots (4 niveles venezolanos) */}
          <div className="rounded-2xl border border-emerald-400/25 bg-[#0A2218]/80 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                <Bot className="h-4 w-4" />
                Jugar contra Bots
              </span>
              <span className="text-[11px] text-emerald-200/65">
                Partida instantánea
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {BOT_DIFFICULTIES.map((diff) => {
                const profile = BOT_PROFILES[diff];
                const selected = botDifficulty === diff;
                return (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setBotDifficulty(diff)}
                    className={`rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                      selected
                        ? 'border-amber-400 bg-amber-400/15 ring-1 ring-amber-400/50'
                        : 'border-emerald-200/15 bg-black/25 hover:border-amber-400/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold text-amber-50 truncate">
                        {profile.name}
                      </span>
                      <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black uppercase text-amber-300">
                        {profile.badge}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handlePlayAgainstBots}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/20 py-2.5 text-sm font-extrabold text-emerald-100 hover:bg-emerald-500/30 cursor-pointer"
            >
              <Bot className="h-4 w-4" />
              Retar a {BOT_PROFILES[botDifficulty].name} ({mode === '2p' ? '1 vs 1' : '2 vs 2'})
            </button>
          </div>

          {/* Separador */}
          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-amber-400/15" />
            <span className="mx-3 shrink text-xs font-semibold uppercase tracking-widest text-emerald-200/50">
              o únete con código
            </span>
            <div className="flex-grow border-t border-amber-400/15" />
          </div>

          {/* Unirse por código */}
          <form onSubmit={handleJoinRoom} className="flex gap-2.5">
            <input
              type="text"
              maxLength={8}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="CÓDIGO (EJ. CAIDA7)"
              className="flex-1 rounded-xl border border-amber-400/25 bg-[#082016] px-4 py-3 font-mono text-sm font-bold tracking-widest text-amber-100 uppercase placeholder:font-sans placeholder:tracking-normal placeholder:text-emerald-200/35 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busyAction !== null || !isOnline}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-5 py-3 text-sm font-bold text-amber-200 transition hover:bg-amber-400/25 disabled:opacity-45 cursor-pointer"
            >
              {busyAction === 'join' ? '...' : 'Entrar'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {errorMsg ? (
            <p className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-2.5 text-sm font-medium text-rose-200">
              {errorMsg}
            </p>
          ) : null}
        </section>

        {/* Pie legal y cumplimiento Google Play */}
        <footer className="flex flex-col items-center gap-2 text-center text-xs text-emerald-200/65">
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/reglas"
              className="inline-flex items-center gap-1 hover:text-amber-300 transition"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Reglas del juego
            </Link>
            <Link
              href="/privacidad"
              className="inline-flex items-center gap-1 hover:text-amber-300 transition"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Política de privacidad
            </Link>
            <Link href="/terminos" className="hover:text-amber-300 transition">
              Términos de uso
            </Link>
          </div>
          <p className="text-[11px] text-emerald-200/45">
            Juego tradicional gratuito de entretenimiento · Sin apuestas ni dinero real.
          </p>
        </footer>
      </div>
    </main>
  );
}
