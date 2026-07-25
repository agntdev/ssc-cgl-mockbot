import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard, mainMenuItems } from "../toolkit/index.js";

// The /start handler renders the bot's MAIN MENU — the primary way users operate
// a button-first bot. A feature adds its own button by calling
// `registerMainMenuItem(...)` in its own `src/handlers/<slug>.ts`; this handler
// renders whatever is registered (plus a Help button), so you do NOT edit this
// file to add a feature. Send ONE message — no placeholder line above the menu.
const composer = new Composer<Ctx>();

function isAdmin(ctx: Ctx): boolean {
  const env = ctx.env as ({ ADMIN_CHAT_ID?: string; ADMIN_TELEGRAM_ID?: string } | undefined);
  const raw = env?.ADMIN_CHAT_ID ?? env?.ADMIN_TELEGRAM_ID ?? (typeof process === "undefined" ? undefined : process.env.ADMIN_CHAT_ID ?? process.env.ADMIN_TELEGRAM_ID);
  return !!raw && /^\d+$/.test(raw) && Number(raw) === ctx.from?.id;
}
function menu(ctx: Ctx) {
  const items = mainMenuItems().filter((item) => item.data !== "admin:upload");
  if (isAdmin(ctx)) items.push({ label: "Upload PDF", data: "admin:upload", order: 80 });
  const rows = [] as ReturnType<typeof inlineButton>[][];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2).map((item) => inlineButton(item.label, item.data)));
  rows.push([inlineButton("❓ Help", "menu:help")]);
  return inlineKeyboard(rows);
}

const WELCOME = "Prepare for your SSC CGL mock test. You’ll answer 100 bilingual questions in four timed sections. Tap Start mock test when you’re ready.";

composer.command("start", async (ctx) => {
  await ctx.reply(WELCOME, { reply_markup: menu(ctx) });
});

// "Back to menu" — re-render the main menu in place from any sub-view.
composer.callbackQuery("menu:main", async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.editMessageText(WELCOME, { reply_markup: menu(ctx) });
});

export default composer;
