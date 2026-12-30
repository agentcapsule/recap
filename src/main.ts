import './styles/tokens.css';
import './styles/shell.css';

import { Director } from './core/Director';
import { loadReport, resolveSceneIds } from './data/adapter';
import type { RecapReportV3 } from './data/schema';
import { COMPILED_SCENES } from './scenes/compiled';

let activeDirector: Director | null = null;

function mountApp(report: RecapReportV3, skipped: Set<string>): void {
  activeDirector?.destroy();
  const sceneIds = resolveSceneIds(report, skipped);
  activeDirector = new Director({
    report,
    sceneIds,
    scenes: COMPILED_SCENES,
    onSwitchPersona: () => {
      const next = report.id === 'azhou' ? 'xiaoman' : 'azhou';
      const url = new URL(window.location.href);
      url.searchParams.set('persona', next);
      url.hash = '#01';
      window.location.href = url.toString();
    },
    onImportReport: imported => {
      mountApp(imported, new Set());
    },
  });
  void activeDirector.boot();
}

void (async () => {
  const { report, skipped } = await loadReport();
  mountApp(report, skipped);
})();

window.addEventListener('hashchange', () => {
  if (window.location.hash.startsWith('#v3:')) {
    void loadReport().then(({ report, skipped }) => mountApp(report, skipped));
  }
});
