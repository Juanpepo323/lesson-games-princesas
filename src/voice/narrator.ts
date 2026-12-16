/**
 * Narrator: speechSynthesis con idioma de la partida, velocidad 0,9 y tope de tiempo.
 * Si la síntesis no existe o falla, se resuelve igual (el texto queda en pantalla).
 */
import { LOCALE, type Lang } from '../core/normalize';
import type { NarratorLike } from './controller';

export class BrowserNarrator implements NarratorLike {
  muted = false;
  private current: { resolve: () => void; timer: ReturnType<typeof setTimeout> } | null = null;

  get available(): boolean { return typeof window !== 'undefined' && 'speechSynthesis' in window; }

  private pickVoice(lang: Lang): SpeechSynthesisVoice | undefined {
    const voices = window.speechSynthesis.getVoices();
    const loc = LOCALE[lang].toLowerCase();
    return voices.find((v) => v.lang.toLowerCase() === loc)
      ?? voices.find((v) => v.lang.toLowerCase().startsWith(lang) && /419|mx|us|ar/.test(v.lang.toLowerCase()))
      ?? voices.find((v) => v.lang.toLowerCase().startsWith(lang));
  }

  speak(text: string, lang: Lang): Promise<void> {
    this.cancel();
    if (this.muted || !this.available || !text.trim()) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const done = () => { if (this.current?.resolve === finish) { clearTimeout(this.current.timer); this.current = null; } resolve(); };
      const finish = () => setTimeout(done, 300); // margen para que el altavoz termine antes de escuchar
      const u = new SpeechSynthesisUtterance(text);
      u.lang = LOCALE[lang];
      u.rate = 0.9;
      const v = this.pickVoice(lang);
      if (v) u.voice = v;
      u.onend = finish; u.onerror = finish;
      // Tope de seguridad: algunos navegadores no disparan onend.
      const timer = setTimeout(finish, Math.max(3000, text.length * 110) + 2000);
      this.current = { resolve: finish, timer };
      window.speechSynthesis.speak(u);
    });
  }

  cancel() {
    if (!this.available) return;
    const c = this.current;
    this.current = null;
    window.speechSynthesis.cancel();
    if (c) { clearTimeout(c.timer); c.resolve(); }
  }
}
