# 04: UI primitives and the schema-driven renderer (FROZEN CONTRACT)

Two packages split the work:

- **`@trigloop/ui`** is a pure design system. It knows nothing about manifests, and it is the only package that has raw styling or imports Radix.
- **`@trigloop/schema-form`** turns manifest data (`FieldSpec[]`, sample outputs, conditions) into trees of those primitives. It is the only bridge.

`apps/web` composes both into **generic** pages.

## Design tokens

Tokens are CSS variables in `packages/ui/src/tokens.css`, exposed to Tailwind v4 through `@theme`:

- **Exact values for every token below come from the Figma `Trigloop` variable collection, listed in `09-brand-seo-and-landing-page.md`. Use them, not invented values.**
- Colour roles: `--bg`, `--surface`, `--surface-2`, `--border`, `--text`, `--text-muted`, `--accent`, `--accent-contrast`, `--success`, `--warning`, `--danger`, `--focus-ring`.
- Radius: `--radius-sm|md|lg`. Spacing comes from the Tailwind defaults.
- Type: `--font-sans` (Geist), `--font-mono` (Geist Mono).
- Ship light and dark themes. The switch is `data-theme` on `<html>`, and the default follows `prefers-color-scheme`.

An integration's `brandColor` may only set `--integration-accent` on the IntegrationIcon and the catalog card's top border. It never themes whole pages.

## Primitive inventory (all exported from `@trigloop/ui`)

Every primitive has typed props, forwards refs, supports `className` for layout only (margins and width), carries the right ARIA, and has an entry in the **gallery** route (`/__gallery`, dev only).

| Group | Primitives |
|---|---|
| Layout | `Stack` (direction, gap), `Inline`, `Grid`, `Card` (`CardHeader`, `CardBody`, `CardFooter`), `Divider`, `PageHeader` (title, description, actions slot), `Section`, `SplitPane` |
| Actions | `Button` (variant: primary / secondary / ghost / danger; size; loading; iconLeft/Right), `IconButton`, `ButtonGroup`, `DropdownMenu`, `CopyButton` |
| Inputs | `TextInput`, `TextArea`, `NumberInput`, `Switch`, `Checkbox`, `Select`, `Combobox` (async options, search, creatable), `MultiSelect`, `DateTimeInput`, `CodeEditor` (textarea with line numbers and mono font, plus a JSON validity hint), `SecretInput` (masked, reveal toggle, "saved — enter new value to replace" state) |
| Field chrome | `Field` (label, required marker, helpText, error, description; wires `id`/`aria-describedby`), `Fieldset` (for groups), `RepeatableList` (add, remove and reorder rows; render-prop for the row) |
| Data display | `Badge`, `StatusPill` (queued / running / success / failed / skipped / filtered), `Table` (sortable headers, empty state slot), `KeyValueList`, `JsonTree` (collapsible, click-to-select path callback), `CodeBlock`, `Timestamp` (relative with absolute tooltip), `Duration`, `IntegrationIcon` (svg url or lucide name, fallback initials) |
| Feedback | `Toast` + `useToast`, `Alert` (info / success / warning / danger), `Skeleton`, `Spinner`, `EmptyState` (icon, title, body, action), `ErrorState` |
| Overlay | `Dialog`, `Drawer` (right side, used for step config), `Popover`, `Tooltip`, `ConfirmDialog` |
| Navigation | `Tabs`, `Breadcrumbs`, `SideNav`, `SearchInput`, `Pagination`, `Stepper` (vertical, used by the workflow editor) |

## `@trigloop/schema-form`

### Public API

```tsx
<SchemaForm
  fields={FieldSpec[]}
  value={Record<string, unknown>}
  onChange={(next) => void}
  onValidityChange?={(valid: boolean, errors: FieldErrors) => void}
  context={{
    tokenCatalog?: TokenCatalog;                 // enables TokenPicker on mappable fields
    loadOptions?: (fieldKey, currentValues, search?) => Promise<Option[]>; // dynamicOptions bridge
    mode: "config" | "auth";                     // auth => no tokens, secrets masked
    readOnly?: boolean;
  }}
/>

buildZodFromFields(fields: FieldSpec[], opts: { allowTemplates: boolean }): ZodObject
// Template strings ("{{ ... }}") pass type validation for mappable fields.
// Their concrete type is checked at run time.

<DataInspector value={unknown} onSelectPath?={(path: string) => void} />
// JsonTree plus a search box; used for samples, test outputs and run-step I/O.

<TokenPicker catalog={TokenCatalog} onPick={(token: string) => void} />
// Popover listing earlier steps → paths (from sample/test output or outputSchema), searchable.

buildTokenCatalog(def: WorkflowDefinition, outputsByStepId: Record<string, unknown>, registry): TokenCatalog
```

### Field registry: one renderer per `FieldType`

```ts
type FieldRenderer = (props: {
  spec: FieldSpec; path: string; control: Control; ctx: SchemaFormContext;
}) => ReactElement;

export const fieldRegistry: Record<FieldType, FieldRenderer> = {
  string:      /* TextInput (+ TokenPicker adornment if mappable) */,
  text:        /* TextArea (+ TokenPicker) */,
  number:      /* NumberInput; switches to TextInput when value contains a token */,
  boolean:     /* Switch; "use a token" toggle when mappable */,
  select:      /* Select or Combobox (dynamicOptions → loadOptions, refetch on dependsOn) */,
  multiselect: /* MultiSelect */,
  datetime:    /* DateTimeInput */,
  cron:        /* TextInput + human-readable preview ("Every weekday at 09:00") + next 3 fire times */,
  json:        /* CodeEditor language=json + TokenPicker */,
  code:        /* CodeEditor (language from spec) */,
  keyValue:    /* RepeatableList of [TextInput key, TextInput value + TokenPicker] */,
  group:       /* Fieldset → recursive SchemaForm on spec.fields at path */,
  list:        /* RepeatableList → recursive SchemaForm per item */,
  condition:   /* ConditionBuilder: all/any groups of [token field, op Select, value] rows */,
};
```

Rules:

1. **Every** integration form goes through `SchemaForm`. That covers auth forms, trigger config, action config and nested groups. No other code path renders a FieldSpec.
2. `visibleWhen` is evaluated live. Hidden fields are unregistered, and their values are dropped from `onChange` output.
3. `secret` fields in `mode: "auth"` render with `SecretInput`. Once saved, the API returns `{ __secret: "set" }`. Sending that placeholder back unchanged means "keep the existing secret".
4. An unknown `type` renders an `Alert` saying "Unsupported field type: X" and never crashes. A unit test covers this.
5. `helpText` renders through a tiny safe markdown-lite renderer. No `dangerouslySetInnerHTML` with unsanitized input.
6. Registry entries may only use `@trigloop/ui` primitives.

## Generic pages in `apps/web` (all manifest-driven)

| Route | Built from |
|---|---|
| `/integrations` | `SearchInput` + category `Tabs` + `Grid` of `Card` (IntegrationIcon, name, description, trigger and action counts) |
| `/integrations/:id` | `PageHeader` + `Tabs` (Triggers / Actions / Auth). Each operation shows as a `Card` with its inputs listed as a read-only `SchemaForm` preview. Also a "Connect" button. |
| `/connections` | `Table` of connections + `ConnectionDialog` |
| `ConnectionDialog` | `Dialog` → `SchemaForm(mode:"auth", fields: auth.fields)` or an OAuth2 "Connect with {name}" `Button` → "Test connection" → Save |
| `/workflows` | `Table` (name, trigger icon, on/off `Switch`, last run `StatusPill`) + "New workflow" |
| `/workflows/:id` (editor) | Vertical `Stepper`: trigger card + step cards + "Add step". Selecting a card opens a `Drawer` with `Tabs` **Setup** (integration/operation `Combobox` + connection `Select`), **Configure** (`SchemaForm` with tokenCatalog) and **Test** (`Button` "Test step" → `DataInspector`). The webhook URL shows with a `CopyButton`. |
| `/workflows/:id/runs` | `Table` of runs, filter by status, `Pagination`, "Replay" action |
| `/runs/:runId` | `Stepper` of step-runs with `StatusPill` + `Duration`. Expanding one shows resolved input, output and error in `DataInspector` / `Alert`. |
| `/settings` | Account, theme toggle, API base URL. Built from primitives only. |
| `/__gallery` (dev) | Every primitive in every state, plus **every seed manifest's** auth and operation forms rendered through `SchemaForm`. Doubles as the visual regression surface. |

## The no-bespoke gate (`scripts/check-no-bespoke.ts`)

It fails the build when any of these hold:

1. Any file under `apps/web/src`, `packages/ui/src` or `packages/schema-form/src` contains a string literal equal to an integration `id`, or matches `<id>.<operationKey>`, for any manifest in `integrations/`. Tests and the gallery's manifest loader are allow-listed by path.
2. Any file under `apps/web/src` imports from `@radix-ui/*` or renders raw `<button`, `<input`, `<select` or `<textarea` JSX. Allow-list: none.
3. Any file under `apps/web/src/routes` exceeds 250 lines. This is a smell that bespoke logic is creeping in.

It prints each violation as `path:line: rule: detail`, and exits with code 1 if there is any.
