export function stripEmoji(s: string): string {
  return s
    .replace(/[\u{1F000}-\u{1FAFF}\u{2300}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{20E3}]/gu, "")
    .replace(/https?:\/\/[^\s)*]+|[*_]/g, (x) => (x.length > 1 ? x : "")) // знак «_» внутри ссылки трогать нельзя
    .replace(/\s{2,}/g, " ")
    .trim();
}
