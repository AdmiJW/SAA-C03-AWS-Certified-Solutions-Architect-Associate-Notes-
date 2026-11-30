import { defineCollection } from 'astro:content';
import type { Loader } from 'astro/loaders';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { discoverNotes, isNotePath, REPO_ROOT } from './lib/discovery.mjs';

const noteLoader: Loader = {
  name: 'saa-study-notes',
  async load({ store, renderMarkdown, generateDigest, watcher, logger }) {
    async function refresh() {
      const notes = await discoverNotes();
      const currentIds = new Set(notes.map(note => note.id));
      for (const note of notes) {
        const digest = generateDigest(note.body);
        if (store.get(note.id)?.digest === digest) continue;
        const absolute = path.join(REPO_ROOT, note.sourcePath);
        const rendered = await renderMarkdown(note.body, { fileURL: pathToFileURL(absolute) });
        store.set({ id: note.id, data: {}, digest, rendered });
      }
      for (const id of store.keys()) {
        if (!currentIds.has(id)) store.delete(id);
      }
    }

    await refresh();
    if (!watcher) return;
    watcher.add(REPO_ROOT);
    let pending = Promise.resolve();
    watcher.on('all', (event, filename) => {
      if (event !== 'add' && event !== 'change' && event !== 'unlink') return;
      const relative = path.relative(REPO_ROOT, filename).split(path.sep).join('/');
      if (!isNotePath(relative)) return;
      pending = pending.then(refresh).catch(error => { logger.error(String(error)); });
    });
  }
};

export const collections = { notes: defineCollection({ loader: noteLoader }) };
