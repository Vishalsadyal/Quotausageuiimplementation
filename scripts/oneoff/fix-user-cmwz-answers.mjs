// One-off (2026-12-02): correct Harshit's (cmwz27k75001el607bb7kl8nl) wrong saved screening answers, the way
// Admin > Screening saves an answer for a user (a newer "user.screening_answer_saved" row wins). Fresher: 0.6 years,
// no current CTC, immediate joiner, expects 3 LPA (his own salary minimum 300000).
import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
const userId = 'cmwz27k75001el607bb7kl8nl';
const fixes = [
  ['years_of_experience', 'Years of Experience', '0.6', 'number'], // was 0 (an "AWS years" answer overwrote it)
  ['current_ctc', 'Current CTC (per year)', '0', 'number'],
  ['cp_pref_current_ctc', 'Current CTC (per year)', '0', 'number'],
  ['expected_ctc', 'Expected CTC (per year)', '300000', 'number'],
  ['notice_period_days', 'Notice period (days)', '0', 'number'], // was a sentence, typed into number fields
  ['what_is_current_last_ctc_', 'What is current/last CTC?', '0', 'text'], // was 7.5
  ['what_is_current_last_ctc', 'What is current/last CTC?', '0', 'text'],
  ['current_ctc_inr', 'Current CTC (INR)', '0', 'text'], // was Negotiable
  ['current_ctc_inr_', 'Current CTC (INR)', '0', 'text'],
  ['what_is_your_current_ctc_in_lacs_per_annum', 'What is your current CTC in Lacs per annum?', '0', 'text'],
  ['the_input_seems_invalid_what_is_your_current_ctc_in_lacs_per_annum', 'The input seems invalid. What is your current CTC in Lacs per annum?', '0', 'text'], // was Skip
  ['what_is_your_current_notice_period_how_soon_would_you_be_able_to_join_if_selected_', 'What is your current notice period? How soon would you be able to join if selected?', 'Immediate joiner (0 days notice)', 'text'], // was the question copied
  ['what_is_your_current_notice_period_how_soon_would_you_be_able_to_join_if_selected', 'What Is Your Current Notice Period How Soon Would You Be Able To Join If Selected', 'Immediate joiner (0 days notice)', 'text'],
  ['what_is_your_desired_salary_', 'What is your desired salary?', '300000', 'text'], // was Annually
];
try {
  const user = await p.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) throw new Error('user not found');
  const now = new Date().toISOString();
  const res = await p.auditLog.createMany({
    data: fixes.map(([questionKey, questionLabel, answer, answerType]) => ({
      actorUserId: userId,
      action: 'user.screening_answer_saved',
      targetType: 'screening_answer',
      targetId: questionKey,
      metadataJson: { questionKey, questionLabel, answer, answerType, source: 'manual', lastUsed: now, adminFix: '2026-12-02 screening audit' },
    })),
  });
  console.log('saved', res.count, 'answers for', user.email.replace(/^(.).*@/, '$1***@'));
} finally {
  await p.$disconnect();
}
