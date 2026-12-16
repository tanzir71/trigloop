# 03: Integration manifest (FROZEN CONTRACT)

The manifest is the heart of the system. The UI, the engine and the validator all read it. You may **extend** this contract with new optional properties or new `type` and `kind` variants. You may **not** rename or remove anything. Implement it as Zod in `packages/schema/src/manifest.ts`. The TypeScript below is the normative shape.

## Top level

```ts
type IntegrationManifest = {
  $schema?: string;                 // e.g. "https://tanzir71.github.io/trigloop/schema/manifest-v1.json"
  manifestVersion: 1;
  id: string;                       // /^[a-z][a-z0-9]*(\.[a-z0-9-]+)*$/, e.g. "github", "core.http"
  name: string;                     // "GitHub"
  description: string;
  version: string;                  // semver of this manifest
  category: "core" | "developer" | "communication" | "crm" | "productivity" | "data" | "other";
  icon?: string;                    // relative file (icon.svg) or a lucide icon name prefixed "lucide:"
  brandColor?: string;              // hex, used only as an accent token
  baseUrl?: string;                 // default base for declarative HTTP ops; may contain {{connection.*}}
  auth: AuthSpec;
  triggers: TriggerSpec[];          // may be empty
  actions: ActionSpec[];            // may be empty
  docsUrl?: string;
  definitions?: { fields?: Record<string, FieldSpec> };   // reusable fields, referenced with { "$ref": "#/definitions/fields/<name>" }
  rateLimit?: { requestsPerMinute?: number; concurrency?: number };  // per connection; the engine queues to respect it
  provenance?: { source: "handwritten" | "openapi" | "activepieces" | "llm"; license?: string; url?: string; generatedAt?: string };
                                    // required when the manifest was generated from a third-party source; copied to THIRD_PARTY_NOTICES
};
```

## Auth

```ts
type AuthSpec =
  | { type: "none" }
  | { type: "apiKey"; fields: FieldSpec[]; apply: AuthApply; test?: HttpOperation; label?: string }
  | { type: "bearer"; fields: FieldSpec[]; apply: AuthApply; test?: HttpOperation; label?: string }
  | { type: "basic";  fields: FieldSpec[]; apply: AuthApply; test?: HttpOperation; label?: string }
  | { type: "oauth2"; oauth2: OAuth2Spec; fields?: FieldSpec[]; test?: HttpOperation; label?: string }
  | { type: "session"; fields: FieldSpec[]; session: SessionSpec; apply: AuthApply; test?: HttpOperation; label?: string };

// Session auth: exchange the user's fields for a short-lived token, cache it on the connection, re-run on 401 or expiry.
type SessionSpec = {
  operation: HttpOperation;          // e.g. POST /login with {{connection.username}} / {{connection.password}}
  tokenPath: string;                 // path into the response body, e.g. "token"; exposed as {{connection.session.token}}
  expiresInPath?: string;            // seconds; default: re-run only on 401
};

// Credential/operation success beyond status codes (e.g. Slack returns 200 with { ok: false }).
type ResponseExpect = { path: string; op: ConditionOp; value?: unknown; message?: string };

// How credentials are injected into every outgoing request for this integration.
type AuthApply = {
  headers?: Record<string, string>;   // values are templates, e.g. { "Authorization": "Bearer {{connection.token}}" }
  query?: Record<string, string>;
  basic?: { username: string; password: string };  // templates
};

type OAuth2Spec = {
  authorizeUrl: string;
  tokenUrl: string;
  scopes: string[];
  scopeSeparator?: string;            // default " "
  pkce?: boolean;                     // default true
  clientIdEnv: string;                // env var name, e.g. "GITHUB_CLIENT_ID" (never stored in manifest)
  clientSecretEnv: string;
  extraAuthorizeParams?: Record<string, string>;
  tokenPlacement?: "header" | "query"; // default header: "Authorization: Bearer <access_token>"
  refresh?: boolean;                  // default true if refresh_token returned
  tokenRequestAuth?: "body" | "basic"; // how client id/secret are sent to tokenUrl; default "body"
  refreshUrl?: string;               // default tokenUrl
  tokenParams?: Record<string, string>;   // extra params on the token request (e.g. audience)
  accountInfo?: { operation: HttpOperation; labelPath: string };  // fills the connection's display name after connect
};
// Implement the client with oauth4webapi (MIT); never hand-roll PKCE or state.
```

Connection secrets are exposed to templates as `connection.<fieldKey>`. For OAuth2 they are `connection.access_token`, `connection.refresh_token` and `connection.expires_at`. A `test` operation runs when the user clicks "Test connection". It passes on a `successStatus` response **and** when every `expect` rule on that operation holds (see `HttpOperation.expect`).

## FieldSpec (drives every form)

```ts
type FieldSpec = {
  key: string;                       // /^[a-zA-Z_][a-zA-Z0-9_]*$/, unique within its list
  label: string;
  type: FieldType;
  required?: boolean;                // default false
  helpText?: string;                 // markdown-lite: **bold**, `code`, [link](url)
  placeholder?: string;
  default?: unknown;                 // must satisfy the type
  secret?: boolean;                  // masked input; never echoed back by the API (auth fields)
  mappable?: boolean;                // default true for action/trigger inputs, false for auth fields
                                     // true => value may contain {{ tokens }} and shows the TokenPicker
  options?: Option[];                // static options for select / multiselect
  dynamicOptions?: DynamicOptions;   // options fetched via an operation at config time
  dependsOn?: string[];              // refetch dynamicOptions / revalidate when these keys change
  visibleWhen?: Condition;           // hide field (and drop its value) unless condition holds
  validation?: {
    min?: number; max?: number;      // number range, or string/array length
    pattern?: string;                // regex for string
    patternMessage?: string;
  };
  fields?: FieldSpec[];              // for type "group" and "list" (item shape)
  language?: "json" | "text" | "html" | "markdown"; // for type "code"
  resource?: ResourceSpec;           // for type "resource"
  accept?: string[];                 // for type "file": MIME types, e.g. ["image/*", "application/pdf"]
  maxBytes?: number;                 // for type "file"; default 10 MB
};
// Anywhere a FieldSpec is allowed, { "$ref": "#/definitions/fields/<name>", ...overrides } may be used instead.
// The registry inlines refs at load time, so the UI, engine and MCP never see a $ref.

type FieldType =
  | "string" | "text" | "number" | "boolean"
  | "select" | "multiselect"
  | "datetime" | "cron"
  | "json" | "code"
  | "keyValue"                       // ordered list of {key, value} pairs, values mappable
  | "group"                          // nested object: fields[]
  | "list"                           // array of objects: fields[] is the item shape
  | "condition"                      // rule builder: Condition (used by core.filter)
  | "resource"                       // pick from a list, paste a URL, or type an ID (n8n-style resource locator)
  | "file"                           // file reference: upload in the UI, or a {{ token }} to an earlier step's file output
  | "dynamic";                       // sub-form whose FieldSpec[] is fetched at config time (see dynamicFields)

type ResourceSpec = {
  modes: ("list" | "url" | "id")[];  // order = tab order in the UI
  list?: DynamicOptions;             // for "list"
  urlPattern?: string;               // regex with one named group "id", for "url"
  idPattern?: string;                // for "id"
};
// A resource value is stored as { mode, value, id } and the engine passes `id` to templates as the field's value.

type Option = { value: string; label: string; description?: string };

type DynamicOptions = {
  operation: string;                 // key of an action in this manifest (usually `hidden: true`), run with current values
  itemsPath?: string;                // dot/bracket path into that action's OUTPUT, e.g. "items"; omit if the output is the array
  valuePath: string;                 // within each item, e.g. "id"
  labelPath: string;                 // within each item, e.g. "full_name"
  searchable?: boolean;
  // Search and paging contract: the operation is called with extra template vars
  //   {{options.search}}  (the user's text when searchable)
  //   {{options.cursor}}  (from nextCursorPath of the previous page, "" on the first page)
  nextCursorPath?: string;           // path into the operation OUTPUT; absent or empty = last page
  descriptionPath?: string;          // optional secondary text per option
};

type DynamicFields = {
  operation: string;                 // hidden action that returns field definitions (e.g. spreadsheet columns, MCP tool input schema)
  itemsPath?: string;
  format: "fieldSpec" | "jsonSchema";   // jsonSchema is converted with jsonSchemaToFieldSpec()
  dependsOn: string[];
};

type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { field: string; op: ConditionOp; value?: unknown };
// In visibleWhen, `field` is a sibling field key. In core.filter, `field` is a template (e.g. "{{trigger.body.email}}").
type ConditionOp =
  | "eq" | "neq" | "contains" | "notContains" | "startsWith" | "endsWith"
  | "gt" | "gte" | "lt" | "lte" | "exists" | "notExists" | "isTrue" | "isFalse" | "matches";
```

## Triggers and actions

```ts
type OperationBase = {
  key: string;                       // unique within manifest, /^[a-z][a-zA-Z0-9_]*$/
  name: string;                      // "New issue"
  description: string;
  hidden?: boolean;                  // not shown in pickers (used for dynamicOptions helpers)
  inputs: FieldSpec[];
  sample?: unknown;                  // example output, used for token picker before a real test
  outputSchema?: JsonSchemaLite;     // optional, improves token picker labels
  dynamicFields?: DynamicFields;     // used with an input of type "dynamic"
  agent?: {                          // REQUIRED by the validator for every non-hidden action (see rule 10)
    classification: "read" | "write" | "destructive";
    idempotent?: boolean;            // safe to retry/replay without duplicate side effects
    description?: string;            // extra guidance for models; defaults to `description`
    exposeAsTool?: boolean;          // default true: expose as an MCP tool per connection
  };
};

type TriggerSpec = OperationBase & (
  | { kind: "webhook";  verify?: WebhookVerify; dedupeKey?: string; respond?: { status: number; body?: unknown };
      subscribe?: WebhookSubscribe;                         // absent = user pastes the URL into the other app by hand
      challenge?: { queryParam: string; respondWith: "echo" } }   // e.g. hub.challenge handshakes
  | { kind: "schedule" }                                    // inputs must include a "cron" field
  | { kind: "polling"; operation: HttpOperation; intervalSeconds: number;  // min 60
      itemsPath?: string; dedupeKey: string;                // path into the operation's OUTPUT (after output.path, default "body"); omit if the output is the array
      order?: "newestFirst" | "oldestFirst";
      dedupe?: { strategy: "seenKeys" | "timestamp" | "lastId"; path?: string };  // default seenKeys (uses dedupeKey);
                                                            // timestamp/lastId keep only items whose `path` value is greater than the cursor
      cursor?: { path: string; aggregate: "max" | "last" }; // value taken from the items after each poll, stored in trigger_state,
                                                            // available to the operation as {{cursor.value}} ("" before the first value)
      firstRun?: "emitNone" | "emitLatest" | "emitAll" }    // default emitNone (prime only); emitLatest = one sample run
);

type ActionSpec = OperationBase & (
  | { kind: "http"; operation: HttpOperation }
  | { kind: "builtin"; builtin: "http.request" | "filter" | "formatter" | "delay" | "webhook.respond" }
);

type WebhookVerify = { type: "hmacSha256"; header: string; secretField: string; prefix?: string };

// When the signing secret comes from `subscribe.generateSecret`, set `verify.secretField` to "$subscription".

// Reserved template roots (in addition to inputs, connection, trigger, steps):
//   options.search / options.cursor   dynamicOptions and resource lists
//   cursor.value                      polling cursor
//   webhook.url / webhook.secret / webhook.externalId   webhook subscribe operations
//   connection.session.token          session auth

// Remote webhook lifecycle, run by the engine on enable / disable / periodic check.
// Extra template vars: {{webhook.url}} (this workflow's ingress URL), {{webhook.secret}} (generated when generateSecret),
// {{webhook.externalId}} (stored from idPath after create).
type WebhookSubscribe = {
  create: HttpOperation;
  delete: HttpOperation;
  check?: HttpOperation;             // run daily; on 404 re-create
  renew?: { operation: HttpOperation; everyHours: number };  // APIs with expiring subscriptions
  idPath: string;                    // path into create's output, e.g. "id"
  generateSecret?: boolean;          // create a signing secret and use it in `verify`
};
```

## Declarative HTTP operation

All string values are templates. The resolver scope is `{ inputs, connection, trigger, steps, env: {} }`. `env` is empty on purpose: manifests can't read server env except through `oauth2.*Env`.

```ts
type HttpOperation = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  url: string;                       // absolute, or relative to manifest.baseUrl
  headers?: Record<string, string>;
  query?: Record<string, string>;    // keys whose resolved value is "" or undefined are omitted
  body?:
    | { type: "json"; value: unknown }        // deep-templated: any string leaf is resolved
    | { type: "form"; value: Record<string, string> }
    | { type: "raw"; value: string; contentType: string }
    | { type: "fromInput"; key: string };     // send inputs[key] (a json field) as JSON
  output?: {
    path?: string;                   // pick a sub-path of { status, headers, body }; default "body"
    map?: Record<string, string>;    // optional reshape: newKey -> template over `response`
  };
  successStatus?: number[];          // default: any 2xx
  expect?: ResponseExpect[];         // extra success rules on the response body; failure message shown to the user
  timeoutMs?: number;                // default 30000, max 120000
  paginate?: Paginate;               // fetch all pages (polling triggers, list actions, dynamicOptions)
  idempotencyKeyHeader?: string;     // e.g. "Idempotency-Key": the engine sends a stable key per step_run attempt chain
  retry?: { on?: number[]; respectRetryAfter?: boolean; maxAttempts?: number };  // overrides engine defaults
};

type Paginate =
  | { type: "cursor"; cursorPath: string; param: string; in?: "query" | "body" }   // next cursor from the response body
  | { type: "offset"; param: string; limitParam: string; limit: number }
  | { type: "page"; param: string; start?: number; limitParam?: string; limit?: number }
  | { type: "linkHeader" };                                                        // RFC 8288 rel="next"
// Shared: maxPages (default 10, max 100), itemsPath (where the items are in each page; results are concatenated).
// The step output is the concatenated array, after output.map per item when itemsPath is set.

// HTTP bodies also accept { type: "multipart"; parts: Record<string, string | { file: string }> } where `file` is a template
// resolving to a file reference produced by a "file" input or an earlier step (files are stored under DATA_DIR/files, 7-day TTL).
```

Resolution rules:
- In a `json` body, an object property whose value is a **whole-token** template that resolves to `undefined` or `""` is **omitted**. The same goes for `query` keys. This lets optional inputs stay optional.
- `output.map` templates are resolved with the scope `{ response: { status, headers, body } }`.
- Webhook `dedupeKey` is a path into the webhook payload (`{ body, headers, query, method, receivedAt }`), e.g. `"body.id"`. Polling `dedupeKey` is a path inside each item.
- `validation.pattern`, `min` and `max` are skipped at config time when a mappable field's value contains a `{{ token }}`. They are checked again at run time against the resolved value.

A step's output is the selected and mapped value. The raw `{status, headers, body}` is also stored in the step-run record for debugging, with auth headers redacted.

## Rules the validator must enforce (in addition to shape)

1. `id` is unique across the registry. Every `key` is unique within its manifest and within each `inputs` list.
2. Every `dynamicOptions.operation` points to an existing action in the same manifest.
3. Every `visibleWhen.field` and `dependsOn` entry names a sibling field.
4. A `schedule` trigger has an input of type `cron`.
5. `select` and `multiselect` fields have `options` or `dynamicOptions`, never both and never neither.
6. `group` and `list` fields have non-empty `fields`. Other field types must not have `fields`.
7. `secret: true` is allowed only in `auth.fields`.
8. Every template in a manifest parses (the templating package exposes `parseTemplate`).
9. A field's `default` satisfies its own type.
10. Every action that is not `hidden` has `agent.classification`. HTTP methods `DELETE` must be `destructive`; `GET` defaults to `read` when omitted on hidden helpers.
11. `$ref`s resolve, are not circular, and point into `definitions.fields`.
12. A `resource` field has `resource.modes` and the config each mode needs. A `dynamic` field has a sibling-operation `dynamicFields`.
13. `paginate.maxPages` ≤ 100. `webhook.subscribe` operations may only use templates from `inputs`, `connection` and `webhook`.
14. A manifest with `provenance.source` other than `handwritten` has `provenance.license` and `url`.

`pnpm validate:integrations` runs all of the above and prints errors as `<id>: <json-pointer>: <message>`.

## Workflow definition (stored as JSON on the `workflows` row)

```ts
type WorkflowDefinition = {
  version: 1;
  trigger: StepRef & { id: "trigger" };
  steps: (StepRef & { id: string })[];   // ids like "s1", "s2", stable across reorders
};
type StepRef = {
  integrationId: string;
  operationKey: string;
  connectionId?: string;                 // required if integration auth.type !== "none"
  inputs: Record<string, unknown>;       // values may contain {{ }} templates where field.mappable
  name?: string;                         // user label
};
```

Template scope at runtime: `trigger` is the trigger output, `steps.<id>.output` is an earlier step's output, `inputs` is the current step's resolved inputs (only inside HTTP operations), and `connection` holds decrypted secrets (only inside HTTP operations, never visible to users).

## Templating syntax (package `@trigloop/templating`)

- `{{ path.to.value }}`. When the whole string is one token, the raw value keeps its type (object, number). Otherwise the value is stringified into the string.
- Paths support `a.b`, `a[0]`, `a["key with space"]`.
- Pipe helpers: `{{ trigger.body.name | upper }}`. The MVP helpers are `upper`, `lower`, `trim`, `json`, `default:"x"`, `urlencode`, `date:"YYYY-MM-DD"` and `number`.
- A missing path resolves to `undefined`, which becomes `""` inside strings. The step-run record gets a warning `Unresolved token: …`.
- No expressions, function calls or prototype access. Reject `__proto__`, `constructor` and `prototype` segments.

## Schema bridges (package `@trigloop/schema`)

- `fieldSpecToJsonSchema(fields)` and `jsonSchemaToFieldSpec(schema)`: pure, round-trip tested. MCP tool input schemas, OpenAPI request bodies and `dynamicFields` with `format: "jsonSchema"` all go through them.
- `operationToMcpTool(manifest, operation)`: name `<integrationId>__<operationKey>`, description from `agent.description ?? description`, input schema from the fields, annotations from `agent` (`readOnlyHint`, `destructiveHint`, `idempotentHint`).

## Why there are no expressions (permanent rule)

n8n's JavaScript expression sandbox produced CVE-2025-68613 (on CISA's Known Exploited Vulnerabilities list), CVE-2026-25049 (a bypass within a day) and CVE-2026-1470 (CVSS 9.9). Generic evaluators (JSONata, LiquidJS, json-logic-js) have had prototype-pollution advisories. Manifests may be written by LLMs, so the format must not be able to execute code. Never add an expression language; add a named helper or a declarative primitive instead. Record this as DECISIONS #1 in M0.

See `examples/integrations/` for complete, valid manifests. M1 must validate all of them (after the `agent` blocks below are present).
