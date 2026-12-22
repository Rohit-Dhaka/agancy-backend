// Works with any block shape, so it does not depend on the validation layer
type Block = { type: string; data: Record<string, unknown> };

const WORDS_PER_MINUTE = 200;

function countWords(value: unknown): number {
  return typeof value === "string" ? value.split(/\s+/).filter(Boolean).length : 0;
}

function blockWords(block: Block): number {
  switch (block.type) {
    case "paragraph":
    case "heading":
    case "quote":
      return countWords(block.data.text);
    case "list":
      return Array.isArray(block.data.items)
        ? block.data.items.reduce((sum: number, item: unknown) => sum + countWords(item), 0)
        : 0;
    // Code, images and embeds are skimmed, so they do not add reading time
    default:
      return 0;
  }
}

// Reading time in minutes, never less than 1
export function calculateReadingTime(blocks: Block[]): number {
  const words = blocks.reduce((sum, block) => sum + blockWords(block), 0);
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}