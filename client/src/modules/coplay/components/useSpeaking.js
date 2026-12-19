import { useEffect, useRef, useState } from 'react';

/**
 * Speaking indicator via WebAudio analyser per stream.
 * Input: { id: MediaStream|null } — returns { id: boolean }.
 * Streams without a live audio track simply never report speaking.
 * Analysers are torn down when streams change/unmount; a shared
 * AudioContext is reused and resumed on user-gesture-driven updates.
 */
export function useSpeaking(streamsById) {
  const [speaking, setSpeaking] = useState({});
  const ctxRef = useRef(null);
  const nodesRef = useRef({}); // id -> { source, analyser, streamId }

  const key = Object.entries(streamsById || {})
    .map(([id, s]) => `${id}:${s ? s.id : 'none'}:${s ? s.getAudioTracks().map((t) => `${t.id}:${t.enabled}`).join(',') : ''}`)
    .join('|');

  useEffect(() => {
    const entries = Object.entries(streamsById || {}).filter(
      ([, s]) => s && s.getAudioTracks().some((t) => t.readyState === 'live')
    );
    if (!entries.length || typeof window === 'undefined' || !window.AudioContext) {
      setSpeaking({});
      return undefined;
    }
    if (!ctxRef.current) {
      try { ctxRef.current = new window.AudioContext(); } catch { return undefined; }
    }
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const wanted = new Set(entries.map(([id]) => id));
    for (const [id, node] of Object.entries(nodesRef.current)) {
      if (!wanted.has(id)) {
        try { node.source.disconnect(); } catch { /* noop */ }
        delete nodesRef.current[id];
      }
    }
    for (const [id, stream] of entries) {
      const existing = nodesRef.current[id];
      if (existing && existing.streamId === stream.id) continue;
      if (existing) { try { existing.source.disconnect(); } catch { /* noop */ } }
      try {
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        nodesRef.current[id] = { source, analyser, streamId: stream.id };
      } catch { /* stream not analysable (e.g. no audio) */ }
    }

    const data = new Uint8Array(256);
    const timer = setInterval(() => {
      const next = {};
      for (const [id, node] of Object.entries(nodesRef.current)) {
        node.analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        next[id] = Math.sqrt(sum / data.length) > 0.04;
      }
      setSpeaking((prev) => {
        const ids = new Set([...Object.keys(prev), ...Object.keys(next)]);
        for (const id of ids) if (Boolean(prev[id]) !== Boolean(next[id])) return next;
        return prev;
      });
    }, 180);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => () => {
    for (const node of Object.values(nodesRef.current)) {
      try { node.source.disconnect(); } catch { /* noop */ }
    }
    nodesRef.current = {};
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
  }, []);

  return speaking;
}
