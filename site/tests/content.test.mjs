import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import { createMarkdownProcessor, rehypeHeadingIds } from '@astrojs/markdown-remark';
import { discoverNotes, describeNote, orderAndValidate, REPO_ROOT } from '../src/lib/discovery.mjs';
import { linkNotes, normalizeHeadings, readerElements, attachmentsFromTree, resolveAttachment } from '../src/lib/markdown.mjs';
import { BASE_PATH } from '../src/lib/config.mjs';

async function fixture(run) {
  const temporaryDirectory = path.resolve(tmpdir());
  const root = await mkdtemp(path.join(temporaryDirectory, 'saa-c03-content-'));
  try {
    await run(root);
  } finally {
    if (path.dirname(root) !== temporaryDirectory || !path.basename(root).startsWith('saa-c03-content-')) {
      throw new Error('Invalid fixture cleanup path');
    }
    await rm(root, { recursive: true, force: true });
  }
}

test('includes numbered Markdown basenames in visible notes folders', async () => fixture(async root => {
  const included = [
    '00 - A - Course Information.md',
    '02Core.md',
    '10 - Storage.md',
    '01 - Networking/02 - VPC.MD',
    '01 - Networking/Subnets/23-Route tables.md',
    '99 - Review/02 - VPC.md'
  ];
  const excluded = [
    'README.md',
    '9 - A single digit.md',
    '01 - Networking/Overview.md',
    '.github/98 - Workflow.md',
    'site/97 - Generated.md',
    '01 - Networking/.hidden/96 - Private.md'
  ];
  for (const name of [...included, ...excluded]) {
    const source = path.join(root, name);
    await mkdir(path.dirname(source), { recursive: true });
    await writeFile(source, '# Notes\n\nA source paragraph.');
  }

  const notes = await discoverNotes(root);
  assert.deepEqual(notes.map(note => note.sourcePath), included);
  assert.equal(notes[0].title, 'Course Information');
  assert.equal(notes[0].isIntroduction, true);
  assert.equal(notes[3].folderTitle, 'Networking');
  assert.equal(notes[3].route, '/notes/01-networking/02-vpc/');
  assert.equal(notes[4].folderTitle, 'Networking / Subnets');
  assert.match(notes[4].sourceUrl, /01%20-%20Networking\/Subnets\/23-Route%20tables\.md$/);
  assert.equal(notes[5].route, '/notes/99-review/02-vpc/');
}));

test('reports both filenames when notes would share a route', () => {
  const notes = [describeNote('01 - Same Topic.md', ''), describeNote('01 - Same-Topic.md', '')];
  assert.throws(() => orderAndValidate(notes), /Route collision: 01 - Same Topic\.md and 01 - Same-Topic\.md/);
});

test('normalizes heading hierarchy without changing content or fragment IDs', async () => {
  const source = '# Repeated\n\n## Subsection\n\nUnicode: 云 ☁ **important**.\n\n# Repeated\n\n###### Deep heading\n\n| A | B |\n| - | - |\n| x | y |';
  const renderer = await createMarkdownProcessor({
    remarkPlugins: [normalizeHeadings],
    rehypePlugins: [rehypeHeadingIds, readerElements],
    syntaxHighlight: false
  });
  const { metadata, code } = await renderer.render(source);
  assert.deepEqual(metadata.headings.map(({ depth, slug }) => [depth, slug]), [
    [2, 'repeated'], [3, 'subsection'], [2, 'repeated-1'], [6, 'deep-heading']
  ]);
  assert.doesNotMatch(code, /<h1/);
  assert.match(code, /class="heading-anchor"/);
  assert.match(code, /Unicode: 云 ☁/);
  assert.match(code, /class="table-scroll"/);
});

test('headings already below H1 keep their hierarchy', async () => {
  const renderer = await createMarkdownProcessor({ remarkPlugins: [normalizeHeadings], syntaxHighlight: false });
  const { metadata } = await renderer.render('## Section\n\n### Detail');
  assert.deepEqual(metadata.headings.map(heading => heading.depth), [2, 3]);
});

test('resolves encoded and reference-style note links relative to nested source notes', async () => {
  const parser = unified().use(remarkParse).use(linkNotes);
  const source = '[VPC](./02%20-%20VPC.md?mode=review#overview)\n\n'
    + '[Course information][intro]\n\n'
    + '[AWS](https://docs.aws.amazon.com/example.md)\n\n'
    + '[intro]: ../00%20-%20A%20-%20Course%20Information.md#exam';
  const tree = await parser.run(parser.parse(source), { path: path.join(REPO_ROOT, '01 - Networking/01 - Overview.md') });
  const inline = tree.children.filter(node => node.type === 'paragraph').map(node => node.children[0].url);
  const definition = tree.children.find(node => node.type === 'definition');
  assert.equal(inline[0], BASE_PATH + 'notes/01-networking/02-vpc/?mode=review#overview');
  assert.equal(inline[2], 'https://docs.aws.amazon.com/example.md');
  assert.equal(definition.url, BASE_PATH + 'notes/00-a-course-information/#exam');
});

test('publishes only referenced images and preserves case, spaces, and Unicode', async () => fixture(async root => {
  await mkdir(path.join(root, '01 - Networking', 'Attachments'), { recursive: true });
  await writeFile(path.join(root, '01 - Networking', 'Attachments', 'Cloud 图.PNG'), 'fixture');
  const source = path.join(root, '01 - Networking', '01 - Test.md');
  const quote = String.fromCharCode(96);
  const tree = unified().use(remarkParse).parse('![Diagram](./Attachments/Cloud%20%E5%9B%BE.PNG)\n\n'
    + '![Reference][cloud]\n\n[cloud]: ./Attachments/Cloud%20%E5%9B%BE.PNG\n\n'
    + quote + '![not an image](missing.png)' + quote);
  const assets = await attachmentsFromTree(tree, source, root);
  assert.equal(assets.length, 2);
  assert.equal(assets[0].url, BASE_PATH + '01%20-%20Networking/Attachments/Cloud%20%E5%9B%BE.PNG');
  assert.equal(resolveAttachment('https://example.com/image.png', source, root), null);
}));

test('invalid attachment paths identify the source note', async () => fixture(async root => {
  const source = path.join(root, '01 - Test.md');
  const tree = unified().use(remarkParse).parse('![Missing](./Attachments/Absent.png)');
  await assert.rejects(attachmentsFromTree(tree, source, root), /Missing attachment in 01 - Test\.md/);
  assert.throws(() => resolveAttachment('../outside.png', source, root), /outside the study note paths in 01 - Test\.md/);
  assert.throws(() => resolveAttachment('./.git/config', source, root), /outside the study note paths/);
}));
