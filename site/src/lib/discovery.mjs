import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { REPOSITORY, SOURCE_BRANCH, INTRODUCTION_SOURCE } from './config.mjs';

// npm scripts and GitHub Actions run from site/, including bundled prerender code.
export const REPO_ROOT = path.resolve(process.cwd(), '..');
const byFilename = new Intl.Collator('en', { numeric: true });

/** @param {string} title */
export function slugify(title) {
  const slug = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return slug || createHash('sha256').update(title).digest('hex').slice(0, 12);
}

/** @param {string} sourcePath Forward-slash-separated path relative to the repository. */
export function isSourcePath(sourcePath) {
  const parts = sourcePath.split('/');
  return parts[0] !== 'site' && parts.every(part => part && !part.startsWith('.') && part !== 'node_modules');
}

/** @param {string} sourcePath */
export function isNotePath(sourcePath) {
  return isSourcePath(sourcePath) && /^[0-9]{2}.*\.md$/i.test(path.posix.basename(sourcePath));
}

/** @param {string} stem */
function displayName(stem) {
  return stem.replace(/^[0-9]{2}\s*-\s*(?:[a-z]\s*-\s*)?/i, '').trim() || stem;
}

/** @param {string} sourcePath @param {string} body */
export function describeNote(sourcePath, body) {
  if (!isNotePath(sourcePath)) throw new Error('Unsupported note filename: ' + sourcePath);
  const id = sourcePath.slice(0, -3);
  const parts = id.split('/');
  const stem = parts.pop() ?? id;
  const folder = parts.join('/');
  const title = displayName(stem);
  const slug = [...parts, stem].map(slugify).join('/');
  const paragraph = body.split(/\r?\n\r?\n/).map(block => block.trim())
    .find(block => block && !/^(#|[-*+]\s|\d+\.\s|\||>|!\[|\x60{3})/.test(block));
  const description = (paragraph ?? 'Study notes for ' + title + '.')
    .replace(/[\x60*_~]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim();

  return {
    id,
    sourcePath,
    folder,
    folderTitle: parts.map(displayName).join(' / ') || 'General',
    title,
    slug,
    route: '/notes/' + slug + '/',
    body,
    description: description.length > 170 ? description.slice(0, 167).trimEnd() + '…' : description,
    wordCount: body.trim().split(/\s+/).filter(Boolean).length,
    isIntroduction: sourcePath === INTRODUCTION_SOURCE,
    sourceUrl: REPOSITORY + '/blob/' + SOURCE_BRANCH + '/' + sourcePath.split('/').map(encodeURIComponent).join('/')
  };
}

/** @param {ReturnType<typeof describeNote>[]} notes */
export function orderAndValidate(notes) {
  const ordered = [...notes].sort((a, b) =>
    byFilename.compare(a.folder, b.folder) || byFilename.compare(a.sourcePath, b.sourcePath) ||
    a.sourcePath.localeCompare(b.sourcePath, 'en')
  );
  const routes = new Map();
  for (const note of ordered) {
    if (routes.has(note.route)) {
      throw new Error('Route collision: ' + routes.get(note.route) + ' and ' + note.sourcePath + ' resolve to ' + note.route);
    }
    routes.set(note.route, note.sourcePath);
  }
  return ordered;
}

/** @param {string} [root] */
export async function discoverNotes(root = REPO_ROOT) {
  const notes = [];

  /** @param {string} folder */
  async function discover(folder) {
    const entries = await readdir(path.join(root, folder), { withFileTypes: true });
    for (const entry of entries) {
      const sourcePath = folder ? folder + '/' + entry.name : entry.name;
      if (!isSourcePath(sourcePath)) continue;
      if (entry.isDirectory()) {
        await discover(sourcePath);
      } else if (entry.isFile() && isNotePath(sourcePath)) {
        const body = await readFile(path.join(root, sourcePath), 'utf8');
        notes.push(describeNote(sourcePath, body));
      }
    }
  }

  await discover('');
  return orderAndValidate(notes);
}

/** @param {number} words */
export function readingMinutes(words) {
  return Math.max(1, Math.round(words / 220));
}
