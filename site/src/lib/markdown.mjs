import path from 'node:path';
import { realpath, stat } from 'node:fs/promises';
import { describeNote, isNotePath, isSourcePath, REPO_ROOT } from './discovery.mjs';
import { withBase } from './config.mjs';

export function walk(node, visit) {
  visit(node);
  if (Array.isArray(node.children)) {
    for (const child of node.children) walk(child, visit);
  }
}

export function normalizeHeadings() {
  return tree => {
    let hasH1 = false;
    walk(tree, node => { if (node.type === 'heading' && node.depth === 1) hasH1 = true; });
    if (hasH1) {
      walk(tree, node => { if (node.type === 'heading') node.depth = Math.min(6, node.depth + 1); });
    }
  };
}

function resolveRelative(url, sourcePath, root) {
  if (!url || /^(?:[a-z][a-z\d+.-]*:|\/\/|[?#])/i.test(url)) return null;
  const [pathname] = url.split(/[?#]/);
  const decoded = decodeURIComponent(pathname);
  const absolute = decoded.startsWith('/')
    ? path.resolve(root, decoded.slice(1))
    : path.resolve(path.dirname(sourcePath), decoded);
  const relative = path.relative(root, absolute).split(path.sep).join('/');
  return { absolute, relative, suffix: url.slice(pathname.length) };
}

export function resolveAttachment(url, sourcePath, root = REPO_ROOT) {
  const target = resolveRelative(url, sourcePath, root);
  if (!target) return null;
  const note = path.relative(root, sourcePath);
  if (path.isAbsolute(target.relative) || !isSourcePath(target.relative)) {
    throw new Error('Image outside the study note paths in ' + note + ': ' + url);
  }

  const assetPath = target.relative.split('/').map(encodeURIComponent).join('/');
  return {
    absolute: target.absolute,
    relative: target.relative,
    url: withBase(assetPath) + target.suffix
  };
}

export async function attachmentsFromTree(tree, sourcePath, root = REPO_ROOT) {
  const assets = [];
  const imageDefinitions = new Set();
  walk(tree, node => {
    if (node.type === 'imageReference') imageDefinitions.add(node.identifier);
  });
  walk(tree, node => {
    if (node.type !== 'image' && !(node.type === 'definition' && imageDefinitions.has(node.identifier))) return;
    const asset = resolveAttachment(node.url, sourcePath, root);
    if (asset) assets.push({ ...asset, node });
  });

  const resolvedRoot = await realpath(root);
  for (const asset of assets) {
    let resolved;
    try {
      resolved = await realpath(asset.absolute);
      if (!(await stat(resolved)).isFile()) throw new Error('Expected a file');
    } catch {
      throw new Error('Missing attachment in ' + path.relative(root, sourcePath) + ': ' + asset.relative);
    }
    const relative = path.relative(resolvedRoot, resolved);
    if (path.isAbsolute(relative) || !isSourcePath(relative.split(path.sep).join('/'))) {
      throw new Error('Image outside the study note paths in ' + path.relative(root, sourcePath) + ': ' + asset.relative);
    }
    asset.absolute = resolved;
  }
  return assets;
}

export function publishImages() {
  return async (tree, file) => {
    const source = String(file.path || file.history?.[0] || '');
    for (const asset of await attachmentsFromTree(tree, source)) {
      asset.node.url = asset.url;
      if (asset.node.type === 'image' && !asset.node.alt) {
        asset.node.alt = path.basename(asset.relative).replace(/\.[^.]+$/, '').replaceAll('-', ' ');
      }
    }
  };
}

export function linkNotes() {
  return (tree, file) => {
    const source = String(file.path || file.history?.[0] || '');
    const linkDefinitions = new Set();
    walk(tree, node => {
      if (node.type === 'linkReference') linkDefinitions.add(node.identifier);
    });
    walk(tree, node => {
      if (node.type !== 'link' && !(node.type === 'definition' && linkDefinitions.has(node.identifier))) return;
      const target = resolveRelative(node.url, source, REPO_ROOT);
      if (target && !path.isAbsolute(target.relative) && isNotePath(target.relative)) {
        node.url = withBase(describeNote(target.relative, '').route) + target.suffix;
      }
    });
  };
}

export function readerElements() {
  return tree => {
    walk(tree, node => {
      if (node.type !== 'element') return;
      if (/^h[2-6]$/.test(node.tagName) && node.properties?.id) {
        const label = [];
        walk(node, part => { if (part.type === 'text') label.push(part.value); });
        node.children.push({
          type: 'element',
          tagName: 'a',
          properties: {
            href: '#' + node.properties.id,
            className: ['heading-anchor'],
            ariaLabel: 'Link to ' + label.join('')
          },
          children: []
        });
      }
      if (node.tagName === 'table' && !node.data?.readerWrapped) {
        const table = {
          ...node,
          properties: { ...node.properties },
          children: node.children,
          data: { readerWrapped: true }
        };
        node.tagName = 'div';
        node.properties = { className: ['table-scroll'], tabIndex: 0, role: 'region', ariaLabel: 'Scrollable table' };
        node.children = [table];
      }
    });
  };
}
