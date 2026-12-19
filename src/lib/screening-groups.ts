// List answers that may be long (users keep 100+ exclude keywords). Every other answer stops at 1000
// characters. The dashboard and onboarding used to cut these lists at 1000 too ("unable to add 100+ keywords").
export const LONG_LIST_ANSWER_KEYS = new Set([
  "upwork_keywords",
  "bad_words",
  "exclude_keywords",
  "excluded_keywords",
  "cp_pref_excluded_keywords",
  "blacklist_exclude_keywords",
  "blacklisted_companies",
  "company_blacklist",
  "cp_pref_excluded_companies",
  "excluded_companies",
  "cp_pref_only_companies",
]);
export const LONG_LIST_ANSWER_MAX_CHARS = 20000; // same as UPWORK_KEYWORDS_MAX_CHARS (src/lib/upwork.ts)

// Keyword / skill lists the dashboard can empty with "Clear all". An empty save is kept for these (the newest
// save wins), so a cleared list stays cleared instead of the old list coming back on reload.
export const CLEARABLE_LIST_ANSWER_KEYS = new Set([
  ...LONG_LIST_ANSWER_KEYS,
  "core_skills",
  "skills",
  "one_word_keywords",
  "two_words_keywords",
  // Per-site job titles / locations (Preferences tabs, src/lib/site-preferences.ts): empty = the All tab's.
  "cp_pref_linkedin_search_terms",
  "cp_pref_linkedin_locations",
  "cp_pref_naukri_search_terms",
  "cp_pref_naukri_locations",
  "cp_pref_indeed_search_terms",
  "cp_pref_indeed_locations",
]);

/** The most characters an answer to this question key may have. */
export function screeningAnswerMaxChars(questionKey: string): number {
  return LONG_LIST_ANSWER_KEYS.has(String(questionKey || "").trim()) ? LONG_LIST_ANSWER_MAX_CHARS : 1000;
}

// Groups screening question keys that ask for the same thing, so one saved answer could serve all of them.
// First matching rule wins, so order matters (for example "expected" must come before "current" salary).
//
// The "rule" groups (src/lib/screening-rules.ts) don't share one answer: they share a way to answer from the
// user's profile ("years in Kafka?" = years if Kafka is on the resume, else 0). Until 2 Dec 2026 only 1,199 of
// 9,694 questions were in a group; the rest went to the AI one by one and came back guessed or copied.
const GROUP_RULES: Array<[name: string, pattern: RegExp]> = [
  // ── yes / no checks that mention salary or joining: before the salary and notice groups ──
  ["Salary offer okay (yes / no)", /^(are_you|are_u|will_you|would_you|is_the|is_this|is_it|do_you_agree|can_you)_\w*(comfortable|ok|okay|fine|agree|accept|align|happy)\w*(_|^)(salary|ctc|stipend|package|lpa|compensation|budget)(_|$)|(salary|ctc|stipend|package|budget)_\w*(comfortable|okay|ok_with|acceptable|align)/],
  ["Age 18+ / consent / declaration", /may_use_your|use_your_(application|data|information|details)|contact_you_about|share_your_(data|details|information)|(^|_)18_?\+?_?(years|yrs)|18\+|over_18|above_18|18_or_older|i_agree|do_you_agree_to|consent|i_confirm|i_declare|declaration|acknowledge|privacy|terms_and_conditions|background_(check|verification)|drug_(test|screen)|accurate_and_true|information_provided/],
  ["Gender / diversity (EEO)", /gender|(^|_)race(_|$)|ethnicit|disabilit|veteran|pronoun|sexual_orientation|hispanic|latino|transgender/],
  ["Apply on an external form", /forms_gle|docs_google_com|google_form|apply_in_the_(above_)?(form|link)|apply_(in|through|via)_the_(google_)?(form|link)|did_you_(apply|fill)_(in|the|through)|filled_the_(form|google)|have_you_filled/],
  ["ID numbers / personal details", /(^|_)pan(_card|_number|_no|$)|aadhaa?r|passport_number|uan(_|$)|date_of_birth|(^|_)dob(_|$)|your_age|age_(bracket|range|group)|(^|_)employee_id|ex_\w+_id|marital_status|father_s_name|blood_group/],
  ["Criminal record / legal bar", /convicted|criminal|felony|misdemeanou?r|non_compet|non_solicit|bound_by_a|pleaded_guilty|charges_pending/],
  ["Worked / applied here before", /^have_you_applied_(to|for|with|at|in)|^are_you_applying_(to|for)_\w+_(again|before)|associated_with_\w+(_\w+)?_(earlier|before|previously|in_the_past)|current_or_previous|previous_employee|been_associated_with|relatives?_(employed|that|who|working|currently|in|at)|related_to_(anyone|any)|current_or_former|(current|an)_employee_of|been_an_employee_of|employee_of_\w+_(or|its|company)|ever_(applied|been_employed)_(for|at|to|with)|previously_(applied|been_an_employee|interviewd|interviewed)|applied_or_interview|applied_to_or_worked|former_employee|ex_employee|previously_(worked|been_employed|applied|interviewed)_(with|for|at|by|in_\w+_(company|group|ltd))|(ever|already)_(worked|been_employed|applied|interviewed)_(for|with|at|to|by)_(us|this|our|the_company)|currently_employed_(by|at|with|as_an?_\w+_at)|former_employee|ex_employee|previously_(worked|been_employed|applied|interviewed)_(with|for|at|by|in_\w+_(company|group|ltd))|(ever|already)_(worked|been_employed|applied|interviewed)_(for|with|at|to|by)_(us|this|our|the_company)|currently_employed_(by|at|with)|employed_(by|with|at)_\w+_or_have|worked_(for|at)_(us|this_company|our)|applied_(to|for|with)_(us|this|our)|been_interviewed|were_you_referred|referred_by/],
  ["Currently employed / fresher", /work_status|employment_status|campus_hire|^are_you_(a_fresher|currently_(employed|working)|employed|presently_(employed|working))(_or|_?$|_(full|in_a|any|now))|fresher_or_(currently_)?(working|experienced)|^are_you_a_fresher/],
  ["Legally authorized to work", /legally_(authorized|authorised|eligible|permitted)|authori[sz]ed_to_work|eligible_to_work|right_to_work|work_permit|citizen|permanent_resident/],
  ["Based / living in a place", /are_you_(currently_|presently_)?(based|residing|living|located|staying|from)_(in|out|at|near|around)|do_you_(currently_)?(live|reside|stay)_in|currently_(located|residing|living|based|staying)_in|based_out_of|resident_of|^are_you_from_/],
  ["Rate yourself (1-10)", /how_would_you_rate|rate_yourself|(^|_)rate_your|on_a_scale|scale_of_1|out_of_(5|10)(_|$)|self_rating|proficiency_level|level_of_proficiency|rating_out_of/],
  ["Language (English etc.)", /do_you_speak|are_you_fluent|fluent_in|proficiency_in_(english|hindi)|english_(proficiency|communication|level)|communicate_in_english|languages?_(do_you|known|spoken)/],
  ["Last working day", /last_working_day|lwd|relieving_date|serving_notice/],
  ["Notice period / joining time", /notice_period|how_soon|availability_to_join|join_within|able_to_join|immediate_join|join_us|join_in|can_you_join|when_can_you_start|start_working|earliest|joining|join_date|start_date|available_to_start/],
  ["Expected salary / CTC", /(expect|desired|minimum).*(ctc|salary|compensation|pay)|(salary|compensation|pay)_\w*targeting|(ctc|salary|compensation|pay).*(expect|desired|minimum)|ectc|bare_minimum|rate_cost_range/],
  ["Preferred salary range (min / max)", /salary_range|salary_max|salary_min/],
  ["Current salary / CTC", /ctc|salary|compensation|take_home|cctc|drawn|in_hand/],
  ["Years of experience (overall)", /^(cp_pref_)?years_of_experience$|(total|overall)_(years_of_)?(it_|work_|professional_)?(experience|exp)(_|$)|total_years|years_of_(total|overall)|mention_your_total|how_much_is_total|^how_many_years_of_(work_|professional_)?experience_do_you_(currently_)?have$|^years_of_experience$/],
  ["Visa sponsorship", /visa|sponsor/],
  ["Willing to relocate", /relocat/],
  ["U.S. work authorization", /us_citizenship|work_authorization_us/],
  ["Work mode (remote / onsite / hybrid)", /work_mode|remote_onsite_hybrid|comfortable_working_onsite|comfortable_commuting/],
  ["Confidence level", /confidence_level/],
  ["Preferred job titles", /search_terms|preferred_job_titles/],
  ["Preferred locations", /search_locations?$|preferred_locations|preference_search_location/],
  ["Preferred countries", /preferred_countries/],
  ["Job types", /job_types/],
  ["Professional summary", /^(description|summary)$|professional_description|professional_summary|summary_of_experience/],
  ["Technical skills", /^(core_skills|skills)$|technical_skills/],
  ["Exclude / blacklist keywords", /bad_words|blacklist_exclude|exclude_keywords|excluded_keywords/],
  ["1-word keywords", /one_word_keywords|1_word_keywords/],
  ["2-word keywords", /two_words_keywords|2_word_phrases/],
  ["Current city / location", /current_city|citycity|location_city|from_where_are_you_based|which_city|city_do_you|currently_live|where_do_you_live|where_are_you_(based|located)|current_location/],
  ["Postal / ZIP code", /postal_code|zip/],
  ["Name (first / last / full)", /^(first_name|last_name|full_name)$/],
  ["Phone / email", /^(phone_number|email_address)$/],
  ["Resume upload", /resume_upload/],
  ["Experience with one technology", /what_is_your_experience_with_|how_much_hands_on|which_programming|rate_your_proficiency|please_rate_yourself|rate_your_digital/],
  ["Where did you hear about us", /hear_about/],
  ["Reason for leaving current job", /reason_for_moving/],
  ["Industry worked in", /industry_worked/],
  ["Highest education / degree", /highest_(level_of_)?(education|qualification|degree)|education_level|educational_qualification|completed_(your|the|a)_(degree|graduation|bachelor|b_?tech|be|master|post_graduation)|(bachelor|master)s?_degree|graduat(ed|ion)_(year|in)|year_of_(passing|graduation)|cgpa|(10th|12th)_/],
  ["Current job title / company", /current_(designation|job_title|role|employer|company|organization|organisation)|^what_is_your_(current_)?(designation|job_title)|current_or_(last|previous|most_recent)_(employer|company|designation)/],
  ["Level of experience with a skill", /what_(is_your_)?level_of_(experience|expertise|proficiency|familiarity)|level_of_(experience|expertise)_do_you_have|how_(familiar|experienced|proficient|comfortable)_are_you_with|how_would_you_describe_your_(experience|proficiency|expertise)|how_much_experience_do_you_have_(with|in)|how_strong_is_your/],
  ["Pick your skill (which of these)", /^which_(of_the_following|cloud|tools?|programming|frameworks?|technolog|databases?|languages?|platforms?|testing|automation|bi_|crm|erp|version_control|ci_cd|front|back|js|java|python|aws|azure|gcp)|which_\w+_(have_you|do_you)_(used|use|worked|work)|which_(one|area)_\w*(strongest|primary|expertise)|backend_heavy_or_frontend|primary_(tech|programming|skill)/],
  ["Experience with a skill (yes / no)", /^(do_u_(have|know)|do_you_(currently|regularly)_(use|work)|have_you_(ever_)?(run|supported|held|passed|performed|sold|had|attended|read|coordinated|prepared|been_(involved|responsible|working))|can_you_(demonstrate|independently)|deep_hands_on|ability_to)|^(experience|expertise|exposure|knowledge|proficiency|hands_on|familiarity|working_knowledge|strong_knowledge|good_knowledge|solid)_(in|with|of|on)_|^is_your_(background|experience|primary_experience)_in|^this_(role|position|job)_\w*requires?_\w*experience|does_this_apply_to_you|^must_have|^mandatory_skills?|^required_skills?/],
  // "Are you comfortable with a 2-year contract?" is about willingness, not years: before "Years with a skill".
  ["Willing / available (yes / no)", /^(are_you|are_u|ar_you|will_you|would_you)_(be_)?(comfortable|willing|ok|okay|open|ready|fine|flexible|available|interested)_(?!.*(experience|exp_|hands_on))|^can_you_(come|be|attend|join|relocate|commute|travel|start|work|manage|commit|visit|report|appear|take)_|^this_(role|position|job|is)_\w*(interested|okay|ok|comfortable|fine|agree)|^do_you_agree_with_the_(rate|salary|ctc|budget|terms)|^is_(it|that|this)_(ok|okay|fine|feasible)/],
  // "Do you have 3+ years in X" and "How many years in X": a number, or yes / no against a minimum.
  ["Years with a skill", /how_many_years|how_much_experience|years_of_(hands_on_|work_|professional_|relevant_|practical_)?(experience|exp)_(in|with|on|using|working|as)|(relevant|practical)_experience_(in|with)|experience_in_years|yrs_of|years_(have_you|do_you)|no_of_years|number_of_years|how_many_months|what_is_your_(relevant_)?experience_(in|with)|years_of_exp|\d_?(\+|plus)?_?(years|yrs)/],
  ["Experience with a skill (yes / no)", /^(do_you_(have|possess|know|use|hold|understand|work)|have_you_(worked|used|built|designed|developed|led|independently|personally|implemented|handled|managed|created|done|got|ever_used|deployed|integrated|been_involved|completed|written|configured|automated|trained|any|delivered|owned|contributed|hands|shipped|directly|experience)|are_you_(proficient|familiar|experienced|skilled|good|expert|well_versed|hands_on)|is_your_experience|can_you_(write|code|build|develop|handle))/],
  ["Preferred locations", /preferred_(work_)?location|preferred_city|location_preference|which_location_do_you_prefer/],
  ["Phone / email", /(updated|alternate|your)_(email|mobile|phone|contact)(_id|_number|_no)?|(mobile|phone|contact)_(number|no)$|email_id$/],
  ["Willing / available (yes / no)", /^can_you_work|^(are_you|are_u|ar_you|are|will_you|would_you|can_you|do_you_agree|is_it_ok|is_that_ok|this_role_(requires|is)|this_(position|is)_)\w*(willing|comfortable|open|ok|okay|ready|able|available|interested|fine|flexible|agreeable|happy|keen|prepared|in_a_position|eager|attend|join|commit)|willing_to|open_to|available_(for|to)|comfortable_(with|to|for|working|in)|night_shift|rotational_shift|work_from_office|(^|_)wfo(_|$)|commut|travel/],
  // Everything that asks for written text: the AI writes it from the resume (kept here so it's counted as a group).
  ["Open question (written answer)", /^(tell_us|tell_me|describe|explain|how_do_you|how_did_you|how_have_you|how_would_you|how_will_you|how_can_you|why|what_are|what_was|what_were|what_is_the|what_is_your|what_s_your|what_do_you|what_did_you|what_would|what_makes|share|briefly|walk_me|walk_us|provide|list|give|mention|specify|summari[sz]e|elaborate|please_(describe|share|explain|provide|list|mention|specify|tell|give|elaborate|write|add)|write|in_\d+_words|if_yes|if_no|if_so|if_you|if_applicable|any_other|anything_else|additional|comments?|cover_letter|message_to|note_to|which|who|where|when|how_many|how_much|how_long|how_often)/],
];

// Groups whose answer is interchangeable, so the extension reuses a saved answer for the other questions
// in the group (CareerPilotLinkedInExtension/src/linkedin/jobs/24-related-answer-groups.js keeps the same list).
export const SHAREABLE_SCREENING_GROUPS = new Set([
  "Notice period / joining time",
  "Expected salary / CTC",
  "Current salary / CTC",
  "Visa sponsorship",
  "Willing to relocate",
  "Current city / location",
  "Postal / ZIP code",
  "Where did you hear about us",
  "Reason for leaving current job",
  "Industry worked in",
  "Professional summary",
]);

// Free-text groups: the answer is always typed text, even when it contains commas.
const TEXT_ONLY_GROUPS = new Set(["Professional summary", "Reason for leaving current job", "Where did you hear about us"]);

/** "text" when this question is always free text, otherwise null (use the saved or guessed type). */
export function forcedScreeningAnswerType(questionKey: string): "text" | null {
  const group = screeningGroupFor(questionKey);
  return group && TEXT_ONLY_GROUPS.has(group) ? "text" : null;
}

/** A short comma-separated list ("React, Node.js, SQL"), not a sentence or paragraph that has commas. */
export function looksLikeAnswerList(value: string) {
  const text = String(value || "").trim();
  if (!text.includes(",") || /[.!?]\s/.test(text) || text.length > 400) return false;
  const items = text.split(",").map((item) => item.trim()).filter(Boolean);
  return items.length >= 2 && items.every((item) => item.length <= 40 && item.split(/\s+/).length <= 4);
}

/**
 * The answer type for a field the extension found on the LinkedIn form
 * (text, number, email, tel, url, textarea, select, radio, checkbox, date, combobox).
 */
export function answerTypeFromFormField(fieldType: string | null | undefined, options: string[] = []) {
  const type = String(fieldType || "").toLowerCase();
  if (type === "number") return "number";
  if (type === "select" || type === "radio" || type === "combobox") {
    const normalized = options.map((o) => o.trim().toLowerCase());
    return normalized.length === 2 && normalized.includes("yes") && normalized.includes("no") ? "boolean" : "choice";
  }
  if (type === "checkbox") return "boolean";
  return type ? "text" : null;
}

// How a question is answered, as shown in the small type tag next to it.
const SCREENING_TYPE_TAGS: Record<string, { label: string; className: string }> = {
  text: { label: "Text", className: "bg-sky-50 text-sky-700" },
  number: { label: "Number", className: "bg-orange-50 text-orange-700" },
  choice: { label: "Select", className: "bg-violet-50 text-violet-700" },
  boolean: { label: "Yes / No", className: "bg-teal-50 text-teal-700" },
  multiselect: { label: "Multi-select", className: "bg-pink-50 text-pink-700" },
};

export function screeningTypeTag(answerType: string | null | undefined) {
  return SCREENING_TYPE_TAGS[String(answerType || "text")] || SCREENING_TYPE_TAGS.text;
}

/** Question text or key -> the key form the rules match ("6. Are you based in Pune? *" -> "are_you_based_in_pune"). */
export function screeningRuleKey(questionOrKey: string): string {
  return String(questionOrKey || "")
    .toLowerCase()
    .replace(/\+/g, "_plus_")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/_plus_/g, "+_")
    .replace(/^_+|_+$/g, "")
    // Numbered or prefixed questions ("6_are_you...", "q3_do_you...", "please_respond_truthfully_how_many...").
    .replace(/^(q?\d+_|ans_|please_respond_truthfully_|please_answer_honestly_|kindly_|please_)+/, "");
}

export function screeningGroupFor(questionKey: string): string | null {
  const key = screeningRuleKey(questionKey);
  for (const [name, pattern] of GROUP_RULES) {
    if (pattern.test(key)) return name;
  }
  return null;
}

// The same wording can be saved twice, once with a trailing "_" or the sentence repeated.
export function screeningKeyStem(questionKey: string) {
  return questionKey.replace(/_+$/, "").replace(/^(.{20,}?)_\1.*$/, "$1");
}
