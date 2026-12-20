# 🃏 Caída Venezolana Online

Aplicación web multijugador en tiempo real (y modo práctica contra Bots) del tradicional juego de cartas venezolano **La Caída**, construida con **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Framer Motion** y **Supabase** (PostgreSQL con RLS estricto, Anonymous Auth y Realtime).

---

## ✨ Modos de Juego

| Característica | ⚡ Modo Dinámico (Automático) | 🪨 Modo Tradicional ("Vida Real") |
| :--- | :--- | :--- |
| **Ritmo de partida** | Rápido y fluido; el motor asiste cantos, recoge escaleras y suma el puntaje al instante. | Simulación fiel de una mesa venezolana entre jugadores habilidosos. |
| **Cantos de mano** | Declaración obligatoria al inicio de cada reparto de 3 cartas sin revelar el número exacto hasta cerrar el reparto (para quienes cuentan cartas). | **Cantos a ciegas:** declaras verbalmente tu canto (`Ronda`, `Patrulla`, `Vigía`, `Registro`, `¡Mariquera!`). Si mientes o te superan, no sumas. |
| **Caídas a color** | Animaciones, sacudida de mesa y sonidos dinámicos según el valor: Esmeralda (`1-7`), Cian (`10`), Violeta (`11`), Dorado (`12`) y Fuego Tricolor (`>= 5 pts` / Corrida / Limpia). | Igual de vistoso, pero tú cobras tus puntos en mesa. |
| **Piedras y Palitos** | Marcador automático. | Bandeja de **Malas y Buenas** (`12 + 12`): debes tomar manualmente tus piedras (`1 pt`) y palitos (`5 pts`) antes de que expiren. |
| **Picardía en mesa** | Recogida automática de escalera (`7 → 10`). | Si recoges pero olvidas cartas de la escalera, los rivales pueden **robártelas de la mesa**. También puedes cantar **¡Mal dan!** si no pega ninguna en el echado. |

---

## 🤖 Jugar contra Bots (`/solo`)

Puedes retar a la máquina en **1 vs 1** o **2 vs 2** (con compañero bot) en 4 niveles venezolanos:

1. **Sifrino (Fácil):** juega relajado, elige cartas casi al azar y en Modo Manual puede despistarse.
2. **Estudiante de la UNELLEZ (Medio):** busca caídas obvias y cartas altas (`12`, `11`, `10`).
3. **Tío Maracucho (Difícil):** cuenta mesa y cartas capturadas, castiga descuidos y evita regalar caídas.
4. **Gocho (Ultra Difícil):** contador implacable de cartas; deduce qué cartas quedan vivas y busca limpias y caídas corridas.

---

## 📱 App Móvil (Android APK e iOS)

El proyecto incluye configuración **PWA** lista (`manifest.webmanifest`, iconos tradicionales `192x192` / `512x512` / `apple-touch-icon` y Service Worker):

- **iPhone / iPad (iOS):** abre la web en Safari y selecciona **Compartir → Agregar a pantalla de inicio**.
- **Android (`.apk` con PWABuilder):**
  1. Genera el paquete Android en [pwabuilder.com](https://www.pwabuilder.com) usando la URL desplegada en Vercel.
  2. Coloca los archivos descargados dentro de `android-release/` (carpeta ignorada por Git para proteger `signing.keystore` y `signing-key-info.txt`).
  3. Copia `assetlinks.json` a `public/.well-known/assetlinks.json` y súbelo a Vercel para que el `.apk` abra a pantalla completa sin barra de navegador.

---

## 🛠️ Stack Tecnológico

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript estricto, Tailwind CSS v4, Framer Motion, Lucide React.
- **Cartas y Audio:** Baraja española tradicional de 40 cartas vectoriales en SVG (con las *pintas* de cada palo y figuras de Sota, Caballo y Rey) + efectos sonoros con Web Audio API.
- **Backend & Realtime:** Supabase PostgreSQL + Row Level Security (`match_secrets` inaccesible desde el cliente, `player_hands` privado por `auth.uid()`), Anonymous Auth, Presence, Postgres Changes y Broadcast + cierre automático tras 10 minutos de inactividad.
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
2. Ve al **SQL Editor**, pega y ejecuta [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql).
3. Ve a **Authentication → Providers** y activa **Anonymous Sign-Ins**.
4. Copia `.env.example` a `.env.local` y pega tus credenciales desde **Project Settings → API Keys**:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
   SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
   ```

### 3. Ejecutar en desarrollo y pruebas
```bash
npm run dev       # Servidor local en http://localhost:3000
npm test          # Ejecuta la suite de pruebas en Vitest
npm run typecheck # Verifica tipado estricto con tsc --noEmit
npm run build     # Genera el build optimizado de producción
```

---

## ☁️ Despliegue en Vercel

1. Sube el repositorio a GitHub.
2. Importa el proyecto en [vercel.com](https://vercel.com).
3. Agrega `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` en **Settings → Environment Variables**.
4. ¡Despliega y comparte el enlace de tu mesa por WhatsApp!
