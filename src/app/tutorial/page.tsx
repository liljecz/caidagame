import type { Metadata } from 'next';
import { TutorialClient } from '@/components/tutorial/TutorialClient';

export const metadata: Metadata = {
  title: 'Tutorial Interactivo — Caída Venezolana',
  description:
    'Aprende paso a paso cómo jugar Caída Venezolana: escalera 7 a 10, caídas, cantos de mano, piedras y palitos y modo de 2, 3 y 4 jugadores.',
};

export default function TutorialPage() {
  return <TutorialClient />;
}
