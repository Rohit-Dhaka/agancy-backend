import { isCloudinaryUrl } from "../../config/cloudinary";
import { ValidationError } from "../../utils/app-error";

const MAX_DEPTH = 20;
const MAX_NODES = 5000;
const EMBED_HOSTS = new Set(["www.youtube.com", "www.youtube-nocookie.com", "player.vimeo.com"]);
const LINK_PROTOCOLS = new Set(["https:", "http:", "mailto:"]);

type Block = Record<string, unknown>;

const invalid = (message: string) => new ValidationError("Invalid content", [{ field: "content", message }]);
const isBlock = (value: unknown): value is Block => typeof value === "object" && value !== null && !Array.isArray(value);

function parseUrl(value: string, message: string): URL {
  try {
    return new URL(value);
  } catch {
    throw invalid(message);
  }
}

function checkHref(href: unknown): void {
  if (typeof href !== "string") return;
  if (href.startsWith("/") || href.startsWith("#")) return;

  const url = parseUrl(href, "A link in the content is not a valid URL");
  if (!LINK_PROTOCOLS.has(url.protocol)) throw invalid("Links must start with https://, http:// or mailto:");
}

function checkSrc(type: unknown, src: unknown): void {
  if (typeof src !== "string") return;

  if (type === "image") {
    if (!isCloudinaryUrl(src)) throw invalid("Images must be uploaded through the app");
    return;
  }

  const url = parseUrl(src, "An embed in the content has an invalid URL");
  if (url.protocol !== "https:" || !EMBED_HOSTS.has(url.hostname)) {
    throw invalid("Embeds are only allowed from YouTube and Vimeo");
  }
}

function walk(node: unknown, depth: number, state: { count: number }, visit: (block: Block) => void): void {
  if (depth > MAX_DEPTH) throw invalid("Content is nested too deeply");
  if (!isBlock(node)) throw invalid("Content has an invalid block");

  state.count += 1;
  if (state.count > MAX_NODES) throw invalid("Content is too large");

  visit(node);

  if (Array.isArray(node.content)) {
    for (const child of node.content) walk(child, depth + 1, state, visit);
  }
}

export function emptyDoc(): { type: "doc"; content: unknown[] } {
  return { type: "doc", content: [] };
}

export function assertSafeContent(content: unknown): void {
  walk(content, 0, { count: 0 }, (block) => {
    if (typeof block.type !== "string") throw invalid("Content has a block without a type");

    if (isBlock(block.attrs)) {
      checkSrc(block.type, block.attrs.src);
      checkHref(block.attrs.href);
    }

    if (Array.isArray(block.marks)) {
      for (const mark of block.marks) {
        if (isBlock(mark) && isBlock(mark.attrs)) checkHref(mark.attrs.href);
      }
    }
  });
}

export function extractText(content: unknown): string {
  const parts: string[] = [];
  try {
    walk(content, 0, { count: 0 }, (block) => {
      if (typeof block.text === "string") parts.push(block.text);
    });
  } catch {
    // Stored content is already checked. If it is broken, whatever was read so far is used.
  }
  return parts.join(" ");
}

export const wordCount = (text: string): number => text.split(/\s+/).filter(Boolean).length;

export const readingTimeMinutes = (text: string): number => Math.max(1, Math.ceil(wordCount(text) / 200));

export const hasContent = (content: unknown): boolean => extractText(content).trim().length > 0;