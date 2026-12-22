---
name: building-react-native-app-ui
description: Use when starting or building UI in any React Native / Expo app, especially a NEW project — setting up theme tokens, shared component primitives, list screens, performance, and design-accurate layout before/while writing screens.
---

# Building React Native App UI

## Overview
**Foundation first, screens second.** In a new RN/Expo app, the reason screens end up inconsistent is that people write screens before establishing tokens + primitives. Build the foundation, then every screen composes it.

## Build order (do NOT skip ahead to screens)
0. **App plumbing that is ALWAYS there** — OTA (`expo-updates`, channel per build profile) and push notifications (`expo-notifications`, token registered with the backend after login). Set them up before the first build even if the task never mentions them; details in `building-react-native-app-infra`.
1. **Theme tokens** — one `theme.ts` exporting `colors`, `spacing`, `radius`, `font`. Single source of truth. Screens never hardcode a hex/number.
2. **Shared primitives** — build these BEFORE any screen, because every screen needs them:
   - `ScreenBackground` (app bg wrapper)
   - `AppHeader` (title/subtitle, optional back button, title alignment, right slot)
   - `Button` (variants: primary/outline/link)
   - `Card`
   - `PaginatedList` (the list wrapper used by every list screen)
3. **Screens** — compose primitives only. A screen file should contain almost no raw styling.

## Headers stay fixed — NEVER inside the scroll (user has flagged this on many apps)
The screen header (title, back button, right actions) must stay on screen while content scrolls.
- Structure every screen as: `<Screen>` → `<Header/>` → `<ScrollView | FlatList>` (siblings). **Never** put the header inside `ScrollView`, and never pass it as `ListHeaderComponent` / `SectionList` header. `ListHeaderComponent` is for in-list content (filters, counts), not the app header.
- Detail/hero screens: keep only the compact part in the fixed header (title, back, share, one status badge). Long hero info (reasons, meta lines, tags) moves into the first card of the scroll body — don't make a 250pt header fixed, don't let it scroll away either.
- Sticky bottom action bars follow the same rule: outside the scroll, with `paddingBottom` on the scroll content so the last item is reachable.
- Guard with a test: give the scroll a `testID` and assert `within(scroll).queryByTestId('header-back')` is null.
- Sweep after screen work: open every screen whose `<ScrollView` appears **before** its header element in JSX, and every `ListHeaderComponent={...}` that renders a header/back button.

## Touchables — version gotcha (RN)
`<Pressable style={({pressed}) => ({...})}>` can **silently drop layout/visual styles** (flexDirection, padding, backgroundColor, width, borderRadius) on some RN/Expo versions. Symptom: children stack vertically, no bg/padding.
- Use **`TouchableOpacity` + `StyleSheet.create({...})`** for touchables needing layout.
- Callback-style only for a single press-feedback prop.

## List screens — performance by default
- `FlatList` (never `.map()` a long list).
- Row component wrapped in `memo`.
- `useCallback` for `renderItem` + every handler; `useMemo` for derived/filtered data.
- **No inline `() => {}` or inline `{}` style objects** passed to rows (breaks memo).
- Stable `keyExtractor`; `getItemLayout` when row height is fixed.
- Lazy load: `onEndReached` → next page. Never load or show everything at once.

### One paging function for every source (required)
Write ONE hook that returns a list page by page (e.g. `usePages(source, keyOf)` → `{ items, next, loading }`) and let `PaginatedList` call it. Screens never know where data lives:
- **Server** → fetch the next page by cursor/offset. **On-device storage** → read the next page from the store. **In-memory array / bundled content** → slice it.
- 20 items per page for all of them. Bundled lists too: dumping 200 rows at once is a bug even when no API is involved.
- **Load-more spinner about 1s before fetching** the next page, with one in-flight timer. Fast flings trigger one request per page, not many.
- **Pull-to-refresh spins at least 1s**; pulling again while it spins does nothing. Drive the spinner from the user's pull, not from the query library's background `isRefetching`.
- Changing filter or search goes back to page 1; adding/removing one item keeps the scroll position.

### Search boxes: debounce 1s (required)
Use ONE hook (e.g. `useSearch()` → `{ text, setText, q }`): `text` updates the input immediately, `q` (what filters or calls the API) changes only after typing has stopped for 1 second. Never filter or call the API on every keystroke, for local data as well. Clearing the box restores the full list at once; clear the timer on unmount. This is debounce, not throttle.

### Guard them with tests
A repo test that fails when a screen renders a fetched list with `.map`, or has a search box without the shared hook, plus fake-timer tests for the 1s delays.

## Styling
- `StyleSheet.create` over inline objects (perf + reliability).
- Add a token instead of repeating a hex.
- Avoid white-on-white: a white card on a white bg needs a border or tint.

## Architecture
- `app/` (or navigator) = thin routing, one-line re-exports.
- `src/modules/{domain}/screens`, `src/components/{ui|layout|feedback|list|cards}`, `src/infra/` (api, storage, push).

## Design fidelity
- Match design by **ratio**, not fixed pt: size elements relative to their container; account for safe-area insets. See `analyzing-designs-for-code` for pixel/ratio extraction.
- Verify on a real screenshot before claiming done.

## Common mistakes
- Header inside `ScrollView` / as `ListHeaderComponent` → scrolls away; keep it a sibling above the scroll.
- Writing screens before tokens/primitives exist → inconsistent UI, hard to re-skin.
- Hardcoding colors/sizes instead of tokens/ratios.
- Searching on every keystroke, or showing a whole local list at once because "it's not from the server".
- Per-screen paging, spinner or search-delay code instead of the shared hooks.
- `.map()` lists, inline callbacks in rows → jank + re-render.
- Pressable callback-style for layout → collapsed touchables.
