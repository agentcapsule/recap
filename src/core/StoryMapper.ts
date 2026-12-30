import type { SceneId } from '../data/adapter';
import type { RecapReportV3 } from '../data/schema';

/** Map hydrated RecapReportV3 data into each screen's exact story payload. */
export function mapReportToSceneStory(sid: SceneId, r: RecapReportV3): unknown {
  const toolCount = r.sources?.tools?.length ?? 0;
  const activeDays = r.rhythm?.activeDays ?? 0;
  const metaRight =
    toolCount >= 2 ? `${toolCount} 个窗口` : activeDays > 0 ? `${activeDays} 天` : `${r.year} 年`;

  switch (sid) {
    case '01':
      return {
        id: r.id,
        year: r.year,
        range: r.observed.rangeLabel,
        metaRight,
        activeDays,
        tools: r.sources?.tools ?? [],
        sealedTitle: r.opening.sealedTitle,
        openedTitle: r.opening.openedTitle,
        gatherNote: r.opening.gatherNote,
        fragments: r.opening.fragments,
        firstDate: r.opening.firstDate,
        firstMeta: r.opening.firstMeta,
        quoteLines: r.opening.quoteLines,
        highlight: r.opening.highlight ?? '',
        echoLines: r.opening.echoLines,
      };
    case '02':
      return r.rhythm
        ? {
            type: 'rhythm',
            activeDays: r.rhythm.activeDays,
            sessions: r.rhythm.sessions,
            turns: r.rhythm.turns ?? 0,
            streak: r.rhythm.streak !== null ? { days: r.rhythm.streak } : null,
            gap: r.rhythm.gap !== null ? { days: r.rhythm.gap } : null,
            monthDays: r.rhythm.monthDays,
            unobservedMonths: r.rhythm.unobservedMonths,
            note: r.rhythm.noteLines.join(''),
            noteLines: r.rhythm.noteLines,
          }
        : null;
    case '03':
      return r.clock;
    case '04':
      return r.tracks;
    case '05':
      return r.phrases;
    case '06':
      return r.project;
    case '07':
      return r.shift;
    case '08':
      return r.portrait
        ? {
            name: r.recipient,
            slug: r.slug,
            year: r.year,
            days: activeDays,
            span: r.observed.rangeLabel,
            titleLines: r.portrait.titleLines,
            subtitle: r.portrait.subtitle,
            tags: r.portrait.tags,
            mbti: r.portrait.mbti ?? undefined,
          }
        : null;
    case '09':
      return r.letter;
    case '10':
      return {
        id: r.id,
        name: r.recipient,
        year: r.year,
        range: r.observed.rangeLabel,
        metaRight: activeDays > 0 ? `${activeDays} 天` : `${r.year} 年`,
        activeDays,
        writeTitle: r.seal.writeTitle,
        sealedTitle: r.seal.sealedTitle,
        promptLabel: r.seal.promptLabel,
        placeholder: r.seal.placeholder,
        sampleNote: r.seal.sampleNote,
        closingPlain: r.seal.closingPlain,
        closingWithNote: r.seal.closingWithNote,
        fallbackTokens: r.seal.fallbackTokens,
        archetype: r.portrait ? r.portrait.titleLines.join('') : `${r.year} 年度胶囊`,
        posterQuote: r.seal.posterQuote,
      };
  }
}
