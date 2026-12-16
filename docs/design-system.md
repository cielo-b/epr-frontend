# EPR interface kit

How the EPR screens are built. Every page uses the pieces in `components/ui` (imported from `@/components/ui`) and the shared helpers listed below. A page that needs something new adds it to the kit first and then uses it, so the next page gets it too.

## Principles

- **Records, not decoration.** The church keeps registers: members, gifts, vouchers, certificates. Screens look like well-kept registers: tables with hairline rows, numbers aligned right, quiet colour.
- **Tables everywhere.** Every list is a paged table (`Table` + `Pagination`). Don't use card grids or a grid/list toggle.
- **One accent.** EPR green (`brand`) marks the main action and the current place. Gold appears only in the imigongo pattern and in the money chart.
- **Plain words, sentence case.** No ALL-CAPS labels, no letter-spacing tricks. Write what a button does ("Record payment", not "Submit").
- **No gradients, no blur, no glow.** Only pop-ups (menus, dialogs, toasts, tooltips) cast a shadow (`shadow-pop`).
- **Three languages.** Every visible string goes through `t()`. `fr` and `rw` are typed against `en`, so a missing key fails `tsc`.

## Tokens (`tailwind.config.ts`, values in `app/globals.css`)

Each colour is a CSS variable with a light and a dark value, taken from EPR's logo (the green map, the black outline). Use the token names and dark mode comes for free; never write a fixed colour such as `text-white` or a hex code.

| Token | Light / dark | Use |
|---|---|---|
| `paper` | `#F4F6F3` / `#0E1311` | Page background, table hover |
| `surface` | `#FFFFFF` / `#161D19` | Panels, dialogs, inputs |
| `ink` / `ink-2` / `ink-3` | `#18211C` `#525F57` `#65716A` / `#E4EBE6` `#A8B4AD` `#87938C` | Text: main, secondary, faint |
| `line` / `line-soft` | `#DCE1DD` `#ECEFEC` / `#2B3530` `#202824` | Borders, row dividers |
| `brand` (+ `hover`, `tint`) | `#167A3A` / `#4CC46E` | Primary buttons, links, current item |
| `on-brand`, `on-bad` | white / near-black | Text on a `brand` or `bad` fill |
| `leaf` | `#24B14B` | The logo's bright green: marks only, never text |
| `gold` (+ `tint`, `ink`) | `#93650F` / `#D9A441` | Imigongo pattern, the gold badge |
| `warn`, `bad` (+ `tint`) | | Status only, always with words |

**Tables on phones.** Below 640px a table drops the columns listed in `<Table phoneHide={[…]}>` (numbers from 1; keep the name, one key figure or status, and the actions). Repeat what matters from the dropped columns under the row's first cell with `<PhoneOnly>`. With two or more actions, `RowActions` folds them behind one "More actions" button that lists them by name.

**Logo.** `<Logo>` shows `public/epr/logo.png`, or `logo-dark.png` (light lettering) in dark mode. The favicon is `public/epr/icon.png`.

**Dark mode.** The reader picks light, dark or same as the device in the account menu (or the sun/moon button); it is kept on the device (`lib/theme.ts`). Printing always uses the light colours.

**Type.** IBM Plex Sans for the interface and IBM Plex Serif for page titles and big figures (`font-serif`). The sizes are 12 / 13 / 14 / 16 / 20 / 24 / 30 px (`xs` to `2xl`). Body text is `text-base` (14px), and nothing is smaller than 12px. Use `figures` for tabular numbers.

**Radius.** `rounded-control` (6px) for inputs and buttons, `rounded-panel` (8px) for panels and tables, 12px for dialogs.

## The kit

| Piece | What it is for |
|---|---|
| `Button`, `ButtonLink`, `IconButton` | Variants are `primary`, `secondary`, `ghost` and `danger`. An `IconButton` always has a `label`, which becomes its tooltip and accessible name. |
| `Field`, `FieldRow`, `FieldGroup` | A label, hint and error around one input. `FieldRow` puts 2 or 3 fields side by side, and `FieldGroup` adds a titled section in a long form. |
| `Input`, `Select`, `Textarea`, `Checkbox`, `SearchInput` | The form controls. |
| `SearchSelect` | A select you can type into, for lists of more than about 10 items (presbyteries, parishes, roles). |
| `RecordPicker` | Searches the server as you type (`?q=`), for lists too long to load (members, communities). |
| `Modal`, `ConfirmDialog` | The only dialogs. Give `Modal` an `onSubmit` to make its body a form. Every delete goes through `ConfirmDialog`. |
| `Panel`, `Toolbar`, `Figures`, `DetailList`, `EmptyState`, `Notice` | Page surfaces. `Figures` is the row of key numbers at the top of a page. |
| `Table`, `THead`, `Th`, `TBody`, `Tr`, `Td`, `TableState`, `Pagination` | Lists. `TableState` shows the loading and empty rows. |
| `Badge`, `statusTone`, `Avatar` | Status words and people. |
| `Tabs`, `Segmented` | Switching between views of one page. |

### Shared helpers

| Helper | What it is for |
|---|---|
| `useCurrentUser()` | The signed-in user. It sends anyone else to `/login`. |
| `usePagedList(path, { enabled, filters })` | Server paging, search and filters for a table. Spread `list.pager` into `<Pagination>`. |
| `usePlaces()` with `PlaceFilters` and `PlaceFields` | The presbytery → parish → community cascade, for toolbars and forms. Choosing a presbytery narrows the parishes, and choosing a parish narrows the communities. |
| `DataTransfer`, `RowActions` | Import and export buttons, and the edit/delete buttons on each row. |
| `useEditParam()` | Opens the edit form from a `?edit=<id>` link, for example from a detail page. |
| `MoneyChart`, `CountBars` | The two chart forms. Their colours are checked for colour blindness, and each chart has a table view. |

## A list page

```tsx
<AppShell title={t("x.title")} subtitle={t("x.subtitle")} actions={<Button icon={<Plus />} onClick={openNew}>{t("x.new")}</Button>}>
  <Figures items={[…]} />                       {/* optional */}
  <Panel flush>
    <Toolbar>
      <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("list.searchX")} />
      <PlaceFilters places={places} value={place} onChange={setPlace} />
    </Toolbar>
    <Table label={t("x.title")}>
      <THead>…</THead>
      <TBody>{/* TableState while loading or empty, then rows with RowActions */}</TBody>
    </Table>
    <Pagination {...list.pager} />
  </Panel>
  <Modal open={formOpen} onSubmit={save} footer={…}>…</Modal>
  <ConfirmDialog … />
</AppShell>
```

## Codes and numbers

People never type an identifier. The server issues each one, keeps it unique and never changes it afterwards. The update requests don't accept these fields, so a code can't be edited.

| Record | Format | Example |
|---|---|---|
| Parish | Initials of the name and a number | `KR001` |
| Community | Parish code, `-C` and a number | `KR001-C01` |
| Membership number | Parish code and a number | `KR001-000123` |
| Clergy number | Year of ordination and a number | `EPR-CL-2019-004` |
| Receipt | Year and month, then a number | `RCT-202612-00042` |
| Voucher | Year and month, then a number | `VOU-202612-0007` |
| Certificate | Type and year, then a number | `EPR-BAP-2026-0001` |

A form shows the code in its description: the existing number when editing, or a note that one will be issued when creating.

## Checks before merging

- `npx tsc --noEmit`: this catches missing translations.
- Look at the page at 1440×900 and at 375 wide, in English, French and Kinyarwanda.
- Search for the old styles: `grep -rnE "gray-|uppercase|gradient|blur|btn-epr|input-premium" app components` should find nothing.
