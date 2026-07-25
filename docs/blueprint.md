# SSC CGL Mock Test Bot — Bot specification

**Archetype:** education

**Voice:** professional and encouraging — write every user-facing message, button label, error, and empty state in this voice.

A bilingual (English+Hindi) 100-question mock test simulator for SSC CGL aspirants with section-wise timing, scoring, and bilingual explanations for all answers.

> This is the complete contract for the bot. Implement EVERY entry point, flow, feature, integration, and edge case below. The completeness review checks the bot against this document after each build pass.

## Primary audience

- SSC CGL exam aspirants

## Success criteria

- Users complete full-length 100-question tests under timed conditions
- Users receive accurate score breakdowns and answer explanations
- Admin receives completion reports via configured Telegram ID

## Entry points

Every feature must be reachable from the bot's command/button surface (button-first; only /start and /help are slash commands).

- **/start** (command, actor: user, command: /start) — Open main menu with test instructions and start options
  - inputs: user consent to start test
  - outputs: test instructions, start button
- **Start Test** (button, actor: user, callback: test:start) — Begin timed mock test with section-wise progression
  - inputs: user confirmation
  - outputs: first section questions, timer initialization

## Flows

### Test Initialization
_Trigger:_ /start_test

1. Display test instructions
2. Show section timings (4x35min)
3. Begin overall timer

_Data touched:_ Test

### Section Navigation
_Trigger:_ section_complete

1. Save user answers
2. Display section score summary
3. Transition to next section

_Data touched:_ Question, Section

### Final Results
_Trigger:_ all_sections_complete

1. Show total score
2. Display per-section breakdown
3. Offer answer key with explanations

_Data touched:_ Test, User Attempt

## Data entities

Durable data (must survive a restart) uses the toolkit's persistent store, never in-memory maps.

- **Question** _(retention: persistent)_ — Bilingual question with options and explanations
  - fields: id, text_en, text_hi, options, correct_option, explanation_en, explanation_hi, topic, difficulty
- **Section** — Test section with timing constraints
  - fields: name, question_count, time_limit_minutes
- **User Attempt** _(retention: persistent)_ — User's test progress and answers
  - fields: user_id, answers, timestamps, scores

## Integrations

- **Telegram** (required) — Bot API messaging
Call external APIs against their real contract (correct endpoints, ids, params); credentials from env. Do not fake responses.

## Owner controls

- Configure admin Telegram ID for completion reports
- Adjust section timings and scoring rules

## Notifications

- Admin receives test completion summary with user score and timestamp

## Permissions & privacy

- User answers and timestamps stored securely until deletion
- No third-party data sharing

## Edge cases

- User abandons test mid-section
- Time expires during active question
- Incorrect input format for answers

## Required tests

- End-to-end test flow with timing constraints
- Bilingual question rendering validation
- Score calculation accuracy test

## Assumptions

- Default section split (4x25 questions)
- No negative marking (+2 for correct answers)
