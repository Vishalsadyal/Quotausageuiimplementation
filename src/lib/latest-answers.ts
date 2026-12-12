import { prisma } from "src/lib/prisma";

// Screening answers are stored as audit-log rows ("user.screening_answer_saved"), one row per save, so a
// user's history grows with every edit (one account had 1,121 rows for 125 answers). Readers used to load
// the newest N rows and keep the first per question in code: slow over a far database link, and any answer
// older than N rows silently disappeared. This asks Postgres for exactly the newest valid row per question.

export type LatestAnswerRow = {
  questionKey: string;
  metadataJson: Record<string, unknown>;
  createdAt: Date;
};

/**
 * Newest saved answer per question key for one user. Rows with no label, or no answer, are skipped, except an
 * empty save of a keyword / skill list ("Clear all"), which comes back as "" so the list stays cleared.
 */
export async function latestAnswerRows(userId: string): Promise<LatestAnswerRow[]> {
  const rows = await prisma.$queryRaw<Array<{ questionKey: string; metadataJson: unknown; createdAt: Date }>>`
    SELECT DISTINCT ON (q."questionKey") q."questionKey", q."metadataJson", q."createdAt"
    FROM (
      SELECT trim(a."metadataJson"->>'questionKey') AS "questionKey", a."metadataJson", a."createdAt"
      FROM "AuditLog" a
      WHERE a."actorUserId" = ${userId}
        AND a."action" = 'user.screening_answer_saved'
        AND coalesce(trim(a."metadataJson"->>'questionKey'), '') <> ''
        AND coalesce(trim(a."metadataJson"->>'questionLabel'), '') <> ''
        -- An empty save is a "Clear all" of a keyword / skill list (CLEARABLE_LIST_ANSWER_KEYS): it must stay the
        -- newest answer, or the old list came back on reload.
        AND (
          coalesce(trim(a."metadataJson"->>'answer'), '') <> ''
          OR trim(a."metadataJson"->>'questionKey') IN (
            'upwork_keywords', 'bad_words', 'exclude_keywords', 'excluded_keywords', 'cp_pref_excluded_keywords',
            'blacklist_exclude_keywords', 'blacklisted_companies', 'company_blacklist', 'cp_pref_excluded_companies', 'excluded_companies', 'cp_pref_only_companies',
            'core_skills', 'skills', 'one_word_keywords', 'two_words_keywords',
            'cp_pref_linkedin_search_terms', 'cp_pref_linkedin_locations',
            'cp_pref_naukri_search_terms', 'cp_pref_naukri_locations', 'cp_pref_indeed_search_terms', 'cp_pref_indeed_locations'
          )
        )
    ) q
    -- Skip answers that are the question copied back (3,716 saved by 2 Dec 2026, see screening-answer-guard.ts):
    -- the newest real answer to that question is used instead. Same rule as isEchoAnswer().
    WHERE lower(trim(q."metadataJson"->>'answer')) NOT IN ('skip', 'annually', 'monthly', 'yearly', 'per annum', 'lakhs', 'lacs', 'inr')
    -- A salary amount question answered with no number ("Negotiable"): same rule as badAnswerReason().
    AND NOT (
      q."metadataJson"->>'questionLabel' ~* '(ctc|salary|compensation|package|lpa|stipend|remuneration)'
      AND q."metadataJson"->>'questionLabel' !~* '(comfortable|okay|ok with|agree|accept|align|fine with|willing)'
      AND q."metadataJson"->>'answer' !~ '[0-9]'
    )
    -- No real label: every unlabelled field shares this key. Same rule as isGenericQuestionLabel().
    AND lower(trim(q."metadataJson"->>'questionLabel')) NOT IN ('linkedin required field', 'required field', 'question', 'field')
    -- A count question ("In how many days can you join?") answered with a sentence: same rule as isCountQuestion().
    AND NOT (
      -- [[:<:]] / [[:>:]] are word boundaries (no backslashes: this is a JS template string).
      q."metadataJson"->>'questionLabel' !~* '^[[:space:]]*(do|does|did|are|is|have|has|can|could|will|would|were|was)[[:>:]]'
      AND q."metadataJson"->>'questionLabel' ~* '([[:<:]]how (many|much|soon)[[:>:]]|[[:<:]](no[.]?|number) of (days|years|months)[[:>:]]|[[:<:]](total|relevant|releavant) (years|experience|exp)[[:>:]]|[[:<:]]years of (work )?experience[[:>:]])'
      AND q."metadataJson"->>'answer' !~ '[0-9]'
      AND length(trim(q."metadataJson"->>'answer')) > 40
    )
    AND NOT (
      length(regexp_replace(lower(q."metadataJson"->>'answer'), '[^a-z0-9]', '', 'g')) > 12
      AND (
        regexp_replace(lower(q."metadataJson"->>'answer'), '[^a-z0-9]', '', 'g') = regexp_replace(lower(q."metadataJson"->>'questionLabel'), '[^a-z0-9]', '', 'g')
        OR (
          strpos(regexp_replace(lower(q."metadataJson"->>'questionLabel'), '[^a-z0-9]', '', 'g'), regexp_replace(lower(q."metadataJson"->>'answer'), '[^a-z0-9]', '', 'g')) > 0
          AND length(regexp_replace(lower(q."metadataJson"->>'answer'), '[^a-z0-9]', '', 'g')) * 5 >= length(regexp_replace(lower(q."metadataJson"->>'questionLabel'), '[^a-z0-9]', '', 'g')) * 4
        )
        OR (
          strpos(regexp_replace(lower(q."metadataJson"->>'answer'), '[^a-z0-9]', '', 'g'), regexp_replace(lower(q."metadataJson"->>'questionLabel'), '[^a-z0-9]', '', 'g')) > 0
          AND length(regexp_replace(lower(q."metadataJson"->>'answer'), '[^a-z0-9]', '', 'g')) * 10 <= length(regexp_replace(lower(q."metadataJson"->>'questionLabel'), '[^a-z0-9]', '', 'g')) * 13
        )
      )
    )
    ORDER BY q."questionKey", q."createdAt" DESC
  `;
  return rows
    .map((r) => ({
      questionKey: r.questionKey,
      metadataJson: (r.metadataJson && typeof r.metadataJson === "object" ? r.metadataJson : {}) as Record<string, unknown>,
      createdAt: new Date(r.createdAt),
    }))
    // Newest first, like the old readers, so pages and caps keep the most recent answers.
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
