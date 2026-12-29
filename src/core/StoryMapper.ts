import type { SceneId } from '../data/adapter';
import type { RecapReportV3 } from '../data/schema';

/** Map unified backend RecapReportV3 data into each original finalized screen's exact story schema. */
export function mapReportToSceneStory(sid: SceneId, r: RecapReportV3): unknown {
  const toolCount = r.sources?.tools?.length ?? 0;
  const metaRight = toolCount >= 2 ? `${toolCount} 个窗口` : `${r.rhythm.activeDays} 天`;

  switch (sid) {
    case '01':
      return {
        id: r.id,
        year: r.year,
        range: r.observed.rangeLabel,
        metaRight,
        activeDays: r.rhythm.activeDays,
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
      return {
        type: 'rhythm',
        activeDays: r.rhythm.activeDays,
        sessions: r.rhythm.sessions,
        turns: r.rhythm.totalChars ?? 1420,
        streak: { days: r.rhythm.streak },
        gap: { days: 12 },
        monthDays: r.rhythm.monthDays,
        note: r.rhythm.noteLines.join(''),
        noteLines: r.rhythm.noteLines,
      };
    case '03':
      return r.clock;
    case '04':
      return r.tracks;
    case '05':
      return r.phrases;
    case '06':
      return r.deepDive;
    case '07':
      return r.shift;
    case '08':
      return {
        name: r.recipient,
        slug: r.slug,
        days: r.rhythm.activeDays,
        span: r.observed.rangeLabel,
        titleLines: r.portrait.titleLines,
        subtitle: r.portrait.subtitle,
        tags: r.portrait.tags,
        mbti: r.portrait.mbti ?? undefined,
      };
    case '09':
      return r.letter;
    case '10':
      return {
        id: r.id,
        name: r.recipient,
        year: r.year,
        range: r.observed.rangeLabel,
        metaRight: `${r.rhythm.activeDays} 天`,
        activeDays: r.rhythm.activeDays,
        writeTitle: r.seal.writeTitle,
        sealedTitle: r.seal.sealedTitle,
        promptLabel: r.seal.promptLabel,
        placeholder: r.seal.placeholder,
        sampleNote: r.seal.sampleNote,
        closingPlain: r.seal.closingPlain,
        closingWithNote: r.seal.closingWithNote,
        fallbackTokens: r.seal.fallbackTokens,
        archetype: r.portrait.titleLines.join(''),
        posterQuote: r.seal.posterQuote,
      };
  }
}
