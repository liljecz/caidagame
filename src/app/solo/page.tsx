import { Suspense } from 'react';
import { SoloPageLoader } from '@/components/game/SoloPageLoader';

export default function SoloPage() {
  return (
    <Suspense
      fallback={
        <div className="tapete-surface flex min-h-screen items-center justify-center text-amber-200 font-semibold">
          Preparando mesa contra Bots...
        </div>
      }
    >
      <SoloPageLoader />
    </Suspense>
  );
}
