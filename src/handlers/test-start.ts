import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard, registerMainMenuItem } from "../toolkit/index.js";
import { DEFAULT_SETTINGS, QUESTIONS_PER_SECTION, SECTIONS, type Attempt, now, questionFor, scoreFor, sectionExpired } from "../test-engine.js";

registerMainMenuItem({ label: "📝 Start mock test", data: "test:start", order: 10 });
registerMainMenuItem({ label: "Test settings", data: "test:settings", order: 90 });
const composer = new Composer<Ctx>();
const attemptOf = (ctx: Ctx): Attempt | undefined => ctx.session.attempt;
const save = (ctx: Ctx, attempt: Attempt | undefined): void => { ctx.session.attempt = attempt; };
const instructions = "Your SSC CGL mock has 100 bilingual questions across four sections. You get 35 minutes per section. Each correct answer earns 2 marks, with no negative marking. Your progress is saved if you leave.";
const keyboard = () => inlineKeyboard([[0, 1, 2, 3].map((n) => inlineButton(String(n + 1), `test:answer:${n}`)), [inlineButton("Save and leave", "test:leave"), inlineButton("End section", "test:end")]]);
const adminId = (ctx: Ctx): number | undefined => {
  const raw = ctx.env?.ADMIN_TELEGRAM_ID ?? (typeof process === "undefined" ? undefined : process.env.ADMIN_TELEGRAM_ID);
  return raw && /^\d+$/.test(raw) ? Number(raw) : undefined;
};
const isAdmin = (ctx: Ctx): boolean => {
  const raw = adminId(ctx);
  return raw === ctx.from?.id;
};
const settingsText = (settings: typeof DEFAULT_SETTINGS): string => `Test settings\n\nSection time: ${settings.sectionMinutes} minutes\nCorrect answer: +${settings.correctScore} marks\nNo negative marking.`;
const settingsKeyboard = () => inlineKeyboard([[inlineButton("Time −", "test:time:-"), inlineButton("Time +", "test:time:+")], [inlineButton("Marks −", "test:marks:-"), inlineButton("Marks +", "test:marks:+")], [inlineButton("Back to menu", "menu:main")]]);

function questionText(attempt: Attempt): string {
  const question = questionFor(attempt.section, attempt.question);
  const left = Math.max(0, Math.ceil((new Date(attempt.sectionStartedAt).getTime() + attempt.settings.sectionMinutes * 60_000 - now().getTime()) / 60_000));
  return `${SECTIONS[attempt.section].name} • Question ${attempt.question + 1}/${QUESTIONS_PER_SECTION}\n${SECTIONS[attempt.section].hindi}\nTime left: ${left} min\n\n${question.textEn}\n${question.textHi}\n\n${question.options.map((option, i) => `${i + 1}. ${option}`).join("\n")}`;
}
async function showQuestion(ctx: Ctx, edit = true): Promise<void> {
  const attempt = attemptOf(ctx); if (!attempt) return;
  if (edit) await ctx.editMessageText(questionText(attempt), { reply_markup: keyboard() });
  else await ctx.reply(questionText(attempt), { reply_markup: keyboard() });
}
async function notifyAdmin(ctx: Ctx, attempt: Attempt): Promise<void> {
  const recipient = adminId(ctx);
  if (!recipient) return;
  try { await ctx.api.sendMessage(recipient, `A user completed an SSC CGL mock test. Score: ${scoreFor(attempt)} / ${100 * attempt.settings.correctScore}. Completed: ${attempt.completedAt ?? now().toISOString()}.`); } catch { /* A blocked admin must not affect the student's result. */ }
}
async function finishSection(ctx: Ctx, attempt: Attempt): Promise<void> {
  if (attempt.section === SECTIONS.length - 1) {
    attempt.status = "completed"; attempt.completedAt = now().toISOString(); save(ctx, attempt);
    const scores = SECTIONS.map((section, index) => `${section.name}: ${scoreFor(attempt, index)} / ${QUESTIONS_PER_SECTION * attempt.settings.correctScore}`).join("\n");
    await ctx.editMessageText(`You completed the mock test.\n\nTotal score: ${scoreFor(attempt)} / ${100 * attempt.settings.correctScore}\n\n${scores}`, { reply_markup: inlineKeyboard([[inlineButton("View answer key", "test:key:0"), inlineButton("Start another test", "test:start")], [inlineButton("Back to menu", "menu:main")]]) });
    await notifyAdmin(ctx, attempt); return;
  }
  const section = SECTIONS[attempt.section];
  await ctx.editMessageText(`${section.name}\n${section.hindi}\n\nSection score: ${scoreFor(attempt, attempt.section)} / ${QUESTIONS_PER_SECTION * attempt.settings.correctScore}.\n\nReady for the next section?`, { reply_markup: inlineKeyboard([[inlineButton("Start next section", "test:next")], [inlineButton("Save and leave", "test:leave")]]) });
}

composer.callbackQuery("test:start", async (ctx) => {
  await ctx.answerCallbackQuery(); const existing = attemptOf(ctx);
  if (existing?.status === "active") { await ctx.editMessageText("Your saved mock test is ready to continue.", { reply_markup: inlineKeyboard([[inlineButton("Resume test", "test:resume")], [inlineButton("Start over", "test:new")], [inlineButton("Back to menu", "menu:main")]]) }); return; }
  await ctx.editMessageText(`${instructions}\n\nSection timings: 4 × 35 minutes.`, { reply_markup: inlineKeyboard([[inlineButton("Begin test", "test:new")], [inlineButton("Back to menu", "menu:main")]]) });
});
composer.callbackQuery("test:settings", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!isAdmin(ctx)) { await ctx.editMessageText("Test settings aren't set up for this chat yet. Ask the bot owner to configure the admin Telegram ID.", { reply_markup: inlineKeyboard([[inlineButton("Back to menu", "menu:main")]]) }); return; }
  const settings = ctx.session.testSettings ?? { ...DEFAULT_SETTINGS };
  ctx.session.testSettings = settings;
  await ctx.editMessageText(settingsText(settings), { reply_markup: settingsKeyboard() });
});
composer.callbackQuery(/^test:(time|marks):[+-]$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!isAdmin(ctx)) { await ctx.editMessageText("Only the bot owner can change test settings."); return; }
  const settings = ctx.session.testSettings ?? { ...DEFAULT_SETTINGS };
  const [, field, direction] = ctx.callbackQuery.data.split(":");
  if (field === "time") settings.sectionMinutes = Math.min(120, Math.max(5, settings.sectionMinutes + (direction === "+" ? 5 : -5)));
  else settings.correctScore = Math.min(10, Math.max(1, settings.correctScore + (direction === "+" ? 1 : -1)));
  ctx.session.testSettings = settings;
  await ctx.editMessageText(settingsText(settings), { reply_markup: settingsKeyboard() });
});
composer.callbackQuery(["test:new", "test:resume"], async (ctx) => {
  await ctx.answerCallbackQuery(); let attempt = attemptOf(ctx);
  if (ctx.callbackQuery.data === "test:new" || !attempt || attempt.status !== "active") { const stamp = now().toISOString(); attempt = { userId: ctx.from.id, status: "active", section: 0, question: 0, sectionStartedAt: stamp, startedAt: stamp, answers: [], settings: { ...(ctx.session.testSettings ?? DEFAULT_SETTINGS) } }; save(ctx, attempt); }
  await showQuestion(ctx);
});
composer.callbackQuery(/^test:answer:[0-3]$/, async (ctx) => {
  await ctx.answerCallbackQuery(); const attempt = attemptOf(ctx);
  if (!attempt || attempt.status !== "active") { await ctx.editMessageText("There isn't an active test to answer. Tap Start mock test to begin."); return; }
  if (sectionExpired(attempt)) { await finishSection(ctx, attempt); return; }
  const question = questionFor(attempt.section, attempt.question), selected = Number(ctx.callbackQuery.data.slice(-1));
  attempt.answers = attempt.answers.filter((answer) => answer.questionId !== question.id); attempt.answers.push({ questionId: question.id, selected, answeredAt: now().toISOString() });
  if (attempt.question + 1 >= QUESTIONS_PER_SECTION) { save(ctx, attempt); await finishSection(ctx, attempt); return; }
  attempt.question += 1; save(ctx, attempt); await showQuestion(ctx);
});
composer.callbackQuery("test:end", async (ctx) => { await ctx.answerCallbackQuery(); const attempt = attemptOf(ctx); if (!attempt || attempt.status !== "active") { await ctx.editMessageText("There isn't an active section to finish."); return; } await finishSection(ctx, attempt); });
composer.callbackQuery("test:next", async (ctx) => { await ctx.answerCallbackQuery(); const attempt = attemptOf(ctx); if (!attempt || attempt.status !== "active") { await ctx.editMessageText("There isn't a saved test to continue."); return; } attempt.section += 1; attempt.question = 0; attempt.sectionStartedAt = now().toISOString(); save(ctx, attempt); await showQuestion(ctx); });
composer.callbackQuery("test:leave", async (ctx) => { await ctx.answerCallbackQuery(); const attempt = attemptOf(ctx); if (attempt?.status === "active") save(ctx, attempt); await ctx.editMessageText("Your answers are saved. Come back anytime and tap Start mock test to resume.", { reply_markup: inlineKeyboard([[inlineButton("Back to menu", "menu:main")]]) }); });
composer.callbackQuery(/^test:key:\d+$/, async (ctx) => {
  await ctx.answerCallbackQuery(); const attempt = attemptOf(ctx); if (!attempt?.completedAt) { await ctx.editMessageText("Finish a mock test first to see its answer key."); return; }
  const page = Number(ctx.callbackQuery.data.split(":")[2]), offset = page * 5;
  const list = Array.from({ length: 5 }, (_, i) => { const absolute = offset + i; if (absolute >= 100) return ""; const section = Math.floor(absolute / QUESTIONS_PER_SECTION), question = questionFor(section, absolute % QUESTIONS_PER_SECTION); return `${absolute + 1}. ${question.textEn}\n${question.textHi}\nAnswer: ${question.options[question.correctOption]}\n${question.explanationEn}\n${question.explanationHi}`; }).filter(Boolean).join("\n\n");
  const buttons = [] as ReturnType<typeof inlineButton>[]; if (page > 0) buttons.push(inlineButton("Previous", `test:key:${page - 1}`)); if (offset + 5 < 100) buttons.push(inlineButton("Next", `test:key:${page + 1}`));
  await ctx.editMessageText(`Answer key ${offset + 1}–${Math.min(offset + 5, 100)}\n\n${list}`, { reply_markup: inlineKeyboard([buttons, [inlineButton("Results", "test:results")]]) });
});
composer.callbackQuery("test:results", async (ctx) => { await ctx.answerCallbackQuery(); const attempt = attemptOf(ctx); if (!attempt?.completedAt) { await ctx.editMessageText("Finish a mock test first to see results."); return; } await ctx.editMessageText(`Your total score is ${scoreFor(attempt)} / ${100 * attempt.settings.correctScore}. Keep practising — every section you review builds confidence.`, { reply_markup: inlineKeyboard([[inlineButton("View answer key", "test:key:0")], [inlineButton("Back to menu", "menu:main")]]) }); });
composer.on("message:text", async (ctx, next) => { const attempt = attemptOf(ctx); if (!attempt || attempt.status !== "active") return next(); const value = ctx.message.text.trim(); if (!/^[1-4]$/.test(value)) { await ctx.reply("Choose an answer with the buttons, or send a number from 1 to 4."); return; } if (sectionExpired(attempt)) { await ctx.reply("Time is up for this section. Tap Start mock test to see your saved progress."); return; } const question = questionFor(attempt.section, attempt.question); attempt.answers = attempt.answers.filter((answer) => answer.questionId !== question.id); attempt.answers.push({ questionId: question.id, selected: Number(value) - 1, answeredAt: now().toISOString() }); attempt.question += 1; save(ctx, attempt); await ctx.reply("Your answer is saved. Tap the question buttons to continue."); });
export default composer;
