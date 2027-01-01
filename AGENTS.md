# AGENTS.md

This file gives guidance to coding agents that work in this repository.

## Project Overview

This is a Bitfocus Companion module for controlling [Stagetimer.io](https://stagetimer.io/) timers remotely. It integrates with Companion using the `@companion-module/base` framework.

## Commands

- `yarn lint` - Run ESLint on `./src`
- `yarn test` - Run tests using Node.js built-in test runner
- `yarn package` - Build the module archive (the build copies the `package.json` version into the manifest)

## Companion Compatibility

- `@companion-module/base` is pinned to `~1.14` (module API 1.14), so the module runs on **Companion 4.2 and newer**. Companion refuses to load a module whose API version is newer than it supports.
- The module relies on API 1.13+ behaviour: Companion resolves variables in `textinput` fields that have `useVariables` before the action callback runs. Don't call `parseVariablesInString` on those fields.
- **Moving to base 2.x on or after 2027-04-19**, one year after Companion 4.3 (2026-04-19), the first release with module API 2.0. The move drops Companion 4.2. Until that date, don't upgrade base past 1.x and don't use API 2.0 features such as expressions in options.

## Code Style

ESLint is configured with:
- 2-space indentation
- Single quotes
- No semicolons
- Trailing commas in multiline
- Space before function parentheses
- Unused variables prefixed with `_` are allowed

## Architecture

### Module Entry Point (`src/index.js`)
`ModuleInstance` extends `InstanceBase` from Companion and orchestrates:
- Configuration validation and updates
- API client instantiation
- The connection for live data
- Loading of actions, feedbacks, variables, and presets

### Communication Layer
Everything uses Stagetimer API v2. The contract is the OpenAPI document of the API (`/v2/openapi.json`).
- **`src/api.js`** - HTTP client. Turns each failure into an `ApiError` with a text for the user.
- **`src/eventStream.js`** - Client for server-sent events. Opens the stream again after each end, and never gives up.
- **`src/connection.js`** - The one connection for live data. The stream sends the live status first, and the room, timers and messages come from three requests. Events that arrive during these requests wait in a queue. The `client_id` is new for each process, or a backup Companion with a copied configuration ends the stream of the main one.

### State and View
- **`src/state.js`** - Keeps the objects of API v2 as the API sends them (`status`, `room`, `timers`, `messages`, `timing`). `render` runs after each event and four times a second, and sends only what changed.
- **`src/view.js`** - `createView(state, now)` is a pure function that makes all variables and feedback values. Add a new variable or feedback here. Do not set a variable from an event.
- **`src/overUnder.js`** - The API sends a timing only when our own calculation would become wrong.

### Companion Integration
- **`src/actions.js`** - Defines transport controls (start/stop/reset/next/previous), viewer controls (flash/blackout/focus), timer-specific actions, and message actions. Only the definitions. Action and option IDs are stored in buttons, so never rename one.
- **`src/runAction.js`** - One handler for each action. The API knows only IDs and has no start/stop toggle, so a handler that needs the live state calls `readState`. It waits for earlier actions, and asks the server when there is no connection.
- **`src/utils/toTimerBody.js`** - Create/Update timer options to the body of the request. Every new option needs a decision on its empty value: an empty option is left out, unless `Clear empty fields` is on. Whole-number fields are text with variables.
- **`src/upgrades.js`** - Changing an option's type or stored value needs an upgrade script. Only ever append scripts, and never change a released one.
- **`src/feedbacks.js`** - Boolean feedbacks for playback state, timer phases (yellow/red warnings), and viewer modes.
- **`src/actionErrors.js`** - Tracks which buttons' last action failed, by `controlId`. The advanced `actionFailed` feedback draws a red warning triangle (raw RGBA, drawn in code) on those buttons, and `lastActionError` holds the message. `src/actions.js` reports every result here, and a new config clears them. Failures from Companion's own regex check never reach the module, so they only show in the log.
- **`src/variables.js`** - Exposes room info, current/next timer details, and time display values.
- **`src/presets.js`** - Pre-configured button presets for common operations.
- **`src/config.js`** - Configuration fields and validation (Room ID, API Key, API URL).

### Type System (`src/types.js`)
JSDoc typedefs for TypeScript-like type checking. Key types:
- `StagetimerConfig` - Module configuration
- `State` - The API v2 objects that the module keeps
- `View` - All variables and feedback values at one instant
- `Status`, `Timer`, `Message`, `Room`, `RoomTiming` - API v2 objects, only the fields that the module uses

## Key Dependencies

- `@companion-module/base` - Companion module framework

There is no other dependency. Node has `fetch` and streams.

Time formatting lives in `src/timeutils/` (vendored, not a dependency).

## Documentation

The user-facing documentation lives in the landing page repo:
`stagetimer-landing/src/pages/docs/integration-with-streamdeck-companion.md`

When updating the docs after code changes, also update the version badge at the top of the file to match the current module version in `package.json`.

- **Feedbacks:** in HELP.md, the landing docs and the changelog, give each feedback one short line on what it means, for example "Action failed: the last Stagetimer action of the button failed." Don't describe how a preset draws it (colors, corners, layering). Each button decides how it looks.
- **Page template** (`stagetimer-landing/public/files/stagetimer-companion-page.companionconfig`): it must keep working with older module versions, because people import it with whatever module version they have installed. Don't add feedbacks that only a newer module version has; on an older one they show as broken on every button. Guard variables that only a newer version has: `$(x) && $(x) != '$NA'`. Companion turns an unknown variable into the string `"$NA"`, which counts as true.
