import type { SceneId } from './data/adapter';

type EventName = 'page_view' | 'report_open' | `scene_${SceneId}` | 'seal'
  | 'export_portrait' | 'export_letter' | 'export_seal' | 'export_other';
export type Track = (event: EventName) => void;

function publicSource(label: string) {
  switch (label) {
    case 'home':
    case 'api':
    case 'import': return label;
    case 'persona:xiaoman':
    case 'persona:azhou': return 'demo';
    case 'hash-v3': return 'link';
  }
}

export function analyticsFor(label: string): Track {
  const source = publicSource(label);
  if (!source || location.origin !== 'https://recap.agent-capsule.ai') return () => {};

  return event => {
    try {
      if (navigator.doNotTrack === '1' ||
          ('globalPrivacyControl' in navigator && navigator.globalPrivacyControl)) return;

      // Only fixed event names and source categories may cross the document boundary.
      void fetch('https://recap-stats.uqbarz.workers.dev/event', {
        method: 'POST',
        body: JSON.stringify({ event, source }),
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        keepalive: true,
      }).catch(() => {});
    } catch { /* Analytics must never interrupt the reader. */ }
  };
}
