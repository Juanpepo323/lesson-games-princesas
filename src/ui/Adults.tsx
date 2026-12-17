import { useEffect, useRef, useState } from 'react';
import { DOLLS, WORLDS, type DollId, type World } from '../state/wardrobe';
import { starBalance, type EngineChoice, type MicProfile, type ModelChoice } from '../state/schema';
import { errorBreakdown } from '../progress/engine';
import { BrowserAudioInput, MIC_CONSTRAINTS } from '../voice/capture-browser';
import { normalizeGain, toDb } from '../voice/dsp';
import { webSpeechAvailable } from '../voice/engines';
import { engineLabel, resolveEngine } from '../voice/registry';
import { EnergyVAD, SEGMENTER_PROFILES, Segmenter } from '../voice/vad';
import { WHISPER_MODELS } from '../voice/whisper-models';
import { useApp } from './AppContext';
import { TopBar } from './common';

function percentile(xs: number[], p: number): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}

interface MicTest { profile: MicProfile; requested: MediaTrackConstraints; effective: Record<string, unknown>; heard?: string; ms?: number; peakDb?: number; floorDb?: number }

export function Adults({ go }: { go: (p: string) => void }) {
  const { store, save, profile, settings, setSettings } = useApp();
  const [name, setName] = useState('');
  const [doll, setDoll] = useState<DollId>('luna');
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [tests, setTests] = useState<MicTest[]>([]);
  const [testing, setTesting] = useState<string | null>(null);
  const [level, setLevel] = useState(-100);
  const inputRef = useRef<BrowserAudioInput | null>(null);
  useEffect(() => () => inputRef.current?.close(), []);

  const voiceHist = profile.history.filter((h) => h.source === 'voice' && h.transcriptionMs !== undefined);
  const lat = voiceHist.map((h) => (h.transcriptionMs ?? 0));
  const br = errorBreakdown(profile);

  const exportFile = () => {
    const blob = new Blob([store.exportText()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `reino-de-estrellas-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const [legacyText, setLegacyText] = useState('');
  const importFile = async (f: File | undefined) => {
    if (!f) return;
    if (!confirm('Importar reemplaza el progreso de este navegador (se guarda una copia de respaldo). ¿Seguir?')) return;
    const r = await store.importText(await f.text());
    setImportMsg(r.ok ? 'Progreso importado.' : r.error);
  };

  /** Prueba de micrófono: abre con un perfil, muestra los ajustes EFECTIVOS y transcribe una respuesta (no se guarda audio). */
  const runMicTest = async (mp: MicProfile) => {
    inputRef.current?.close();
    setTesting('Abriendo el micrófono…');
    const input = new BrowserAudioInput();
    inputRef.current = input;
    const vad = new EnergyVAD();
    const seg = new Segmenter({ ...SEGMENTER_PROFILES.picture, rearmGuardMs: 0 });
    let peakDb = -100;
    try {
      const engine = resolveEngine(settings.engine, settings.model);
      const done = new Promise<{ samples: Float32Array; voicedRms: number }>((resolve) => {
        void input.open(mp, (frame) => {
          const p = vad.process(frame, true);
          let s = 0; for (const v of frame) s += v * v;
          const db = toDb(Math.sqrt(s / frame.length));
          peakDb = Math.max(peakDb, db); setLevel(db);
          for (const ev of seg.push(frame, p)) if (ev.type === 'segment') resolve({ samples: ev.samples, voicedRms: ev.voicedRms });
        }).then(({ settings: eff }) => {
          setTests((t) => [...t.filter((x) => x.profile !== mp), { profile: mp, requested: MIC_CONSTRAINTS[mp], effective: eff }]);
          setTesting('Decí una palabra (por ejemplo «elefante»)…');
        }).catch((e) => setTesting(`No se pudo abrir: ${(e as { code?: string }).code ?? e}`));
      });
      const s = await done;
      setTesting('Transcribiendo…');
      if (engine.kind === 'segment') {
        const ac = new AbortController();
        await engine.prepare('es-AR', ac.signal);
        const g = normalizeGain(s.samples, s.voicedRms);
        const t0 = performance.now();
        const out = await engine.transcribe({ segment: { samples: g.samples, sampleRate: 16000, captureMs: 0, quality: { rms: s.voicedRms, peak: 0, clipped: g.clipped, gain: g.gain, voicedMs: 0, hitMaxDuration: false, speechAtPrerollStart: false } }, locale: 'es-AR', signal: ac.signal });
        const heard = out.kind === 'transcript' ? out.alternatives[0].text : out.kind;
        setTests((t) => t.map((x) => (x.profile === mp ? { ...x, heard, ms: performance.now() - t0, peakDb, floorDb: vad.noiseFloorDb } : x)));
      } else {
        setTests((t) => t.map((x) => (x.profile === mp ? { ...x, heard: '(el motor del navegador se prueba dentro del juego)', peakDb, floorDb: vad.noiseFloorDb } : x)));
      }
      setTesting(null);
    } catch (e) {
      setTesting(`Error: ${(e as { code?: string; message?: string }).code ?? (e as Error).message}`);
    } finally { input.close(); }
  };

  return (
    <main className="screen adults">
      <TopBar title="Zona adulta" back={() => go('inicio')} />

      <section className="panel">
        <h2>Perfiles</h2>
        <p className="muted small">Usá un nombre de fantasía. No hace falta ningún dato real; todo queda en este navegador.</p>
        <ul className="profiles">
          {Object.values(save.profiles).map((p) => (
            <li key={p.id} className={p.id === profile.id ? 'on' : ''}>
              <strong>{p.name}</strong> · ⭐ {starBalance(p)}
              {p.id !== profile.id && <button className="btn small" onClick={() => store.switchProfile(p.id)}>Usar</button>}
              {Object.keys(save.profiles).length > 1 && <button className="btn small ghost" onClick={() => { if (confirm(`¿Borrar el perfil ${p.name}?`)) void store.removeProfile(p.id); }}>Borrar</button>}
            </li>
          ))}
        </ul>
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { void store.addProfile(name, doll); setName(''); } }}>
          <input placeholder="Nombre de fantasía" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} aria-label="Nombre del perfil nuevo" />
          <select value={doll} onChange={(e) => setDoll(e.target.value as DollId)} aria-label="Personaje">{(Object.keys(WORLDS) as World[]).map((w) => <optgroup key={w} label={WORLDS[w].label}>{DOLLS.filter((d) => d.world === w).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</optgroup>)}</select>
          <button className="btn" type="submit">Crear perfil</button>
        </form>
        <label className="row">Renombrar este perfil:
          <input defaultValue={profile.name} maxLength={24} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== profile.name) void store.updateProfile((p) => { p.name = v; }); }} />
        </label>
      </section>

      <section className="panel">
        <h2>Voz y reconocimiento</h2>
        <label className="row">Motor:
          <select value={settings.engine} onChange={(e) => setSettings({ engine: e.target.value as EngineChoice })}>
            <option value="auto">Automático (el del navegador si existe; si no, Whisper en el dispositivo)</option>
            <option value="local">Whisper en el dispositivo (elegir modelo)</option>
            <option value="browser" disabled={!webSpeechAvailable()}>Reconocimiento del navegador{webSpeechAvailable() ? '' : ' (no disponible)'}</option>
            <option value="server">Servidor propio (requiere configuración)</option>
          </select>
        </label>
        {settings.engine === 'local' && (
          <label className="row">Modelo:
            <select value={settings.model} onChange={(e) => setSettings({ model: e.target.value as ModelChoice })}>
              {(Object.keys(WHISPER_MODELS) as ModelChoice[]).map((m) => <option key={m} value={m}>{WHISPER_MODELS[m].label}</option>)}
            </select>
          </label>
        )}
        <p className="muted small">Ahora: {engineLabel(resolveEngine(settings.engine, settings.model))}. Whisper corre en este dispositivo después de descargarse (requiere conexión la primera vez). El motor del navegador puede enviar el audio a un servicio del fabricante. Ningún modelo está entrenado específicamente con voces infantiles.</p>
        <label className="row">Procesamiento del micrófono:
          <select value={settings.micProfile} onChange={(e) => setSettings({ micProfile: e.target.value as MicProfile })}>
            <option value="procesada">Con cancelación de eco, supresión de ruido y ganancia</option>
            <option value="solo-ganancia">Eco y ganancia, sin supresión de ruido</option>
            <option value="cruda">Sin procesamiento (la voz del juego puede filtrarse)</option>
          </select>
        </label>
        <label className="row"><input type="checkbox" checked={settings.narration} onChange={(e) => setSettings({ narration: e.target.checked })} /> Voz del juego (consignas y devoluciones)</label>
        <label className="row"><input type="checkbox" checked={settings.showMeter} onChange={(e) => setSettings({ showMeter: e.target.checked })} /> Mostrar medidor de micrófono</label>
        <label className="row">Tarjetas por sesión:
          <input type="number" min={4} max={12} value={settings.sessionLength} onChange={(e) => setSettings({ sessionLength: Number(e.target.value) })} />
        </label>

        <h3>Probar el micrófono en este dispositivo</h3>
        <p className="muted small">Pedir un ajuste no garantiza que el navegador lo aplique: esta prueba muestra lo pedido y lo efectivo. Probá los tres perfiles con la voz de la nena y elegí el que mejor entienda.</p>
        <div className="row">
          {(['procesada', 'solo-ganancia', 'cruda'] as MicProfile[]).map((mp) => <button key={mp} className="btn small" onClick={() => runMicTest(mp)}>Probar «{mp}»</button>)}
        </div>
        {testing && <p role="status">{testing} <span className="meter inline"><span style={{ width: `${Math.max(0, Math.min(100, ((level + 70) / 60) * 100))}%` }} /></span></p>}
        {tests.length > 0 && (
          <table className="mic-table">
            <thead><tr><th>Perfil</th><th>Eco (pedido → efectivo)</th><th>Ruido</th><th>Ganancia</th><th>Pico / piso</th><th>Entendió</th></tr></thead>
            <tbody>
              {tests.map((t) => (
                <tr key={t.profile}>
                  <td>{t.profile}</td>
                  {(['echoCancellation', 'noiseSuppression', 'autoGainControl'] as const).map((k) => (
                    <td key={k}>{String(t.requested[k])} → {t.effective[k] === undefined ? '¿?' : String(t.effective[k])}</td>
                  ))}
                  <td>{t.peakDb !== undefined ? `${Math.round(t.peakDb)} / ${Math.round(t.floorDb ?? -100)} dB` : '—'}</td>
                  <td>{t.heard ?? '—'}{t.ms ? ` (${Math.round(t.ms)} ms)` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel">
        <h2>Cómo va {profile.name}</h2>
        <p>Intentos: {br.total} · correctos: {br.correct} · errores de aprendizaje: {br.learningErrors} · no se entendió / sin voz: {br.captureIssues} · fallos técnicos: {br.technical} · con ayuda: {br.helped}</p>
        <p className="muted small">Los casos «no se entendió», «sin voz» y fallos técnicos no bajan el progreso: se pide repetir.</p>
        {lat.length > 0 && <p className="muted small">Tiempo de transcripción en este dispositivo: mediana {Math.round(percentile(lat, 0.5)!)} ms · p95 {Math.round(percentile(lat, 0.95)!)} ms (n = {lat.length}; no incluye la pausa final).</p>}
      </section>

      <section className="panel">
        <h2>Datos</h2>
        <p className="muted small">El progreso vive en este navegador. Para pasarlo a otro celular o a otra dirección web, exportalo acá e importalo allá (una web nueva no puede leer el guardado de otra dirección).</p>
        <div className="row">
          <button className="btn" onClick={exportFile}>Exportar progreso</button>
          <label className="btn">Importar…<input type="file" accept="application/json" hidden onChange={(e) => importFile(e.target.files?.[0])} /></label>
        </div>
        {importMsg && <p role="status">{importMsg}</p>}
        <details>
          <summary>Traer el progreso de la versión anterior (otra dirección web)</summary>
          <ol className="small">
            <li>En la computadora, abrí la versión anterior del juego en Chrome o Edge.</li>
            <li>Apretá F12, elegí la pestaña «Console» y escribí: <code>copy(localStorage.getItem('loro-club/jugador/v2'))</code> y Enter.</li>
            <li>Volvé acá, pegá (Ctrl+V) en el cuadro y tocá «Traer». Se crea un perfil «Versión anterior» con sus estrellas y compras; no se borra nada.</li>
          </ol>
          <textarea value={legacyText} onChange={(e) => setLegacyText(e.target.value)} rows={4} style={{ width: '100%' }} aria-label="Guardado de la versión anterior" />
          <button className="btn" disabled={!legacyText.trim()} onClick={async () => {
            const r = await store.importLegacyText(legacyText);
            setImportMsg(r.ok ? `Listo: se creó el perfil «Versión anterior».${r.notes.length ? ` Notas: ${r.notes.join(' ')}` : ''}` : r.error);
            if (r.ok) setLegacyText('');
          }}>Traer</button>
        </details>
        {save.migratedFrom && (
          <details>
            <summary>Migración desde la versión anterior</summary>
            <p className="muted small">Se importó el progreso de «{save.migratedFrom.source}» el {new Date(save.migratedFrom.at).toLocaleString()}. Las claves originales no se borraron.</p>
            <ul className="small">{save.migratedFrom.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
          </details>
        )}
      </section>
    </main>
  );
}
