/**
 * Mensajes hablados de la partida por idioma. Ninguno incluye la respuesta.
 * «unclear»/«no-speech»/«technical» piden repetir sin tratarlo como error.
 */
import type { Lang } from '../core/normalize';
import type { Verdict } from '../core/types';

const pick = <T,>(xs: T[], seed: number) => xs[Math.abs(seed) % xs.length];

const FEEDBACK: Record<Verdict, Record<Lang, string[]>> = {
  correct: {
    es: ['¡Muy bien!', '¡Excelente!', '¡Eso es!', '¡Bien hecho!', '¡Genial!'],
    en: ['Great job!', 'Excellent!', 'That is right!', 'Well done!', 'Awesome!'],
  },
  incorrect: {
    es: ['Casi. Probá otra vez, sin apuro.', 'Mmm, no es eso. Mirá de nuevo.', 'Probemos otra vez. Tomate el tiempo que necesites.'],
    en: ['Almost. Try again, no rush.', 'Hmm, not that one. Look again.', 'Let us try again. Take your time.'],
  },
  unclear: {
    es: ['No te escuché bien. ¿Me lo decís de nuevo?', 'No llegué a entender. ¿Lo repetís un poquito más fuerte?'],
    en: ['I did not catch that. Can you say it again?', 'I could not understand. Can you say it a little louder?'],
  },
  'no-speech': {
    es: ['No escuché nada. Cuando quieras, hablá cerca del micrófono.'],
    en: ['I did not hear anything. Whenever you are ready, speak close to the microphone.'],
  },
  technical: {
    es: ['Hubo un problemita con el micrófono. Probemos de nuevo.'],
    en: ['There was a little problem with the microphone. Let us try again.'],
  },
};

export function feedbackText(v: Verdict, lang: Lang, seed = Date.now()): string {
  return pick(FEEDBACK[v][lang], seed);
}

/** Detalle visual (no hablado) según el motivo del evaluador. */
export function reasonHint(reason: string, lang: Lang): string | null {
  const es: Record<string, string> = {
    'posible-corte-final': 'Parece que se cortó el final. Podés seguir: te sigo escuchando.',
    'posible-corte-inicio': 'Parece que se perdió el comienzo. Decilo otra vez.',
    'negacion': 'Decí solo la respuesta.',
    'frase-larga': 'Decí solo la respuesta, sin una frase larga.',
    'repite-la-cuenta': 'Decí solo el resultado.',
    'eco-narracion': 'Escuché la voz del juego. Ahora te toca a vos.',
    'asr-alucinacion': 'Solo escuché ruido.',
    'incompleto': 'Te faltó algo.',
    'no-se': '¿Querés una pista?',
    'silaba-dudosa': 'No estoy seguro de lo que escuché. Decilo otra vez, clarito y un poco más fuerte.',
  };
  const en: Record<string, string> = {
    'posible-corte-final': 'It looks like the end got cut. Keep going: I am still listening.',
    'posible-corte-inicio': 'It looks like the beginning got lost. Say it again.',
    'negacion': 'Just say the answer.',
    'frase-larga': 'Just say the answer, not a long sentence.',
    'silaba-dudosa': 'I am not sure what I heard. Say it again, nice and clear.',
    'repite-la-cuenta': 'Just say the result.',
    'eco-narracion': 'I heard the game voice. Now it is your turn.',
    'asr-alucinacion': 'I only heard noise.',
    'incompleto': 'Something is missing.',
    'no-se': 'Do you want a hint?',
  };
  return (lang === 'es' ? es : en)[reason] ?? null;
}

export const UI_TEXT: Record<Lang, { listen: string; again: string; sessionEnd: string; stageDone: string; skip: string }> = {
  es: { listen: 'Te escucho', again: 'Probá otra vez', sessionEnd: '¡Terminaste la sesión!', stageDone: '¡Dominaste esta etapa!', skip: 'Vamos con otra.' },
  en: { listen: 'I am listening', again: 'Try again', sessionEnd: 'You finished the session!', stageDone: 'You mastered this stage!', skip: 'Let us try another one.' },
};

export function retryNarration(lang: Lang): string {
  return lang === 'es' ? 'Cuando quieras.' : 'Whenever you are ready.';
}
