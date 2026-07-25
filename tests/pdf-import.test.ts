import { describe, expect, it } from "vitest";
import { parsePdf, parseQuestionText } from "../src/pdf-import.js";

describe("PDF import parser", () => {
  it("extracts a text-based bilingual question with options and answer", () => {
    const text = "1. What is 2 + 2? 2 + 2 कितना है?\nA. 4 / चार\nB. 3 / तीन\nC. 5 / पांच\nD. 6 / छह\nAnswer: A\nExplanation: 2 + 2 = 4.";
    const parsed = parseQuestionText(text);
    expect(parsed.questions).toHaveLength(1);
    expect(parsed.questions[0]).toMatchObject({ correct_option_index: 0, text_en: expect.stringContaining("What is 2 + 2"), text_hi: expect.stringContaining("कितना") });
  });

  it("flags image-only PDFs for OCR instead of fabricating questions", () => {
    expect(parsePdf(new TextEncoder().encode("%PDF-1.7\n/Type /Page\nstream\nendstream"))).toMatchObject({ ocrRequired: true, questions: [] });
  });

  it("marks a missing language for admin review", () => {
    const parsed = parseQuestionText("1. Find the next number\nA. 8\nB. 9\nC. 10\nD. 11\nAnswer: A");
    expect(parsed.questions[0].translated).toContain("question_hi");
  });
});
