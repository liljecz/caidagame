# 🃏 Caída Venezolana Online

Aplicación web multijugador en tiempo real del tradicional juego de cartas venezolano **La Caída**, construida con **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Framer Motion** y **Supabase** (PostgreSQL con RLS estricto, Anonymous Auth y Realtime).

---

## ✨ Modos de Juego

| Característica | ⚡ Modo Dinámico (Automático) | 🪨 Modo Tradicional ("Vida Real") |
| :--- | :--- | :--- |
| **Ritmo de partida** | Rápido y fluido; el motor asiste cantos, recoge escaleras y suma el puntaje al instante. | Simulación fiel de una mesa venezolana entre jugadores habilidosos. |
| **Cantos de mano** | Se anuncian obligatoriamente al inicio de cada reparto de 3 cartas sin revelar el número exacto hasta cerrar el reparto (para quienes cuentan cartas). | **Cantos a ciegas:** declaras verbalmente tu canto (`Ronda`, `Patrulla`, `Vigía`, `Registro`, `¡Mariquera!`). Si mientes o te superan, no sumas. |
| **Caídas a color** | Animaciones y sonidos dinámicos según el valor: Esmeralda (`1-7`), Cian (`10`), Violeta (`11`), Dorado (`12`) y Fuego Tricolor (`>= 5 pts` / Corrida / Limpia). | Igual de vistoso, pero tú cobras tus puntos en mesa. |
| **Piedras y Palitos** | Marcador automático. | Bandeja de **Malas y Buenas** (`12 + 12`): debes tomar manualmente tus piedras (`1 pt`) y palitos (`5 pts`) antes de que expiren. |
| **Picardía en mesa** | Recogida automática de escalera (`7 → 10`). | Si recoges pero olvidas cartas de la escalera, los rivales pueden **robártelas de la mesa**. También puedes cantar **¡Mal dan!** en el echado. |

---

## 🛠️ Stack Tecnológico

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript estricto, Tailwind CSS v4, Framer Motion, Lucide React.
- **Cartas y Audio:** Baraja española de 40 cartas vectoriales en SVG (`oros`, `copas`, `espadas`, `bastos`) y efectos sonoros sintetizados con Web Audio API.
- **Backend & Realtime:** Supabase PostgreSQL + Row Level Security (`match_secrets` inaccesible desde el cliente, `player_hands` privado por `auth.uid()`), Anonymous Auth, Presence, Postgres Changes y Broadcast.
- **Testing:** Vitest (`src/lib/game-engine` y `src/lib/supabase`).

---

## 🚀 Instalación y Configuración Local

### 1. Clonar e instalar dependencias
```bash
git clone https://github.com/TU_USUARIO/caida-venezolana.git
cd caida-venezolana
npm install
```

### 2. Configurar Supabase
1. Crea un proyecto gratuito en [supabase.com](https://supabase.com).
2. Ve al **SQL Editor**, pega y ejecuta el contenido de [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql).
3. Ve a **Authentication → Providers** y activa **Anonymous Sign-Ins** (para entrar con solo un apodo).
4. Copia `.env.example` a `.env.local` y pega tus credenciales desde **Project Settings → API Keys**:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
   SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
   ```

### 3. Ejecutar en desarrollo
```bash
npm run dev
```
Abre [http://localhost:3000](http://localhost:3000). Para probar una partida de 2 jugadores tú solo, abre una pestaña normal y una **ventana incógnito**, crea la mesa en una y únete con el enlace o código en la otra.

---

## 🧪 Scripts Disponibles

```bash
npm test          # Ejecuta la suite de pruebas unitarias en Vitest
npm run typecheck # Verifica tipado estricto con tsc --noEmit
npm run build     # Genera el build optimizado de producción
```

---

## ☁️ Despliegue en Vercel

1. Sube este repositorio a GitHub.
2. Importa el proyecto en [vercel.com](https://vercel.com).
3. Agrega las 3 variables de entorno (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY`) en **Settings → Environment Variables**.
4. ¡Despliega y comparte el enlace de tu mesa por WhatsApp!
