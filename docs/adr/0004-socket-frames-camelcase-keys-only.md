# 4. Socket frames: camelCase keys only, user data as sent

Date: 2026-12-01

## Status

Accepted. Shipped in 0.0.24 (#39), on `@webitel/api-services` 26.12.41
(webitel/webitel-ui-sdk#2131).

## Context

Socket frames arrive in snake_case. The SDK camelCased them with the
api-services `snakeToCamel(['variables'])` transformer, which:

- converted **string values in arrays** too: a thread tag `vip_customer`
  arrived as `vipCustomer`;
- skipped `variables` **at any depth**, so a `variables` key inside message
  `metadata` was skipped as well, while the new variable events need their
  `variables` skipped but each entry's `set_by` / `set_at` converted;
- converted `a_b_c` to `aB_c` (the regex needs a lowercase letter on both
  sides of each underscore, and consumes them).

Variable names and values are the user's data: `customer_name` must stay
`customer_name`.

Options considered:

1. **An SDK-only key walker.** Done first in #39; correct, but a second case
   converter next to api-services, drifting from it.
2. **Change api-services' defaults.** Every frontend app depends on them;
   changing what `snakeToCamel()` returns would break them unannounced.
3. **Swap api-services' string converter for `case-anything`.** It converts
   strings only, so the walker (skip lists, arrays, paths) stays ours anyway;
   it also lowercases and strips punctuation (`ROLE_CLIENT` → `roleClient`),
   changing today's output. A dependency for one regex.
4. **Opt-in options in api-services**, defaults unchanged.

## Decision

Option 4. api-services 26.12.41 gives `snakeToCamel` / `camelToSnake` an
options object (`convertArrayValues`, `stopPaths`, `strictSegments`, plus the
old `skipKeys`); with no options, output is unchanged. See webitel-ui-sdk
`docs/adr/0003-opt-in-case-converter-options.md`.

`camelizeSocketPayload` configures it:

- the frame: `convertArrayValues: false`, `strictSegments: true`, and
  `stopPaths` on `variable_set_event.variables` / `variable_flush_event.variables`
  — keys only, every segment, variables copied as sent;
- each variable entry: the same, with `stopPaths: ['value']` — `set_by` /
  `set_at` become `setBy` / `setAt`, the value stays the user's.

## Consequences

- Tags, ids and other strings in arrays arrive as sent.
- A `variables` key anywhere but the two variable events is camelCased like any
  other key.
- An underscore after a digit no longer starts a new word (`x_1_y` stays
  `x_1_y`; the SDK-only walker made it `x_1Y`). No socket key has digits today.
- A new event carrying user-named keys needs its path added to `stopPaths`.
