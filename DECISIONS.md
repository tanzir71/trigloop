# DECISIONS

Log one entry for each judgment call the handover spec doesn't settle, and for each contract **extension**. Never rewrite an old entry. Add a new one that supersedes it.

<!--
## #<k>: <short title> (YYYY-MM-DD, M<N>)
- Context: what the spec didn't settle
- Decision: what you chose
- Alternatives considered: …
- Contract impact: none | extended <type>.<prop> (optional, backward compatible)
-->

## #1: No expression language, ever (2026-12-16, M0)
- Context: Templates could have allowed JavaScript or JSONata-style expressions, as n8n does.
- Decision: Templates are data paths plus a fixed set of named helpers. No evaluator of any kind.
- Why: n8n's expression sandbox produced CVE-2025-68613 (CISA KEV), CVE-2026-25049 (patch bypass within a day) and CVE-2026-1470 (CVSS 9.9). Manifests may be written by LLMs, so the format must not be able to run code.
- Contract impact: none (this is the frozen rule in doc 03).

## #2: Reuse policy keeps the repo MIT (2026-12-16, M0)
- Decision: Copy only MIT/BSD/ISC/CC0 code with attribution in THIRD_PARTY_NOTICES.md. Read but don't paste Apache-2.0 code. Never copy from n8n, Pipedream, Automatisch, Windmill, Inngest server, Restate, Nango providers.yaml or Activepieces `ee/` paths. Contributions use the DCO, not a CLA, so the project can't be relicensed by one party.
- Contract impact: none.


## #3: Browser imports and field conversion (2026-12-16, M1)

- The schema package consumes the standalone path parser to validate templates without a circular dependency. Only the registry entry point imports Node filesystem APIs.
- JSON Schema uses native properties for interoperability and `x-trigloop-field` for lossless round trips. Reference expansion is limited to FieldSpec locations so examples and output schemas can contain literal references.
- The class and instance both expose `loadFromDir`. Invalid directories fail development and test loads. Production skips them.
- Contract impact is limited to the documented extension keyword.
