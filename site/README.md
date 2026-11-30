# SAA-C03 study site

The Astro site publishes Markdown files whose names begin with two digits, anywhere in the visible SAA-C03 note folders. Use standard Markdown links and keep referenced images with your notes inside this repository. Relative links are resolved from the note that contains them.

## Local preview

Use Node.js 24 to match GitHub Actions. From the repository root, run:

```powershell
cd site
npm ci
npm test
npm run check
npm run build
npm run preview
```

Open the project URL printed by Astro. The production build creates the Pagefind search index. Use `npm run dev` while editing the site or its notes.

## LiveSync preflight

On every device that checks out the website inside the synced Obsidian vault, verify these vault-relative patterns in Self-hosted LiveSync before checking out the site files or running the build:

```text
^02-领域知识/职业/(?:[^/]+/)*site(?:/|$)
^02-领域知识/职业/AWS\x20Certified\x20Solutions\x20Architect\x20Associate\x20\(SAA-C03\)/\.github(?:/|$)
```

Keep the existing rules and ensure both entries appear in **Selector → Normal Files → Non-Synchronising files** and **Selector → Hidden Files → Ignore patterns**. The site, dependencies, and generated output live under `site/`. `.github/` contains the deployment workflow. Study notes and their in-repo attachments remain eligible for LiveSync.

## Publishing

The repository's Pages source is **GitHub Actions**. A push to `master` builds and publishes the site, including pushes that change only notes. Pull requests to `master` validate the build. The workflow also supports manual dispatch from `master`.

Published address: https://admijw.github.io/SAA-C03-AWS-Certified-Solutions-Architect-Associate-Notes-/

## Hero artwork

`public/architecture-blueprint.webp` was created with the built-in ImageGen tool and exported as WebP.

<details>
<summary>ImageGen prompt</summary>

Create one polished landscape 4:3 hero illustration for an independent AWS Solutions Architect exam study website. Show a tactile isometric cloud infrastructure blueprint on deep ink-navy blueprint paper with a fine cyan drafting grid. Two adjacent subnet-like trays with etched perimeter lines hold a small collection of cobalt and pale-blue server blocks, a cloud-shaped component, a database cylinder, and paired amber accents. Trace thin teal and warm amber routes across the system to give a sense of connected layers and redundancy. Three-quarter isometric view, crisp geometry, soft studio shadows, balanced density, the main cluster centered with breathing room around all edges. Design the image as a clean, self-contained illustration that reads well at half a desktop screen and on mobile. Artwork only. Omit text, labels, numbers, official AWS marks, legends, hands, borders, watermarks, and web UI. Editorial 3D illustration with the visual clarity of a technical drawing.

</details>
