'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { BookOpen, Search, Trophy, Users, WifiOff } from 'lucide-react';
import {
  BOT_DIFFICULTIES,
  BOT_PROFILES,
  createCard,
  type BotDifficulty,
  type PlayerCountMode,
  type PlayStyleMode,
  type SeatIndex,
} from '@/lib/game-engine';
import { ensureAnonymousSession } from '@/lib/supabase/client';
import { SpanishCard } from '@/components/cards/SpanishCard';
import {
  FullscreenButton,
  tryEnterFullscreen,
} from '@/components/ui/FullscreenButton';
import { LeaderboardModal } from '@/components/home/LeaderboardModal';
import { GlobalSalonModal } from '@/components/home/GlobalSalonModal';

const NICKNAME_STORAGE_KEY = 'caida_nickname_v1';

const HERO_CARDS = [
  createCard('oros', 1),
  createCard('copas', 11),
  createCard('espadas', 12),
] as const;

const BOT_TRAIT: Record<
  BotDifficulty,
  { readonly note: string; readonly seat: SeatIndex }
> = {
  easy: { note: 'Cobra caídas claras y cuida sus puntos', seat: 1 },
  medium: { note: 'Protege figuras, arma escaleras y vigila limpias', seat: 2 },
  hard: { note: 'Cuenta las cartas vistas y defiende cada caída', seat: 0 },
  ultra: { note: 'Memoria total de las 40 cartas y lectura de cantos', seat: 3 },
};

export function HomeClient() {
  const router = useRouter();
  const [tab, setTab] = useState<'online' | 'bots'>('online');
  const [nickname, setNickname] = useState('');
  const [mode, setMode] = useState<PlayerCountMode>('2p');
  const [playStyle, setPlayStyle] = useState<PlayStyleMode>('automatic');
  const [joinCode, setJoinCode] = useState('');
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [busyAction, setBusyAction] = useState<
    'matchmaking' | 'create' | 'join' | null
  >(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showSalon, setShowSalon] = useState(false);

  useEffect(() => {
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    setIsOnline(online);
    if (!online) setTab('bots');

    const goOnline = () => setIsOnline(true);
    const goOffline = () => {
      setIsOnline(false);
      setTab('bots');
    };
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

  function requireValidNickname(fallbackMessage: string): boolean {
    const clean = nickname.trim();
    if (!clean) {
      setErrorMsg(fallbackMessage);
      return false;
    }
    persistNickname(clean);
    return true;
  }

  async function handleFindOnlineMatch() {
    const cleanName = nickname.trim();
    if (!cleanName) {
      setErrorMsg('Escribe tu apodo antes de buscar partida online.');
      return;
    }

    void tryEnterFullscreen();
    setErrorMsg(null);
    setBusyAction('matchmaking');
    try {
      persistNickname(cleanName);
      await ensureAnonymousSession(cleanName);

      const res = await fetch('/api/matchmaking/find', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nickname: cleanName,
          mode,
          playStyle,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'No se pudo buscar partida.');
      }
      router.push(`/sala/${data.room.code}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error buscando partida online.'
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCreatePrivateRoom() {
    const cleanName = nickname.trim();
    if (!cleanName) {
      setErrorMsg('Escribe tu apodo antes de abrir una mesa.');
      return;
    }

    void tryEnterFullscreen();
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
          isPublic: false,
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
      setErrorMsg('Escribe tu apodo antes de entrar a la mesa.');
      return;
    }
    if (cleanCode.length < 4) {
      setErrorMsg('Escribe un código válido de 4 a 8 letras.');
      return;
    }

    void tryEnterFullscreen();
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
    void tryEnterFullscreen();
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
    <main className="tapete-surface min-h-screen px-4 py-6 sm:py-9 flex flex-col items-center justify-center">
      <div className="w-full max-w-md space-y-5">
        {/* Barra superior rápida: Tutorial, Puntajes y Pantalla completa */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/tutorial"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#254636] bg-[#0E2319] px-3 py-1.5 text-xs font-semibold text-[#DCE8E1] hover:bg-[#143023]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#D9A438]" />
            Cómo jugar
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLeaderboard(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#254636] bg-[#0E2319] px-3 py-1.5 text-xs font-semibold text-[#DCE8E1] hover:bg-[#143023] cursor-pointer"
            >
              <Trophy className="h-3.5 w-3.5 text-[#D9A438]" />
              Puntajes
            </button>
            <FullscreenButton />
          </div>
        </div>

        {/* Cabecera limpia con mano de Registro (1, 11, 12) */}
        <header className="flex flex-col items-center text-center">
          <div className="mb-3.5 flex items-end justify-center -space-x-4">
            {HERO_CARDS.map((card, i) => (
              <motion.div
                key={card.id}
                initial={{ opacity: 0, y: 14, rotate: (i - 1) * 11 }}
                animate={{ opacity: 1, y: i === 1 ? -6 : 0, rotate: (i - 1) * 9 }}
                transition={{
                  delay: i * 0.06,
                  type: 'spring',
                  stiffness: 280,
                  damping: 24,
                }}
              >
                <SpanishCard card={card} size="xs" />
              </motion.div>
            ))}
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F7F1E3]">
            Caída Venezolana
          </h1>
          <p className="mt-1 text-sm text-[#B7CEC1]">
            Baraja española de 40 cartas a 24 tantos
          </p>
        </header>

        {/* Panel único de partida */}
        <section className="mahogany-frame rounded-2xl border border-[#254636] bg-[#0E2319] p-5 space-y-4">
          {!isOnline ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-[#6E5623] bg-[#241D0E] px-3.5 py-2.5 text-xs text-[#F3D999]">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>Sin internet. Puedes jugar contra bots o abrir el tutorial.</span>
            </div>
          ) : null}

          {/* Selector principal: En línea vs Contra bots */}
          <div
            role="tablist"
            aria-label="Tipo de partida"
            className="grid grid-cols-2 rounded-xl bg-[#081710] p-1 border border-[#1E3B2D]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'online'}
              onClick={() => {
                setErrorMsg(null);
                setTab('online');
              }}
              className={`min-h-11 rounded-lg text-sm font-semibold transition cursor-pointer ${
                tab === 'online'
                  ? 'bg-[#193C2B] text-[#F7F1E3] shadow-sm'
                  : 'text-[#92B0A0] hover:text-[#DCE8E1]'
              }`}
            >
              En línea
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'bots'}
              onClick={() => {
                setErrorMsg(null);
                setTab('bots');
              }}
              className={`min-h-11 rounded-lg text-sm font-semibold transition cursor-pointer ${
                tab === 'bots'
                  ? 'bg-[#193C2B] text-[#F7F1E3] shadow-sm'
                  : 'text-[#92B0A0] hover:text-[#DCE8E1]'
              }`}
            >
              Contra bots
            </button>
          </div>

          {/* Apodo */}
          <div>
            <label
              htmlFor="nickname"
              className="block text-xs font-medium text-[#B7CEC1]"
            >
              Tu apodo
            </label>
            <input
              id="nickname"
              type="text"
              maxLength={24}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Ej. El Catire"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[#274938] bg-[#081710] px-3.5 py-2.5 text-base text-[#F7F1E3] placeholder:text-[#5B7A69] focus:border-[#D9A438] focus:outline-none"
            />
          </div>

          {/* Configuración: Jugadores (2, 3 o 4) y Reglamento */}
          <div className="space-y-3">
            <div>
              <span className="block text-xs font-medium text-[#B7CEC1]">
                Jugadores en la mesa
              </span>
              <div className="mt-1.5 grid grid-cols-3 rounded-xl bg-[#081710] p-1 border border-[#1E3B2D]">
                <button
                  type="button"
                  onClick={() => setMode('2p')}
                  className={`min-h-10 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    mode === '2p'
                      ? 'bg-[#193C2B] text-[#F7F1E3]'
                      : 'text-[#8AA898]'
                  }`}
                >
                  1 vs 1
                </button>
                <button
                  type="button"
                  onClick={() => setMode('3p')}
                  className={`min-h-10 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    mode === '3p'
                      ? 'bg-[#193C2B] text-[#F7F1E3]'
                      : 'text-[#8AA898]'
                  }`}
                >
                  3 Jugadores
                </button>
                <button
                  type="button"
                  onClick={() => setMode('4p')}
                  className={`min-h-10 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    mode === '4p'
                      ? 'bg-[#193C2B] text-[#F7F1E3]'
                      : 'text-[#8AA898]'
                  }`}
                >
                  Parejas (4)
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#B7CEC1]">
                Reglamento
              </span>
              <div className="mt-1.5 grid grid-cols-2 rounded-xl bg-[#081710] p-1 border border-[#1E3B2D]">
                <button
                  type="button"
                  onClick={() => setPlayStyle('automatic')}
                  className={`min-h-10 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    playStyle === 'automatic'
                      ? 'bg-[#193C2B] text-[#F7F1E3]'
                      : 'text-[#8AA898]'
                  }`}
                >
                  Dinámico (Automático)
                </button>
                <button
                  type="button"
                  onClick={() => setPlayStyle('manual')}
                  className={`min-h-10 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    playStyle === 'manual'
                      ? 'bg-[#193C2B] text-[#F7F1E3]'
                      : 'text-[#8AA898]'
                  }`}
                >
                  Tradicional (Manual)
                </button>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#95B3A3]">
              {playStyle === 'automatic'
                ? 'Dinámico: cantos asistidos, recogida de escaleras y cuenta automática.'
                : 'Tradicional: cobro guiado de piedras y palitos, cantos a ciegas, Mariquera y robo en mesa.'}
            </p>
          </div>

          {/* Contenido según pestaña activa */}
          {tab === 'online' ? (
            <div className="space-y-3.5 pt-1">
              {/* Botón principal: Buscar partida online */}
              <button
                type="button"
                disabled={busyAction !== null || !isOnline}
                onClick={() => void handleFindOnlineMatch()}
                className="btn-brass min-h-12 w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold disabled:opacity-45 cursor-pointer"
              >
                <Search className="h-4 w-4" />
                {!isOnline
                  ? 'Requiere conexión a internet'
                  : busyAction === 'matchmaking'
                    ? 'Buscando rivales disponibles...'
                    : 'Buscar partida online'}
              </button>

              {/* Acciones secundarias: Salón Global y Crear mesa con código */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busyAction !== null || !isOnline}
                  onClick={() => {
                    setErrorMsg(null);
                    setShowSalon(true);
                  }}
                  className="min-h-11 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#355E49] bg-[#143023] px-3 py-2.5 text-xs font-semibold text-[#F7F1E3] hover:bg-[#1B3E2E] disabled:opacity-45 cursor-pointer"
                >
                  <Users className="h-4 w-4 text-[#D9A438]" />
                  Salón global
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null || !isOnline}
                  onClick={() => void handleCreatePrivateRoom()}
                  className="min-h-11 rounded-xl border border-[#355E49] bg-[#143023] px-3 py-2.5 text-xs font-semibold text-[#F7F1E3] hover:bg-[#1B3E2E] disabled:opacity-45 cursor-pointer"
                >
                  {busyAction === 'create'
                    ? 'Creando...'
                    : 'Mesa con código'}
                </button>
              </div>

              <div className="border-t border-[#1F3D2E] pt-3.5">
                <label
                  htmlFor="room-code"
                  className="block text-xs font-medium text-[#B7CEC1]"
                >
                  Entrar con código de invitación
                </label>
                <form onSubmit={handleJoinRoom} className="mt-1.5 flex gap-2">
                  <input
                    id="room-code"
                    type="text"
                    maxLength={8}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="CAIDA7"
                    className="min-h-11 flex-1 rounded-xl border border-[#274938] bg-[#081710] px-3.5 py-2.5 font-mono text-sm font-bold tracking-widest text-[#F7F1E3] uppercase placeholder:font-sans placeholder:tracking-normal placeholder:font-normal placeholder:text-[#5B7A69] focus:border-[#D9A438] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busyAction !== null || !isOnline}
                    className="min-h-11 rounded-xl border border-[#355E49] bg-[#163526] px-5 py-2.5 text-sm font-semibold text-[#F7F1E3] hover:bg-[#1D4431] disabled:opacity-45 cursor-pointer"
                  >
                    {busyAction === 'join' ? '...' : 'Entrar'}
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <div className="space-y-4 pt-1">
              <div className="space-y-2">
                <span className="block text-xs font-medium text-[#B7CEC1]">
                  Elige la dificultad del rival
                </span>
                <div className="space-y-1.5">
                  {BOT_DIFFICULTIES.map((diff) => {
                    const profile = BOT_PROFILES[diff];
                    const trait = BOT_TRAIT[diff];
                    const selected = botDifficulty === diff;

                    return (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setBotDifficulty(diff)}
                        className={`flex min-h-13 w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                          selected
                            ? 'border-[#D9A438] bg-[#173626]'
                            : 'border-[#1E3B2D] bg-[#0A1C13] hover:border-[#2E5743]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#F7F1E3]">
                            {profile.name}
                          </p>
                          <p className="text-xs text-[#8EAC9C]">{trait.note}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${
                            selected
                              ? 'bg-[#D9A438] text-[#191106]'
                              : 'bg-[#153022] text-[#A8C3B4]'
                          }`}
                        >
                          {profile.badge}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={handlePlayAgainstBots}
                className="btn-brass min-h-12 w-full rounded-xl px-5 py-3 text-sm font-bold cursor-pointer"
              >
                Empezar partida
              </button>
            </div>
          )}

          {errorMsg ? (
            <p className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-xs font-medium text-rose-200">
              {errorMsg}
            </p>
          ) : null}
        </section>

        {/* Pie sobrio */}
        <footer className="flex flex-col items-center gap-1.5 text-center text-xs text-[#89A898]">
          <nav className="flex flex-wrap items-center justify-center gap-3.5">
            <Link href="/tutorial" className="hover:text-[#F7F1E3] transition">
              Tutorial
            </Link>
            <span aria-hidden="true" className="text-[#365847]">·</span>
            <Link href="/reglas" className="hover:text-[#F7F1E3] transition">
              Reglas
            </Link>
            <span aria-hidden="true" className="text-[#365847]">·</span>
            <Link href="/privacidad" className="hover:text-[#F7F1E3] transition">
              Privacidad
            </Link>
            <span aria-hidden="true" className="text-[#365847]">·</span>
            <Link href="/terminos" className="hover:text-[#F7F1E3] transition">
              Términos
            </Link>
          </nav>
          <p className="text-[11px] text-[#668575]">
            Juego tradicional gratuito · Sin apuestas ni dinero real
          </p>
        </footer>
      </div>

      <LeaderboardModal
        open={showLeaderboard}
        onClose={() => setShowLeaderboard(false)}
        isOnline={isOnline}
      />

      <GlobalSalonModal
        open={showSalon}
        onClose={() => setShowSalon(false)}
        nickname={nickname}
        mode={mode}
        playStyle={playStyle}
        onRequireNickname={requireValidNickname}
      />
    </main>
  );
}
