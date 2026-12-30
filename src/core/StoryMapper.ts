import type { SceneId } from '../data/adapter';
import type { RecapReportV3 } from '../data/schema';

function opening(r: RecapReportV3) {
  const activeDays = r.rhythm?.activeDays ?? 0;
  const tools = r.sources?.tools ?? [];
  return {
    ...r.opening,
    id: r.id,
    recipient: r.recipient,
    year: r.year,
    range: r.observed.rangeLabel,
    metaRight: tools.length >= 2 ? `${tools.length} 个窗口` : activeDays > 0 ? `${activeDays} 天` : `${r.year} 年`,
    activeDays,
    tools,
    highlight: r.opening.highlight ?? '',
  };
}

function portrait(r: RecapReportV3) {
  if (!r.portrait) return null;
  return {
    ...r.portrait,
    name: r.recipient,
    slug: r.slug,
    year: r.year,
    days: r.rhythm?.activeDays ?? 0,
    span: r.observed.rangeLabel,
  };
}

function seal(r: RecapReportV3) {
  const activeDays = r.rhythm?.activeDays ?? 0;
  return {
    ...r.seal,
    id: r.id,
    name: r.recipient,
    year: r.year,
    range: r.observed.rangeLabel,
    metaRight: activeDays > 0 ? `${activeDays} 天` : `${r.year} 年`,
    activeDays,
    archetype: r.portrait ? r.portrait.titleLines.join('') : `${r.year} 年度胶囊`,
  };
}

export type SceneStories = {
  '01': ReturnType<typeof opening>;
  '02': RecapReportV3['rhythm'];
  '03': RecapReportV3['clock'];
  '04': RecapReportV3['tracks'];
  '05': RecapReportV3['phrases'];
  '06': RecapReportV3['project'];
  '07': RecapReportV3['shift'];
  '08': ReturnType<typeof portrait>;
  '09': RecapReportV3['letter'];
  '10': ReturnType<typeof seal>;
};

const mappers: { [Id in SceneId]: (report: RecapReportV3) => SceneStories[Id] } = {
  '01': opening,
  '02': r => r.rhythm,
  '03': r => r.clock,
  '04': r => r.tracks,
  '05': r => r.phrases,
  '06': r => r.project,
  '07': r => r.shift,
  '08': portrait,
  '09': r => r.letter,
  '10': seal,
};

export function mapReportToSceneStory<Id extends SceneId>(id: Id, report: RecapReportV3): SceneStories[Id] {
  return mappers[id](report);
}
