// Übertragungscode von Claude aufs Handy: Name + Trainernotizen, gepackt. Steht nur hinter dem # eines Links und verlässt das Gerät nicht.
export async function decode(text) {
  const s = (String(text).match(/#c=([\w-]+)/) || String(text).trim().match(/^([\w-]{24,})$/) || [])[1]; if (!s) throw new Error('Kein gültiger Code.');
  const bin = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const out = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); const d = JSON.parse(out); if (!d.u) throw new Error('Kein gültiger Code.'); return d;
}
export const looksLikeCode = (t) => /#c=[\w-]{24,}/.test(t) || /^[\w-]{60,}$/.test(t.trim());
