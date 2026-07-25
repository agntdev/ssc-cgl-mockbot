/** Core SSC CGL test rules. The clock is replaceable by tests. */
export type SectionKey = "reasoning" | "general_awareness" | "quantitative" | "english";
export interface TestSettings { sectionMinutes: number; correctScore: number; }
export interface Answer { questionId: string; selected: number; answeredAt: string; }
export interface Attempt {
  userId: number; status: "active" | "completed" | "abandoned"; section: number; question: number;
  sectionStartedAt: string; startedAt: string; completedAt?: string; answers: Answer[]; settings: TestSettings;
}
export interface Question {
  id: string; textEn: string; textHi: string; options: string[]; correctOption: number;
  explanationEn: string; explanationHi: string; topic: string; difficulty: string;
}
export const SECTIONS: ReadonlyArray<{ key: SectionKey; name: string; hindi: string }> = [
  { key: "reasoning", name: "General Intelligence & Reasoning", hindi: "सामान्य बुद्धिमत्ता एवं तर्कशक्ति" },
  { key: "general_awareness", name: "General Awareness", hindi: "सामान्य जागरूकता" },
  { key: "quantitative", name: "Quantitative Aptitude", hindi: "मात्रात्मक योग्यता" },
  { key: "english", name: "English Comprehension", hindi: "अंग्रेज़ी समझ" },
];
export const DEFAULT_SETTINGS: TestSettings = { sectionMinutes: 35, correctScore: 2 };
export const QUESTIONS_PER_SECTION = 25;
let clock: () => Date = () => new Date();
export const now = (): Date => clock();
export const setClockForTest = (replacement?: () => Date): void => { clock = replacement ?? (() => new Date()); };

const awareness: ReadonlyArray<[string, string, string, string]> = [
  ["What is the capital of India?", "भारत की राजधानी क्या है?", "New Delhi", "नई दिल्ली"], ["Which planet is known as the Red Planet?", "किस ग्रह को लाल ग्रह कहा जाता है?", "Mars", "मंगल"], ["Who wrote the Indian national anthem?", "भारतीय राष्ट्रगान किसने लिखा?", "Rabindranath Tagore", "रवीन्द्रनाथ टैगोर"], ["The Constitution of India came into effect on?", "भारत का संविधान कब लागू हुआ?", "26 January 1950", "26 जनवरी 1950"], ["Which is the longest river in India?", "भारत की सबसे लंबी नदी कौन-सी है?", "Ganga", "गंगा"], ["The Sun rises in the?", "सूर्य किस दिशा में उगता है?", "East", "पूर्व"], ["Which organ pumps blood in the body?", "शरीर में रक्त कौन-सा अंग पंप करता है?", "Heart", "हृदय"], ["What is the chemical symbol for gold?", "सोने का रासायनिक प्रतीक क्या है?", "Au", "Au"], ["Which is the largest ocean?", "सबसे बड़ा महासागर कौन-सा है?", "Pacific Ocean", "प्रशांत महासागर"], ["Who is called the Father of the Nation in India?", "भारत में राष्ट्रपिता किसे कहा जाता है?", "Mahatma Gandhi", "महात्मा गांधी"], ["How many states of matter are commonly taught?", "पदार्थ की सामान्यतः कितनी अवस्थाएँ पढ़ाई जाती हैं?", "Three", "तीन"], ["Which gas do plants absorb?", "पौधे कौन-सी गैस अवशोषित करते हैं?", "Carbon dioxide", "कार्बन डाइऑक्साइड"], ["The Taj Mahal is in which city?", "ताजमहल किस शहर में है?", "Agra", "आगरा"], ["Which is the national animal of India?", "भारत का राष्ट्रीय पशु कौन-सा है?", "Tiger", "बाघ"], ["Who discovered gravity?", "गुरुत्वाकर्षण की खोज किसने की?", "Isaac Newton", "आइज़ैक न्यूटन"], ["Which vitamin is made in sunlight?", "धूप से कौन-सा विटामिन बनता है?", "Vitamin D", "विटामिन D"], ["The largest continent is?", "सबसे बड़ा महाद्वीप कौन-सा है?", "Asia", "एशिया"], ["What is the currency of Japan?", "जापान की मुद्रा क्या है?", "Yen", "येन"], ["Which freedom fighter was known as Netaji?", "किस स्वतंत्रता सेनानी को नेताजी कहा जाता है?", "Subhas Chandra Bose", "सुभाष चंद्र बोस"], ["The study of plants is called?", "पौधों के अध्ययन को क्या कहते हैं?", "Botany", "वनस्पति विज्ञान"], ["Which is the smallest prime number?", "सबसे छोटी अभाज्य संख्या कौन-सी है?", "2", "2"], ["India's national sport in many exam syllabi is?", "कई परीक्षा पाठ्यक्रमों में भारत का राष्ट्रीय खेल क्या माना जाता है?", "Hockey", "हॉकी"], ["Which metal is liquid at room temperature?", "कमरे के तापमान पर कौन-सी धातु द्रव होती है?", "Mercury", "पारा"], ["The Earth completes one rotation in?", "पृथ्वी एक घूर्णन कितने समय में पूरा करती है?", "24 hours", "24 घंटे"], ["Which part of a plant absorbs water?", "पौधे का कौन-सा भाग पानी सोखता है?", "Roots", "जड़ें"],
];
const choices = (correct: string, a: string, b: string, c: string): string[] => [correct, a, b, c];
export function questionFor(section: number, index: number): Question {
  const key = SECTIONS[section].key, id = `${key}-${index + 1}`;
  if (key === "general_awareness") { const [en, hi, answer, hiAnswer] = awareness[index]; return { id, textEn: en, textHi: hi, options: choices(`${answer} / ${hiAnswer}`, "Kolkata / कोलकाता", "Mumbai / मुंबई", "Chennai / चेन्नई"), correctOption: 0, explanationEn: `The correct answer is ${answer}.`, explanationHi: `सही उत्तर ${hiAnswer} है।`, topic: "General awareness", difficulty: "basic" }; }
  if (key === "quantitative") { const a = index + 11, b = index + 4, answer = a + b; return { id, textEn: `What is ${a} + ${b}?`, textHi: `${a} + ${b} कितना है?`, options: choices(String(answer), String(answer - 1), String(answer + 1), String(answer + 2)), correctOption: 0, explanationEn: `${a} + ${b} = ${answer}.`, explanationHi: `${a} + ${b} = ${answer}।`, topic: "Arithmetic", difficulty: "basic" }; }
  if (key === "reasoning") { const start = index + 2, answer = start + 6; return { id, textEn: `Find the next number: ${start}, ${start + 2}, ${start + 4}, __`, textHi: `अगली संख्या ज्ञात करें: ${start}, ${start + 2}, ${start + 4}, __`, options: choices(String(answer), String(answer + 1), String(answer - 1), String(answer + 2)), correctOption: 0, explanationEn: "The sequence increases by 2 each time.", explanationHi: "श्रृंखला हर बार 2 से बढ़ती है।", topic: "Number series", difficulty: "basic" }; }
  const words: ReadonlyArray<[string, string, string, string]> = [["The sun ___ in the east.", "सूर्य पूर्व में ___।", "rises", "उगता है"], ["She ___ to school every day.", "वह हर दिन स्कूल ___।", "goes", "जाती है"], ["They ___ playing football.", "वे फुटबॉल खेल ___ हैं।", "are", "रहे"], ["I ___ a book yesterday.", "मैंने कल एक किताब ___।", "read", "पढ़ी"], ["He is ___ honest person.", "वह ___ ईमानदार व्यक्ति है।", "an", "एक"]];
  const [en, hi, answer, hiAnswer] = words[index % words.length];
  return { id, textEn: en, textHi: hi, options: choices(answer, "is", "were", "has"), correctOption: 0, explanationEn: `“${answer}” completes the sentence correctly.`, explanationHi: `“${hiAnswer}” वाक्य को सही बनाता है।`, topic: "Grammar", difficulty: "basic" };
}
export function scoreFor(attempt: Attempt, section?: number): number { return attempt.answers.filter((answer) => { const [key, n] = answer.questionId.split("-"); const current = SECTIONS.findIndex((s) => s.key === key); return (section === undefined || current === section) && answer.selected === questionFor(current, Number(n) - 1).correctOption; }).length * attempt.settings.correctScore; }
export function sectionExpired(attempt: Attempt): boolean { return now().getTime() >= new Date(attempt.sectionStartedAt).getTime() + attempt.settings.sectionMinutes * 60_000; }
