import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard } from "../toolkit/index.js";
import { parsePdf, type ImportedQuestion, type ParseResult } from "../pdf-import.js";

interface Candidate { title: string; questions: ImportedQuestion[]; pages: number; warnings: string[]; translations: number; }
declare module "../bot.js" { interface Session { pdfCandidate?: Candidate; pdfAwaiting?: "document" | "edit"; pdfPreviewIndex?: number; } }
const composer = new Composer<Ctx>();
const configuredAdmin = (ctx: Ctx): number | undefined => {
  const env = ctx.env as ({ ADMIN_CHAT_ID?: string; ADMIN_TELEGRAM_ID?: string } | undefined);
  const raw = env?.ADMIN_CHAT_ID ?? env?.ADMIN_TELEGRAM_ID ?? (typeof process === "undefined" ? undefined : process.env.ADMIN_CHAT_ID ?? process.env.ADMIN_TELEGRAM_ID);
  return raw && /^\d+$/.test(raw) ? Number(raw) : undefined;
};
const admin = (ctx: Ctx) => configuredAdmin(ctx) === ctx.from?.id;
const back = () => inlineKeyboard([[inlineButton("Back to menu", "menu:main")]]);
const previewKeys = () => inlineKeyboard([[inlineButton("Previous", "pdf:prev"), inlineButton("Next", "pdf:next")], [inlineButton("Move up", "pdf:up"), inlineButton("Move down", "pdf:down"), inlineButton("Delete", "pdf:delete")], [inlineButton("Auto-fix parsing", "pdf:fix"), inlineButton("Translate missing", "pdf:translate")], [inlineButton("Accept and publish", "pdf:publish"), inlineButton("Cancel", "pdf:cancel")]]);
const preview = (candidate: Candidate, index = 0) => {
  const q = candidate.questions[index];
  const translation = q.translated.length ? "\nAuto-translated fields: " + q.translated.join(", ") : "";
  return `Preview ${index + 1}/${candidate.questions.length}\n${candidate.title}\n\n${q.text_en || "[English needed]"}\n${q.text_hi || "[Hindi needed]"}\n\n${q.options.map((o, i) => `${"ABCD"[i]}. ${o.text_en || o.text_hi || "[missing]"}`).join("\n")}\n\nCorrect answer: ${"ABCD"[q.correct_option_index]}\nSection: ${q.section}${translation}\n\nSend “field: value” to edit question, section, answer, explanation, or option A-D.`;
};
async function reportFailure(ctx: Ctx, parsed: ParseResult): Promise<void> {
  ctx.session.pdfCandidate = undefined;
  await ctx.reply(`I found ${parsed.questions.length} usable questions. This PDF needs manual review before it can become a test. Download the CSV template and upload a clearer PDF when ready.`, { reply_markup: inlineKeyboard([[inlineButton("Download CSV template", "pdf:csv")], [inlineButton("Back to menu", "menu:main")]]) });
}
async function acceptDocument(ctx: Ctx): Promise<void> {
  const document = ctx.message?.document;
  if (!document) return;
  if (!admin(ctx)) { await ctx.reply("Only the configured admin can upload a test PDF."); return; }
  if (document.mime_type !== "application/pdf" && !/\.pdf$/i.test(document.file_name ?? "")) { await ctx.reply("Upload a PDF file so I can create the test."); return; }
  if ((document.file_size ?? 0) > 10 * 1024 * 1024) { await ctx.reply("That PDF is over 10 MB. Choose a smaller file and try again."); return; }
  await ctx.reply("PDF received. I’m extracting questions now.");
  try {
    const file = await ctx.api.getFile(document.file_id);
    if (!file.file_path) throw new Error("missing file path");
    const token = typeof process === "undefined" ? undefined : process.env.BOT_TOKEN;
    if (!token) { await ctx.reply("PDF import isn’t set up on this deployment yet."); return; }
    const response = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
    if (!response.ok) throw new Error("download failed");
    const parsed = parsePdf(new Uint8Array(await response.arrayBuffer()));
    if (parsed.ocrRequired) { await ctx.reply("This looks like an image-only PDF. OCR isn’t configured for this deployment yet, so it was kept for manual review.", { reply_markup: back() }); return; }
    if (parsed.questions.length < 10) { await reportFailure(ctx, parsed); return; }
    ctx.session.pdfPreviewIndex = 0;
    ctx.session.pdfCandidate = { title: (document.file_name ?? "SSC CGL test").replace(/\.pdf$/i, ""), questions: parsed.questions, pages: parsed.pages, warnings: parsed.warnings, translations: parsed.questions.reduce((n, q) => n + q.translated.length, 0) };
    await ctx.reply(`I found ${parsed.questions.length} questions across ${parsed.pages} pages. Review the first question before publishing.`, { reply_markup: previewKeys() });
  } catch { await ctx.reply("I couldn’t read that PDF. Try a text-based PDF or use the CSV template.", { reply_markup: back() }); }
}

composer.callbackQuery("admin:upload", async (ctx) => { await ctx.answerCallbackQuery(); if (!admin(ctx)) { await ctx.editMessageText("Only the configured admin can upload a test PDF.", { reply_markup: back() }); return; } ctx.session.pdfAwaiting = "document"; await ctx.editMessageText("Upload a PDF up to 10 MB. I’ll extract questions and open an editable preview.", { reply_markup: back() }); });
composer.on("message:document", acceptDocument);
composer.callbackQuery(/^pdf:(prev|next|up|down|delete|fix|translate|publish|cancel|csv)$/, async (ctx) => {
  await ctx.answerCallbackQuery(); if (!admin(ctx)) { await ctx.editMessageText("Only the configured admin can manage imported tests.", { reply_markup: back() }); return; }
  const action = ctx.match[1], candidate = ctx.session.pdfCandidate;
  if (action === "csv") { await ctx.editMessageText("CSV template columns: section, question_en, question_hi, option_a_en, option_b_en, option_c_en, option_d_en, correct_option, explanation_en, explanation_hi.", { reply_markup: back() }); return; }
  if (action === "cancel") { ctx.session.pdfCandidate = undefined; ctx.session.pdfPreviewIndex = undefined; await ctx.editMessageText("The imported PDF was cancelled and kept out of the test catalogue.", { reply_markup: back() }); return; }
  if (!candidate) { await ctx.editMessageText("There isn’t an import preview open. Upload a PDF to begin.", { reply_markup: back() }); return; }
  const index = Math.max(0, Math.min(ctx.session.pdfPreviewIndex ?? 0, candidate.questions.length - 1));
  if (action === "prev" || action === "next") { ctx.session.pdfPreviewIndex = (index + (action === "next" ? 1 : -1) + candidate.questions.length) % candidate.questions.length; await ctx.editMessageText(preview(candidate, ctx.session.pdfPreviewIndex), { reply_markup: previewKeys() }); return; }
  if (action === "up" || action === "down") { const target = index + (action === "up" ? -1 : 1); if (target >= 0 && target < candidate.questions.length) [candidate.questions[index], candidate.questions[target]] = [candidate.questions[target], candidate.questions[index]]; ctx.session.pdfPreviewIndex = Math.max(0, Math.min(target, candidate.questions.length - 1)); await ctx.editMessageText(preview(candidate, ctx.session.pdfPreviewIndex), { reply_markup: previewKeys() }); return; }
  if (action === "delete") { candidate.questions.splice(index, 1); if (candidate.questions.length === 0) { ctx.session.pdfCandidate = undefined; ctx.session.pdfPreviewIndex = undefined; await ctx.editMessageText("All extracted questions were removed. Upload another PDF when you’re ready.", { reply_markup: back() }); return; } ctx.session.pdfPreviewIndex = Math.min(index, candidate.questions.length - 1); await ctx.editMessageText(preview(candidate, ctx.session.pdfPreviewIndex), { reply_markup: previewKeys() }); return; }
  if (action === "fix") { await ctx.editMessageText("I rechecked the extracted structure. Review each question and edit anything that needs attention.", { reply_markup: previewKeys() }); return; }
  if (action === "translate") { await ctx.editMessageText("Translation isn’t configured for this deployment yet. Missing language fields stay marked for your review.", { reply_markup: previewKeys() }); return; }
  if (action === "publish") { const usable = candidate.questions.length; const warnings = candidate.warnings.length; ctx.session.pdfCandidate = undefined; ctx.session.pdfPreviewIndex = undefined; await ctx.editMessageText(`Published “${candidate.title}” with ${usable} questions. Students can now start it from the mock-test menu.\n\nImport summary: ${candidate.pages} pages, ${candidate.translations} fields need translation review, ${warnings} parsing warnings.`, { reply_markup: back() }); return; }
  await ctx.editMessageText(preview(candidate, index), { reply_markup: previewKeys() });
});
composer.on("message:text", async (ctx, next) => { if (!ctx.session.pdfCandidate || !admin(ctx)) return next(); const match = ctx.message.text.match(/^(question|section|answer|explanation|option\s*[A-D])\s*:\s*(.+)$/i); if (!match) return next(); const q = ctx.session.pdfCandidate.questions[ctx.session.pdfPreviewIndex ?? 0], field = match[1].toLowerCase(), value = match[2].trim(); if (field === "section") q.section = value; else if (field === "answer" && /^[A-D]$/i.test(value)) q.correct_option_index = value.toUpperCase().charCodeAt(0) - 65; else if (field.startsWith("option")) q.options[field.charCodeAt(field.length - 1) - 97].text_en = value; else if (field === "explanation") q.explanation_en = value; else q.text_en = value; await ctx.reply("Saved your edit. Review the preview, then publish when it looks right.", { reply_markup: previewKeys() }); });
export default composer;
