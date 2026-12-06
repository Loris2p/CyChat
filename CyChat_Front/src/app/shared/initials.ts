export function getInitials(name: string, maxLetters = 2): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return '?';
  }

  const letters =
    words.length === 1
      ? Array.from(words[0]).slice(0, maxLetters)
      : words.slice(0, maxLetters).map((word) => Array.from(word)[0]);

  return letters.join('').toLocaleUpperCase();
}