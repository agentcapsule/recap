import './styles/tokens.css';
import './styles/shell.css';
import './styles/guide.css';

import { Director } from './core/Director';
import { loadReport, resolveSceneIds } from './data/adapter';
import type { RecapReportV3 } from './data/schema';
import { SCENES } from './scenes';

let activeDirector: Director | null = null;

function mountApp(report: RecapReportV3, skipped: Set<string>, sourceLabel = 'import'): void {
  activeDirector?.destroy();
  const home = sourceLabel === 'home';
  activeDirector = new Director({
    report,
    home,
    sample: sourceLabel.startsWith('persona:'),
    sceneIds: home ? ['01'] : resolveSceneIds(report, skipped),
    scenes: SCENES,
    onSwitchPersona: () => {
      const next = report.id === 'azhou' ? 'xiaoman' : 'azhou';
      const url = new URL(window.location.href);
      url.searchParams.set('persona', next);
      url.hash = '#01';
      window.location.href = url.toString();
    },
    onImportReport: imported => {
      if (home) history.pushState(null, '', '#import');
      mountApp(imported, new Set());
    },
  });
  void activeDirector.boot();
}

async function openLocation(): Promise<void> {
  const { report, skipped, sourceLabel } = await loadReport();
  mountApp(report, skipped, sourceLabel);
}

void openLocation();
window.addEventListener('hashchange', openLocation);
