<!-- MODIFIED: README.md (version 2.5: one Notion row per brand, videos) -->
## Version 2.5: one Notion row per brand
- **One row per brand:** all cards of a brand share one details page, as annotated on the Figma `_assets` page. Each brand's row lists its cards in **Site ID**, e.g. `avis-web, avis-display-flow, avis-plp`.
- **Media column (version 2.8, was Video):** holds your card thumbnails AND the card videos/GIFs. The site sorts them by file type: `.mp4 .mov .webm .gif` → card motion, any other picture → card thumbnail. When Media has pictures they are the thumbnails; the Card column is only used for brands with no pictures in Media. `npm run notion:assets` never removes a file you added — it only replaces files named `<card id>` of the same kind.
- **Card and Video columns:** these hold one file per card, named after the card, e.g. `avis-plp.png` or `tacobell-night.mp4`. A file you add by hand goes to the card whose name or id is in the file name, e.g. `night-mode.mp4` → Taco Bell Night Mode. Other files go to the brand's cards in order.
- **Figma column:** a Figma link here shows the **Explore** section, with the file name from **Text** and the brand logo, and opens the file page.
- **Card titles:** these stay the Figma names. Notion **Text** is the Explore file name.
- **Videos:** these play by themselves on cards (while on screen), as the work-page hero, and in the same-brand row. Figma's API does not hand out video fill files, so put each MP4 into the brand row's **Media** column in Notion. Alternatively, add `"assets/videos/<id>.mp4": { "from": "~/path/clip.mp4" }` to `scripts/asset-manifest.json` and run `npm run notion:assets`.
- **Cleanup:** `npm run notion:assets` moves the extra per-card rows it created earlier to the Notion trash and fills each brand row.

<!-- MODIFIED: README.md (version 2.3: card pictures + videos uploaded into Notion) -->
## Put the assets into Notion (version 2.3)
`npm run notion:assets` copies every work's card picture and hover video into your Notion Book database. Notion then holds them, and the site pulls them from there.

1. Have both tokens ready:
   - **Figma:** `.figma-token` in the project folder (or the `FIGMA_TOKEN` variable). It's used to fetch files that aren't on your computer yet.
   - **Notion:** `notion.config.json`, as described in the Notion CMS section below.
2. In your Notion integration's **Capabilities**, tick Read, **Update** and **Insert** content.
3. Run `npm run notion:assets`. It will:
   - add **Card** (files), **Media** (files; an old **Video** column is still used if Media is missing) and **Site ID** (text) columns if they're missing;
   - write each work's id into **Site ID** on its Notion page;
   - create a page for each work that doesn't have one yet;
   - upload the picture to **Card** and the video to **Media** (your own files in Media are kept).
4. Open `http://localhost:3000/api/notion/refresh` and the site uses the Notion files.

Options:
- `--only=avis` processes only the works whose id contains "avis".
- `--force` replaces files already in Notion.
- `--dry` shows what would happen and changes nothing.

Notion's free plan allows files up to 5 MB, so larger videos need a paid workspace. Files over 20 MB are uploaded in parts automatically.

<!-- MODIFIED: README.md (version 2.2: Notion CMS, Figma-exact stacks, Details panel) -->
## Notion CMS (version 2.2)
Your Notion **Book** database is the content source: edit text, tags, details, credits, images and videos in Notion, and the site updates without any code changes. `projects.json` still holds the layout (Figma card sizes and order, agency stacks, books, the Info page).

**Setup (one time)**
1. Go to https://www.notion.so/my-integrations and click **New integration**. Name it "rws site", give it read access, and copy the **Internal Integration Secret**.
2. Open the Book database in Notion, then **⋯ > Connections > Connect to > rws site**.
3. Copy the database id. It is the 32-character part of the database link (`notion.so/<workspace>/<THIS-PART>?v=...`).
4. Create `notion.config.json` in the project folder. It is git-ignored and must never be shared or committed:
   `{ "token": "secret_xxx", "databaseId": "406154d1892580f1b4cfd532a0a9c005", "refreshMinutes": 5 }`
5. Run `npm start`. The server syncs at start and then every few minutes. After an edit, open `http://localhost:3000/api/notion/refresh` to update right away.
   - For static hosting with no Node server, run `npm run notion -- --bake` to write the Notion content into `projects.json`.

**How Notion maps to the site** (column names are not case sensitive, and every column is optional)

| Notion column | On the site |
|---|---|
| Projects (title) | Matched to a work by brand name. With more than one card of the same brand, the first card gets the content; add a **Site ID** column (e.g. `avis-plp`) to choose the card. |
| Text | Card subtitle |
| Pitch | Headline on the work page |
| Description | Description |
| Expertise | Tags |
| Industry | Industry chips |
| Clients | Clients |
| Role, Contribution, Delivery, Outcome, Tools (+ Skills) | Details rows |
| Credits | Format `Name/Company/Role, Name/Company/Role` |
| Card, Thumbnail or Cover (files column), or a child page named "Card" | Card picture |
| Media (files) | Thumbnails (pictures) + card motion (videos / GIFs) — version 2.8, was Video |
| Images in the page body (or in a child page named "Project") | Work-page gallery. Each image's caption becomes the dark caption box. |
| Publish | `Hidden` or `Archived` removes the work. A page that matches no existing work is **added** to the Work grid only when Publish = `Published`. Optional extras for new works: **Size** (tall, wide, portrait, landscape, square) and **Agency**. |

- Notion file links expire after an hour, so the server downloads each file once into `public/assets/notion/`.
- `public/data/notion-cache.json` keeps the last good sync, so the site still works if Notion is down.

<!-- MODIFIED: README.md (version 2.1: downloads images + videos with fresh Figma links) -->
## Downloading assets (version 2.1)
The old links in `asset-manifest.json` were short-lived Figma exports, so after about a week every one of them returned 404, images included. The manifest now stores where each asset is in Figma, and the script asks Figma for fresh links every time it runs.

1. In Figma, go to Settings > Security > Personal access tokens and generate a token with "File content: Read only".
2. Run `FIGMA_TOKEN=<token> npm run assets`, or save the token in a file named `.figma-token` in the project folder and run `npm run assets`.
   - Thumbnails go to `assets/projects/<id>.png` and videos to `assets/videos/<id>.mp4`.
   - Cards with only a video get a still frame rendered as their thumbnail.
   - Client logos go to `assets/clients/*.svg`.
3. If Figma won't hand out a video file, add the original clip to `asset-manifest.json` as `"assets/videos/<id>.mp4": { "from": "~/Downloads/clip.mp4" }` and run again.
4. Options: `--only=videos` downloads only the matching paths. `--legacy` also tries the old v04 links for the Nike page, books, tools and icons; those links have expired.

<!-- MODIFIED: README.md (version 2: Figma v05 295:381899) -->
# files.reiwatanabe.com — version 2

Version 1 = the v9 build (files-reiwatanabe-version1.zip). Version 2 follows Figma v05 (page "DEV", section 295:381899) and its annotations.

## What changed in version 2
- **Nav**: Work / Clients / Books / Info, no counts. Info accent `#bdbbc9` (`--color-utl-v03`).
- **Work**: 35 cards in the Figma order and sizes (750x1250, 1250x750, 810x1080, 1080x810, 900x900). The board is 6105 wide. The client pill, subtitle + arrow and tags always show. The pill searches that client.
- **Opening a work**: 900ms grow from the card while the board fades (uff.cfda.com reference). The page has a top header (pill, subtitle, tags, close), gallery captions (`gallery[].caption`) and a Details panel under the gallery. There is no bottom bar.
- **Clients**: one stack per agency (`agencies` in projects.json). Coming from Work, the cards fly into their stacks at 50% with no title. Pressing a stack searches that agency.
- **Books**: works tied to a book (`books[].projects`) stack under its cover. The prototype bar goes transparent while the prototype is in use.
- **Info** (NEW, `js/templates/rwsInfo.js`): bio, year sections (`info.years` — **placeholder years, please set**), then the Creation / Brand / Agency logo sections.

## Data to fill in (public/data/projects.json)
- The 13 works marked `"_v2": "NEW in version 2 ..."` need a thumbnail, video, gallery and details.
- `agencies[].years`: only Rei Watanabe ("12 Years") is known. The others show the work count.
- `info.years`: placeholders.
- `books[].projects`: Portfolio / Pitch / Deck are placeholders. Figma shows 9 books; 6 exist.
- Spaces (not on the v05 grid) moved to `_archived.projects`.

<!-- MODIFIED: README.md (v9: css/global.css is the single token file) -->
# files.reiwatanabe.com v04

1. `npm run assets` (= `node scripts/download-assets.js --force`) downloads every logo, card image, Nike page image, book sheet and tool icon from Figma into `public/assets/`. The links were exported on Oct 25, 2026 and expire around **Nov 1, 2026**.
   - Backup: if `rws-assets-bundle.bin` is in your Downloads folder, `npm run unpack` writes the same files without Figma.
2. Put one hover video per project in `public/assets/videos/<project-id>.mp4` (see the README in that folder).
3. `node server.js` opens http://localhost:3000 — `#/work`, `#/clients`, `#/books`; `#/file/<project-id>` previews a Figma file. Old `#/projects` / `#/works` links still work.

## Design tokens (v9)
`public/css/global.css` holds every style value; all other stylesheets only use its variables.
- **Colors** `--color-*` (Figma Light/RWS-* names), **fonts** `--font*`, **type styles** `--header-*`, `--title-*`, `--titleB-*`, `--titleM-*`, `--paragraph-*`, `--paragraphB-*`, `--label-*` (Figma text styles), plus `.rws-type-*` classes.
- **Spacers** `--spacer-hair` (1px), `--spacer-xs` (3px), `--spacer01`…`--spacer17` (5 → 300px).
- **Paddings** named after the Figma layers: `--padding-tab`, `--padding-tab-container`, `--padding-label`, `--padding-badge`, `--padding-badge-title`, `--padding-chip-*`, `--padding-pill`…
- **Sizes / radii / layers / motion / effects**: `--size-*`, `--radius-*`, `--z-*`, `--motion-*`, `--shadowm/l/s-box-shadow`.
- `js/global.js` reads motion + layout tokens from this file at boot (`RwsGlobal.apply()`), so change a value once in CSS and the scripts follow.
- Old `--rws-*` names still work (aliases at the bottom of the token block).

## What's new in v8
- One set of font sizes on every screen and device (12px chips/body, 14px tabs/pills/status, 70px/105px headings). Only the card board scales with the window now.
- Colours from Nav02 (ink #151615 on every accent, 1px #f1f3f6 tab outline, #f1f2f7 chips).
- Card hover: dark client pill, new arrow glyph, white tag pills.
- Search: the searched tag sits alone at the top-left; the chips only list tags tied to it.
- Mobile nav: tabs + chevron at the bottom; the chevron opens a tray of chips and pushes the page up.
- "Flip Phone": 15 labels, then stops; labels stay.

## What's new in v7
- Every tag (card hover tags, drawer pills, industry / tool / person / company chips) opens `#/search/<tag>`: Work, Agency and Brand sections; the nav only offers tags found in the results; the dark chip's × returns to Work.
- Books open their Figma prototype (`books[].prototype` in projects.json) with no controls. On a phone held upright the prototype shows as a band with "Flip Phone" labels (one every 100ms, each lives 1s); sideways it plays full screen.
- Mobile board scrolls in every direction (half-size cards, Figma 719:91620). Phones held sideways stay on the mobile layout.
- "Available for work" sits top-right on desktop and scrolls with the cards.
- Book hover can spill past its card and sits above the other cards.

## What's new in v6
- "Projects" → "Work" (label + route `#/work`; the page id stays `works`).
- Mobile layout (≤ 768px wide): tabs + status on top, one column of cards, chips fixed at the bottom, stacked project page + drawer.
- Opening a card scales it up to fill the screen (and back down into the card on close).
- Project page: 100px white bar (client pill, subtitle, tags, "+"); the drawer adds headline, description, industries, Details (incl. Tools) and Credits.
- Books: stacked-deck cards that fan out on hover, Process / Case Study / Portfolio / Pitch / Deck chips, dark placeholder page.
- Real client logos everywhere (card pills, Clients cards, drawer company chips).

## Structure
- `public/js/global.js` — every shared value (grid, colours, sizes, motion timing, mobile, open transition, ids, data urls)
- `public/js/rwsMotion.js` — staggered ON (left→right) / OFF (right→left) transitions
- `public/js/components/` — single pieces: `rwsChip`, `rwsTab`, `rwsCard`
- `public/js/modules/` — built from components: `rwsCanvas`, `rwsNav`, `rwsModal`, `rwsDrawer`
- `public/js/templates/` — screens: `rwsShell` (shared nav + board + modal + filters), `rwsLanding` (Work), `rwsClients` (Clients), `rwsBooks` (Books), `rwsFile` (Explore File)
- `public/js/rwsApp.js` — boot + desktop/mobile switch; `public/js/rwsLog.js` — console logger
- `public/css/` mirrors the same split: `global.css`, `components/`, `modules/`, `templates/`

Edit projects, tags, sectors, clients, books and credits in `public/data/projects.json`.

## Notion = CMS for cards (version 2.17)

- **Add a picture or video to a brand's Media column** → a NEW work card for that brand appears (Work, Brands, Agency, Info by Year), with the brand's Details page (Notion text, tags, credits, page-body gallery).
  - Picture + video with the same file name (`dreamforce-2025.png` + `dreamforce-2025.mp4`) = one card (picture = thumbnail, video plays).
  - The card's shape (tall / portrait / square / landscape / wide) comes from the picture's own size.
  - The card's title comes from the file name (`fsy-cuisine-thumbnail.png` → "Fsy Cuisine") — rename the file in Notion to change it.
  - A file named after an existing card id (`avis-web.png`) **replaces** that card's picture; a file named only `<brand>-thumbnail` is the brand's first card's thumbnail; a file whose words match a card's title goes to that card.
  - Remove the file in Notion → the card disappears on the next sync.
- **Add a new row** (a brand not on the site) → its Media files become cards. Added unless Publish is Hidden / Archived / Draft. Optional columns: **Logo** (files) for the brand logo, **Sector** for the nav chips.
- The server re-reads Notion every 2 minutes (`refreshMinutes` in notion.config.json), or right away at http://localhost:3000/api/notion/refresh. Reload the page to see new cards.

## Notion "Cards" database — edit every card in Notion (version 2.19)

Run once: `npm run notion:cards` (creates a **Cards** database next to your Book database, links it to the brand rows, saves `cardsDatabaseId` in notion.config.json and adds one row per card on the site, with its picture). Then:

1. **Open a card's row** in Cards — its property table:
   - **Card** — the card subtext ("Dreamforce 2025")
   - **Aspect Ratio** — 3x2 · 2x3 · 1x1 · 5x3 · 3x5
   - **Description** — image description, bottom-left of the Details page hero (25px in)
   - **Image** / **Video** — drop a new file to change the card's picture / video
   - **Brand** — the brand row whose Details page the card opens · **Publish** — Hidden removes the card
2. **New card**: add a row, fill Card, Brand, Image (+ Aspect Ratio, Description), leave **Site ID** empty.
3. Open http://localhost:3000/api/notion/refresh (or wait 2 minutes) and reload the site.

The brand row gets a linked **Cards** column, so from a brand you can open each of its cards.

### version 2.21 — Cards live INSIDE each brand row
`npm run notion:cards` now builds one card template and, inside every brand row page, a **Cards** database made from it — one card page per picture (2 pictures on a row = 2 cards). Open a brand row → its Cards list → click a card to change Image, Aspect Ratio, Card (subtext), Description. New card: add a row to that brand's Cards (Card + Image). Tip: set the Cards view to Gallery with "Card preview: Image".

## How to find, edit and add cards in Notion (version 2.22)

**Find a card**
1. Open the **Book** database in Notion.
2. Click a brand row (e.g. *Avis*) to open it as a page.
3. Scroll down the page: the **Cards** table lists one row per card on the site.
4. Click a card row (its name, e.g. *Luxury Car Rental*) — it opens with its settings table.

**Edit a card** (in that settings table)
- **Image** — click it, remove the old file, upload the new picture
- **Aspect Ratio** — pick 3x2 · 2x3 · 1x1 · 5x3 · 3x5
- **Card** (the page title) — the subtext next to the brand pill
- **Description** — the note bottom-left of the Details page
- **Publish** — Hidden takes the card off the site
- Leave **Site ID** and **Order** as they are

**Add a new card**
1. Open the brand row → its **Cards** table → click **+ New** at the bottom of the table.
2. Type the subtext as the title, add the **Image**, pick the **Aspect Ratio**, write a **Description**.
3. Leave **Site ID** empty — the site gives the card its id on the next sync.

**New brand**: add a row to Book (title = brand name, fill its text columns), open it, then run `npm run notion:cards` once to give it a Cards table (or copy a Cards table from another brand), and add cards as above.

**See it on the site**: open http://localhost:3000/api/notion/refresh (or wait 2 minutes), then reload the site.

**Duplicates** (a "<brand>-thumbnail" card next to the real card): `npm run notion:cards -- --merge` shows the plan; `npm run notion:cards -- --merge --confirm` moves each picture into its real card and hides the duplicate row (nothing is deleted).

## Notion structure (version 2.23 — Figma 448:339442 annotations)

**Book** database = one row per brand (the Details page):
- row title = the brand pill on every card ("books>avis: project name")
- **Text** = Details headline · **Description** = Details paragraph · **Expertise** = the card tags (top 3, same on every card of the brand)
- **Works** / **Media** columns = files (pictures / videos)

Inside each brand row: **"<Brand> Works"** database = one row per card:
| Column | What it does |
|---|---|
| **Name** | your label for the work ("Avis Homepage") |
| **Status** | Published = on the site · Drafts = not on the site |
| **Summary** | the card subtext next to the brand pill ("Luxury Car Rental") |
| **Aspect Ratio** | 3x2 · 2x3 · 1x1 · 5x3 · 3x5 |
| **Description** | bottom-left of the Details hero |
| **Media** | the card picture (+ a video) |
| Site ID / Order | filled by the script — leave them |

`npm run notion:cards` creates the Works database in every brand (or renames an existing "Cards" one to this layout — nothing deleted) and adds a row per picture. Add a card = **+ New** in the brand's Works table. A "<Brand> Works" sub-page holding the database also works.

Details page: the same-brand row shows the brand's OTHER published cards (not the one open); **Related** at the bottom is a carousel of other brands (same agency first, then a shared sector).


## Notion card pages — `npm run notion:works` (v2.24)

Adds one Notion page per card on the site, in the Figma 448:339584 layout:
**Book → brand row → page "<Brand> Works" → heading "Card" → database "<Brand> Works" → one row per card**
(Name · Status · Summary · Aspect Ratio · Description · Media · Site ID · Order).

1. `npm run notion:works -- --dry` — lists what it would make, changes nothing.
2. `npm run notion:works` — makes the pages and uploads each card's picture and video (`--no-media` skips uploads, `--only=avis` does one brand).
3. Open `http://localhost:3000/api/notion/refresh` to see the changes on the site.

Running it again is safe: cards whose Site ID already has a row are skipped. A brand that already has a "Cards"/"Works" database keeps it (renamed to the Works layout, nothing deleted). To fold duplicates left by earlier runs, use `npm run notion:cards -- --merge` (preview) and then `-- --merge --confirm`.

## Version 2.25 — image-only cards, new Books page, phone layouts, Notion "Book" database

**Site**
- Work cards show only the picture; the 3 tags fade in on hover (`G.card.showTitle: false` brings the client pill back).
- Books page (Figma 295:369340): one book per row, vertical scroll only. Move the pointer across a book to flip through its pages (left edge = front cover, right edge = back cover); moving away closes it again. Click opens the prototype. On a phone, drag a finger across the book.
  - Pages are `books[].steps` in `public/data/projects.json` — the AT&T book's 13 pictures (exported from Figma `ATT/Book/Pages` 485:65025) are in `public/assets/books/book-att-midfunnel/`.
  - A book without steps shows a closed book with its Figma thumbnail as the cover.
- Phones only (desktop unchanged), from the Figma 402px frames: Work cards at 25% in 2485px rows you can pan; Agency stacks in one centred column; Books one per row; status pill top-left; Details header floats over the picture with the tags and a dark round close button.

**Notion — `npm run notion:books`**
1. `npm run notion:books -- --dry` — shows what it would do.
2. `npm run notion:books` —
   - renames your brand database **Book → Work** (title only: same rows, same id, nothing else changes; `--no-rename` skips this),
   - makes a new **Book** database next to it with the same columns as Work (+ Site ID, Status, Prototype),
   - adds the row **AT&T** → page **AT&T Pages** → heading **Page** → database **AT&T Pages** with one row per page picture (Name, Status, Summary, Description, Media, Order),
   - saves `bookDatabaseId` in `notion.config.json`.
3. Open `http://localhost:3000/api/notion/refresh`.

Editing a book in Notion: **Book → AT&T → AT&T Pages**. Swap a picture in **Media**, change **Order** to move a page, set **Status = Drafts** to leave a page out. The **Prototype** column on the AT&T row is the Figma file the book opens. Running the script again only adds what is missing and never deletes anything.

## Version 2.26
- "Available for work" sits top-left on every screen; a searched tag (e.g. "Instrument ×") sits top-right.
- Work cards: picture only; on hover the light client pill + subtitle (top-left) and the 3 tags (bottom-left) fade in.
- Details page (Figma 295:374726): the header floats over the picture (light tags; the white bar comes back once you scroll). The image description stays bottom-left on screen while you scroll the hero, then leaves with it.
  - **Clients** (was "Related") shows only the names in the work's Notion **Clients** column: an agency shows as its Agency stack (click = search that agency), a brand as its logo cell.
  - **Explore** module (Figma 495:75961): grey panel + file card + "See the full project →". Hover lifts it; clicking opens the Figma file right there (page picker, zoom, full screen). `G.file.inline: false` = the old new-tab behaviour. Needs the Figma link in Notion.
- Info: the bio uses the same text style as "Info"; the logo sections at the bottom are off (`G.info.logoSections`).

## Version 2.27 — hover states (Figma 322:47174)
- Work card hover: dark client pill top-left + the 3 tags bottom-left; the subtitle is a small dark label that follows the cursor.
- Agency / Info stacks: hovering a thumbnail shows that work's subtitle next to the cursor; the stack's title pill turns dark.
- Books: the book's subtitle follows the cursor while you flip through it.
- NEW FILE `public/js/components/rwsCursorTip.js` (the label); settings in `global.js` → `cursorTip` (enabled, offsetX, offsetY).

## Version 2.27b — Details sections (Figma 295:374726, 2026-11-29)
- Three sections, 125px under each: 1. headline + intro + the brand's other work, 2. Details + Credits + Clients, 3. **Explore File** (75px title above the grey module).
- Clients: every client is a logo cell (agencies too) — default = the client's logo + a light pill under it; hover = the logo fades, that client's work rises in stacked (the work's subtitle follows the cursor) and the pill turns dark. A Notion Clients value like "ABG / Avis" is split by "/" into two clients.

## Version 2.28 — Details picture carousel (Figma 495:93892)
- The big picture on a Details page steps through the brand's cards (this card first). Pointer on the left half of the window: "‹ Previous" follows the cursor and the previous card peeks in the bottom-right corner at 25%; right half: "Next ›" and the next card. Click to move. Only the picture reacts.
- The label bottom-left of the picture is now the card's subtext (e.g. "Luxury Car Rentals") and changes with the picture. `G.hero.captionFrom: 'caption'` brings back the Notion Description.
- Settings: `global.js` → `hero` (carousel, previousLabel, nextLabel, peekScale, captionFrom).

## Going live — Vercel + GitHub + your GoDaddy domain (version 2.29)
- `vercel.json` + `api/projects.js` (NEW): Vercel serves `public/` and answers `/api/projects` by reading Notion live. Edits in Notion appear on the site within ~5 minutes — no code change, no redeploy.
- Files (pictures / videos) stay in Notion; the site uses Notion's links (`remoteFiles`). `public/assets/notion/` and `public/assets/videos-full/` are local-only (see `.gitignore` / `.vercelignore`).
- Vercel environment variables: `NOTION_TOKEN` (secret — paste it yourself), `NOTION_DATABASE_ID`, `NOTION_CARDS_DATABASE_ID` (if set in notion.config.json), `NOTION_BOOK_DATABASE_ID` (after `npm run notion:books`).
- `.github/workflows/keep-warm.yml` (NEW): pings the site every 20 min so the Notion copy stays fresh. Set the repo variable `SITE_URL` (e.g. `https://reiwatanabe.com`).
- Locally nothing changes: `npm start` still runs server.js with downloads into public/assets/notion.
- Security (version 2.29): `/api/projects` is read-only (GET/HEAD), ignores query strings (no cache-busting of Notion), never shows error details, sends no CORS headers; the Notion token exists only in Vercel's environment variables. `vercel.json` adds HTTPS-only (HSTS), nosniff, referrer and permissions headers. Only `public/` and `api/` are served — `scripts/` (the Notion write scripts) and `server.js` are never reachable on the live site.
- License: MIT for the code (`LICENSE`). The portfolio content (images, videos, text, logos) is © Rei Watanabe / the clients, all rights reserved.

## Version 2.30: Details hero matches Figma 495:93892
- The first picture keeps its full size (no crop). The 25% thumbnail of the previous / next card is now fixed bottom-right, 15px in (the same as the subtext bottom-left), stays on screen while you scroll, and leaves with the picture.
- The thumbnail plays the card's video (it showed a still before).
- The floating header shows only the dark client pill on the left (subtitle hidden on desktop); the light tags sit on the right and stay light while the header is over the picture (they used to turn black after 10px of scroll).
- Files: `public/css/modules/modal.css` (block "hero frame"), `public/js/modules/rwsModal.js` (peek track, video peek, header over hero), `public/css/global.css` (NEW token `--radius-peek`). Phones are unchanged.
- Search: the Agency section is removed (`public/js/global.js` search.sections), and only cards inside a section go on the board (`public/js/templates/rwsSearch.js`) — fixes brand logo cards piling up at the top-left over the Work results.

## Version 2.33: Notion runs the Books page + Explore thumbnails + one Figma file
- **Books = the Notion Book table.** Every Book row is a book: title = brand pill, Subtitle/Summary = subtitle, Type = book type, Prototype = the Figma prototype, optional Cover/Thumbnail; inside the row, "<Book> Pages" holds one row per page picture (Order, Status, Media). A new row = a new book, no code change. Drafts/Hidden rows are not shown. As soon as one book is published in Notion, the Books page shows only the Notion books. (`scripts/rwsNotion.js`)
- **Explore File picture** = the Work row's **Thumbnail** column (files). "Thumbnail" is no longer used as a card picture. (`scripts/rwsNotion.js`, `public/js/modules/rwsModal.js`, `public/css/modules/modal.css`)
- **Figma viewer:** no page selector (`public/js/global.js` file.designParams 'page-selector' 'false'); each project's Figma link opens its own page of wrei_figma.
- NEW `npm run notion:figma` (`scripts/notion-figma.js`): fills each Work row's Figma link with its wrei_figma page (`--dry`, `--overwrite`, `--only=`). Old links are backed up in `scripts/notion-figma-backup.json`.
- Version 2.34: a book's pages database now sits directly in its Book row (Book → AT&T → database "AT&T"), one level. `scripts/rwsNotion.js` reads any database in the row (the old "<Book> Pages" sub-page still works); `npm run notion:books` makes new books this way (`--two-level` for the old layout). A book is hidden when its Status or Publish column says Drafts / Hidden.

## Version 2.35: default Explore File card + Book report
- No Thumbnail in Notion → the Explore File card is the default design (Figma 535:106457): light card, brand logo in the middle in the brand colour, pressed in. Colour = Work row "Color" column (e.g. `#d4002a`), else `G.figmaThumb.brandColors` (public/js/global.js), else the logo's own colours. (`public/js/modules/rwsModal.js`, `public/css/modules/modal.css`, `scripts/rwsNotion.js`)
- `/api/projects` → `_notion.books` shows what the Book table produced (which books, how many pages).
- `npm run notion:figma`: + Bloqu page, Google → ChromeOS page.

## Version 2.36: Explore default card, client logos, favicon
- Explore File card without a Notion Thumbnail = Figma 537:65709 (light card + brand logo in the brand colour, pressed in); a brand with no logo file shows its name instead.
- Client logos now match without case / spaces / symbols ("Taco Bell" → Tacobell logo) and across every client name + the brand; `G.clientLogoAliases` for different names (FF01 → FF). (`public/js/templates/rwsShell.js`, `public/js/global.js`)
- Favicon = `public/assets/icons/favicon.svg` (+ favicon.png), description "Rei Watanabe | Visual Designer". (`public/index.html`)
- Brands with no logo in Figma yet (add to the Clients component + `public/assets/clients/` + `data.filters.clients`): Chase, Feeld, AMI, Robovac.

## Version 2.37: books, favicon set, one Media column, new brands
- Books: the card's own thumbnail was drawn under the book, so the closed cover showed through every open spread — hidden on the shelf (`public/css/components/card.css`). Book pages can be videos (`public/js/components/rwsCard.js`); pages read Media, then an old Video / Image column (`scripts/rwsNotion.js`).
- Favicon set from wrei_favicon.zip at the site root (favicon.svg / .ico / 96px png, apple-touch-icon, web-app-manifest 192 / 512, site.webmanifest). (`public/index.html`)
- NEW `npm run notion:media` (`scripts/notion-media.js`): Video-only columns are renamed Media; where both exist, Video files are copied into Media. Nothing is deleted — remove the reported Video columns by hand.
- New brand rows: any database inside a Work row is its cards (e.g. "Bloqu", "Dreamforce 2025"); Site IDs copied from another brand's row are ignored. `/api/projects` → `_notion.cards` lists what each card row produced.

## Version 2.38: Preview + ids from brand and work name
- Explore is now "Preview" (Figma 542:71685): default (card with a small shadow) → hover (module shadow) → press (card dark #2c2c2c while Figma's file loads) → loaded (the file inside the card, no shadows). No "See the full project" button. (`public/js/global.js` file.previewMode / previewButton, `public/js/modules/rwsModal.js`, `public/css/modules/modal.css`, `public/css/global.css`)
- Site ID is optional: a card row without one finds its card by brand + work name; a new card's id is always `<brand>-<work name>`. Brand rows match by their title. (`scripts/rwsNotion.js`)

## Version 2.39: wRoader + shuffled Work order
- NEW `public/js/components/wRoader.js`: card pictures / videos load only when on screen or one tile away (any direction, any scroll speed); until then the frame shows a colour by shape (3x2 #ffccaa, 2x3 #e59494, 1x1 #bbffc8, 5x3 #fee379, 3x5 #78a7ff — Figma 560:360322); loaded media fade in over 250ms, staggered. Settings: `G.wRoader` (public/js/global.js). Hooked in `rwsCard.js` (wLoad), started in `rwsApp.js`, styles in `card.css`.
- Work page: cards with a Notion "Order" number come first in that order; the rest are shuffled on each visit (`G.work.shuffle`, `rwsLanding.js`, `scripts/rwsNotion.js` → project.order).

## Version 2.40: the site is never blank
- Why it happened: Vercel keeps a ready copy of the Notion data for up to ~55 minutes. After a deploy (which empties it) or an hour without visitors, the first visitor waited 30–60s for the live Notion read — a blank page.
- `public/js/rwsApp.js`: the page waits at most `G.data.waitMs` (2.5s). Then it shows this browser's last copy (saved in localStorage) or the built-in `data/projects.json`, and reloads once with the live data when it arrives (only if the visitor has not touched the page yet).
- `public/index.html`: a 10-second guard — if nothing is on screen for any reason, a short "Reload" message shows instead of a blank page (`.rws-load-notice` in `public/css/global.css`).
- `.github/workflows/keep-warm.yml`: every 10 minutes and right after every Vercel deploy, retried 3 times.

## Version 2.41: wRoader loads the whole site at a steady pace
- One queue for every picture: what is on screen (or one tile away) first, up to 6 at once; then the rest of the page; then every picture of the other pages from the data (Agency, Books covers, Info …); book inside pages last. The background runs 3 at a time so a new screen always gets the slots first. Slow / data-saver connections skip the book inside pages. (`public/js/components/wRoader.js`, `G.wRoader.concurrency / backgroundConcurrency / backgroundDelayMs`, `rwsApp.js` → `wRoader.init().prefetch(data)`)

## Version 2.42: sized copies of every picture / video, stored in Notion
- NEW `npm run notion:variants` (`scripts/notion-variants.js`, needs ffmpeg: `brew install ffmpeg`): for every Media file in Work, Book and the databases inside their rows it adds seven columns — Original, Large Full, Large Thumbnail, Medium Full, Medium Thumbnail, Small Full, Small Thumbnail (Large = desktop, Medium = tablet, Small = phone). Pictures → WebP (GIF → animated WebP), videos → MP4 (thumbnails without sound); never upscaled. Rows already done are skipped (`--force` redoes, `--pictures` skips videos, `--only=`, `--dry`).
- The site uses them: `scripts/rwsNotion.js` → `data.media`; `wRoader.pick()` chooses Large (1280px+ wide), Medium (768px+) or Small, thumbnails on cards and full sizes on project pages and books (`rwsCard.js`, `rwsModal.js`). Files without copies keep using the original.
- `scripts/notion-media.js`: files already in Media are uploaded again when Video files are copied in (Notion does not accept its own file links back).
- Version 2.43: `notion:variants` no longer needs WebP inside ffmpeg (Homebrew's ffmpeg may not have it). It uses Google's WebP tools when installed (`brew install webp` → cwebp / gif2webp); otherwise pictures are saved as JPEG (PNG when they have see-through parts) and GIFs as smaller GIFs.
- Version 2.44: `notion:variants` puts sized copies only in the tables inside each project / book page (e.g. "Avis Works"), never in the top Work / Book tables, and removes the seven columns it had added to the top tables (Media and all other columns stay; "Original" stays if a row has files only there). In the inside tables the seven columns are placed right after Media at 120 px (Notion Views API). `--layout` only fixes the column placement.
- Version 2.45: `notion:variants` (and `--layout`) puts the name column first in every inside table view.
- Version 2.46: **wRei Sync** Figma plugin (`figma-plugin/wrei-sync/`, NEW) + its local server (`scripts/plugin-server.js`, NEW, `npm run plugin`). Push selected frames into Notion (brand row → inside "<Brand> Works" table → card row, picture added to Media, Figma page link on the brand row, optional sized copies), Pull rows back (link / select layers, place pictures, rename layers), and set the rules (which Notion cell gets what, naming patterns, picture format) in the plugin. The Notion key stays in notion.config.json on your Mac; the plugin only holds a pairing key. Nothing is ever deleted: files already in a row are kept, a re-pushed file with the same name goes first. Kept separate from Spaces until it is ready to move in.
- Version 2.47: card videos no longer download as soon as the page is built. Before, every card with a picture started its ORIGINAL video at once (all pages, ~15+ big files), which starved the pictures. Now the video's sized copy (thumbnail size for the screen) starts only when the card is on screen (or on hover). wRoader frees a video's download slot once its length is known, so pictures never queue behind videos; Details "related" thumbnails use sized copies too.
- Version 2.48: `npm run notion:videos` (NEW, scripts/notion-videos.js) copies every card video that has no compressed copies (videos still in a top Work row's Media, or bundled in public/assets/videos) into that card's row in the brand's inside table, keeping everything already there. Then `npm run notion:variants` compresses them (Large / Medium / Small, Full + Thumbnail). Nothing is deleted.
- Version 2.49: **wRei Sync** plugin rebuilt as a simple Binder after the Spaces design: Connect → Collections (Work / Book) → Directory (brand → inside table → card row → Media → files). **Copy** names the selected layer with that file's Notion id (`#Work/<brand>/<card row>/Media/<n>`, Ready); **+** on Media adds the selected layers to Notion now; **Sync Update** sends every Ready layer on the page to its place (same number = replaced, the old file is kept in the row's new "Previous" column; a new number = added) and then makes the sized copies for those rows automatically. Footer shows Synced / Ready. Server: new `POST /sync`, `/variants` takes `force`. Restart `npm run plugin` after pulling.
- Version 2.50: wRei Sync exports moving layers as **MP4** (Figma's video export): a tagged top-level frame with a video fill or animation goes up as a video (then compressed by notion:variants like the others). A moving layer nested inside another frame can only go up as a still — the footer says so; put it in its own frame on the page.
- Version 2.51: Books — step pictures keep their own shape (object-fit: contain); they were stretched to the stage.
- Version 2.52: wRei Sync Directory follows the Notion page: Brand / book > Properties > Content > TableName > RowName > its properties (files columns open to their files) > Page. On a table, **+** makes NEW rows now (row name = layer name, picture in Media) and **Copy** names the selected layers as new rows that go up on Sync Update. Ids carry the table: `#Work/<brand>/<table>/<row>/<column>/<n>` (older ids still work). Server 2.52: `/tables` lists child pages; `/sync` makes a missing row in the named table. Restart `npm run plugin`.
- Version 2.53: no more blank tiles from expired links. Notion's file links stop working 1 hour after they are made; a page showing an older copy of the data (this browser's saved copy, the CDN copy, a tab left open) showed blank tiles. wRoader now swaps every expired link for a fresh one in place (no reload): when live data arrives, when a Notion file fails to load, and when the links are older than ~50 minutes (checked every 5 minutes).
- Version 2.54: a Book row with no pages yet is left off the Books page (a stray "01 Front cover" row showed as an empty first book). `npm run notion:variants` already makes sized copies only for files that do not have them yet — run it after adding content.
- Version 2.55: book pages order themselves top to bottom without an Order column: Order when a row has one, else the number the name starts with ("03 Spread 02"), else the name (numbers read as numbers), else when the row was made.
- Version 2.56:
  - Cards get their shape colour as soon as they are on the page (Search results were white); a file that fails keeps its colour until it loads.
  - Details page: pictures from the Notion page body without a set shape take their own shape (they were 0px tall = blank).
  - Preview: only when the work has a Figma link in Notion (e.g. Nike has none -> no Preview); the logo is always painted in the brand colour or ink (white logo files vanished on the light card) and is the brand's own logo, not an agency's; the Figma file inside is scaled 1.1 (`--scale-explore-frame`).
  - `notion:variants`: Media is the original — the "Original" copy column is removed from the inside tables (kept only if a row had files there and none in Media). Higher quality: Large Full keeps the full resolution (WebP 90 / CRF 20), other sizes 82-88 / CRF 21-24, slower sharper video preset, and a copy bigger than its original uses the original. Run `npm run notion:variants -- --force` once to redo the earlier copies.
- Version 2.57:
  - Favicon: one SVG, black #151615 in light mode and white #FBFBFB in dark mode (the one-colour 96px PNG link is commented out).
  - Book "Brand" column (SVG logo in Notion) = that brand's logo everywhere (pills, search chips, Preview), for books and works of the same brand; replaces the assets/clients logo; stored as a data: link (never expires).
  - Stacking cards (stack thumbnails, book sheets): no shadows.
  - Full screen always uses the highest resolution (Large Full) on anything bigger than a phone; sizes are picked by real pixels (screen width x pixel ratio).
  - Notion page pictures on a project page are never wider than the file itself or taller than the screen (the Nike page showed a 960 x 1440 picture stretched across the width).
- Version 2.58:
  - Project pages: pictures from a Notion page body (no set shape — only Nike had them) are left out, so every page opens the same way (the card's hero).
  - Nav (Figma Nav03 295:36673): "Agency" tab reads "Clients"; tags sit right after the tabs with a hairline between; each page shows the Figma tag list (`G.nav.pageChips`).
  - Every pill / tag / status / close button is 40px (Figma 295:373589); details tags are light (#F4F5F8) at all times and sit right after the brand pill (Figma 492:70520); image subtext 5px from the picture's edges.
  - Preview (Figma 542:71685): file pill with the Figma logo (assets/icons/figma-logo.svg, NEW FILE) + 14px name; "Preview Figma ↗" follows the cursor over the card (arrow from arrow.svg); the logo is flat (no pressed-in shadow).
