import { getCollection, type CollectionEntry } from 'astro:content';
import { discoverNotes } from './discovery.mjs';
export { readingMinutes } from './discovery.mjs';

export type NoteRecord = Awaited<ReturnType<typeof discoverNotes>>[number] & {
  entry: CollectionEntry<'notes'>;
};

export interface NoteGroup {
  folder: string;
  title: string;
  notes: NoteRecord[];
}

export async function getCatalogue() {
  const sources = await discoverNotes();
  const entries = new Map((await getCollection('notes')).map(entry => [entry.id, entry]));
  const notes: NoteRecord[] = sources.map(source => {
    const entry = entries.get(source.id);
    if (!entry) throw new Error('Note not loaded: ' + source.sourcePath);
    return { ...source, entry };
  });
  if (entries.size !== notes.length) throw new Error('Content loader and note discovery disagree.');

  const groups = new Map<string, NoteGroup>();
  for (const note of notes) {
    let group = groups.get(note.folder);
    if (!group) {
      group = { folder: note.folder, title: note.folderTitle, notes: [] };
      groups.set(note.folder, group);
    }
    group.notes.push(note);
  }

  return {
    notes,
    groups: [...groups.values()],
    introduction: notes.find(note => note.isIntroduction) ?? notes[0]
  };
}
