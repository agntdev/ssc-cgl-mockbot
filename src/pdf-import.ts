/**
 * Small, dependency-free PDF text extractor and SSC question parser.  PDF text
 * operators are deliberately parsed conservatively: malformed files are never
 * executed, and image-only PDFs return an explicit OCR-required result.
 */
export interface ImportedOption { text_en: string; text_hi: string; }
export interface ImportedQuestion {
  text_en: string; text_hi: string; options: ImportedOption[]; correct_option_index: number;
  explanation_en: string; explanation_hi: string; section: string; page: number; raw_text: string;
  translated: string[];
}
export interface ParseResult { questions: ImportedQuestion[]; pages: number; ocrRequired: boolean; warnings: string[]; }

const sectionNames: Record<string, string> = {
  reasoning: "General Intelligence & Reasoning", "general awareness": "General Awareness",
  quant: "Quantitative Aptitude", quantitative: "Quantitative Aptitude", maths: "Quantitative Aptitude",
  english: "English Comprehension",
};
const decode = (value: string) => value.replace(/\\([nrt\\()])/g, (_, c: string) => ({ n: "\n", r: "\r", t: "\t", "\\": "\\", "(": "(", ")": ")" }[c] ?? c));
const hasHindi = (s: string) => /[\u0900-\u097F]/.test(s);
const withoutHindi = (s: string) => s.replace(/[\u0900-\u097F\s]/g, "").length === 0 ? "" : s;
const withoutEnglish = (s: string) => hasHindi(s) ? s : "";

/** Extract literal strings from uncompressed PDF content streams. */
export function extractPdfText(bytes: Uint8Array): { text: string; pages: number } {
  const raw = new TextDecoder("latin1").decode(bytes);
  const pages = Math.max(1, (raw.match(/\/Type\s*\/Page\b/g) ?? []).length);
  const parts: string[] = [];
  const literal = /\((?:\\.|[^\\)])*\)\s*(?:Tj|'|\")/g;
  for (const match of raw.matchAll(literal)) parts.push(decode(match[0].replace(/\s*(?:Tj|'|\")\s*$/, "").slice(1, -1)));
  const arrays = /\[(.*?)\]\s*TJ/gs;
  for (const match of raw.matchAll(arrays)) for (const bit of match[1].matchAll(/\((?:\\.|[^\\)])*\)/g)) parts.push(decode(bit[0].slice(1, -1)));
  return { text: parts.join("\n").replace(/\u0000/g, ""), pages };
}

export function parseQuestionText(text: string, pages = 1): ParseResult {
  const clean = text.replace(/\r/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const chunks = clean.split(/(?=^\s*(?:Q(?:uestion)?\s*)?\d+\s*[.)])/im).filter((x) => /^\s*(?:Q(?:uestion)?\s*)?\d+\s*[.)]/i.test(x));
  let activeSection = "General Intelligence & Reasoning";
  const warnings: string[] = [];
  const questions: ImportedQuestion[] = [];
  for (const chunk of chunks) {
    const header = Object.entries(sectionNames).find(([name]) => new RegExp(name, "i").test(chunk));
    if (header) activeSection = header[1];
    const optionMatches = [...chunk.matchAll(/^\s*\(?[A-Da-d]\)?\s*[:.)-]?\s*(.+)$/gm)];
    if (optionMatches.length < 4) { warnings.push("A question was skipped because it did not have four options."); continue; }
    const beforeOptions = chunk.slice(0, optionMatches[0].index).replace(/^\s*(?:Q(?:uestion)?\s*)?\d+\s*[.)]\s*/i, "").trim();
    const answerMatch = chunk.match(/(?:Answer|उत्तर)\s*[:：-]?\s*\(?([A-Da-d1-4])\)?/i);
    const explanationMatch = chunk.match(/(?:Explanation|स्पष्टीकरण)\s*[:：-]?\s*([\s\S]*)$/i);
    const correct = answerMatch ? (/[1-4]/.test(answerMatch[1]) ? Number(answerMatch[1]) - 1 : answerMatch[1].toUpperCase().charCodeAt(0) - 65) : -1;
    if (correct < 0 || correct > 3) { warnings.push("A question was skipped because its answer was missing."); continue; }
    const options = optionMatches.slice(0, 4).map((m) => m[1].trim());
    const translated: string[] = [];
    if (!hasHindi(beforeOptions)) translated.push("question_hi");
    if (!/[A-Za-z]/.test(beforeOptions)) translated.push("question_en");
    questions.push({
      text_en: withoutHindi(beforeOptions), text_hi: withoutEnglish(beforeOptions),
      options: options.map((o, i) => ({ text_en: withoutHindi(o), text_hi: withoutEnglish(o) })),
      correct_option_index: correct,
      explanation_en: explanationMatch ? withoutHindi(explanationMatch[1].trim()) : "",
      explanation_hi: explanationMatch ? withoutEnglish(explanationMatch[1].trim()) : "",
      section: activeSection, page: Math.min(pages, Math.max(1, questions.length + 1)), raw_text: chunk.trim(), translated,
    });
  }
  return { questions, pages, ocrRequired: questions.length === 0 && clean.length === 0, warnings };
}

export function parsePdf(bytes: Uint8Array): ParseResult {
  const extracted = extractPdfText(bytes);
  const parsed = parseQuestionText(extracted.text, extracted.pages);
  return { ...parsed, ocrRequired: parsed.questions.length === 0 && extracted.text.trim().length === 0 };
}
