# UI Layout Review

Review date: 2026-12-05. Source: user's explicit OK / need edit / no comment review.

**Partial approval only. The complete UI layout is not yet approved or locked.** Preserve approved areas; change only the requested revision areas. After the user's final approval, freeze layout and proceed with function/logic work. Widget First remains mandatory.

## Fixed region names — user numbering reference

Use these exact numbers/names for later layout instructions. The numbers identify regions; do not display large numbers on the application UI.

| Number | English name    | 中文名称       | Scope                                                                                                               |
| ------ | --------------- | -------------- | ------------------------------------------------------------------------------------------------------------------- |
| 1      | Top Toolbar     | 顶部工具栏     | Native symbol search, timeframe, chart types, Indicators and Snapshot; Z aligns with this header row.               |
| 2      | Drawing Toolbar | 左侧绘图工具栏 | Native drawing tools on the left.                                                                                   |
| 3      | Chart Canvas    | 主图表区域     | Native chart, legend, price/time scales, volume and bottom chart controls.                                          |
| 4      | Main Sidebar    | 右侧主面板     | Target custom panel: Watchlist above selected-symbol details/technicals. TV native chart remains separate.          |
| 5      | Icon Sidebar    | 右侧图标栏     | One narrow icon column beside 4. Integrate retained useful app actions here; no extra third column/second app rail. |

Regions 4 + 5 form the requested two-column custom sidebar. The custom 4/5 replacement is now implemented under the latest explicit instruction; user review is still pending.

### Icon cleanup — latest user instruction supersedes placeholder retention

- Remove functionless Replay, Undo, Redo, Chart Settings, Object Tree/Data Window and Analysis app icons. Native keyboard/context-menu functions are unaffected.
- Retain working Watchlist, Symbol Information, Fullscreen and Help actions. Z remains the navigation entry, aligned with region 1.
- Remove the duplicate Add icon from the rail. Add remains accessible from the Watchlist header and Z menu; put it in region 4's header when the custom panel is implemented.
- Native Snapshot stays in region 1. Do not add a duplicate app camera icon.
- No-function features remain pending in the project records; removal of their icons does not complete those functions.

## Approved — preserve

- [x] Overall layout
- [x] Drawing toolbar
- [x] Chart canvas
- [x] Bottom chart controls
- [x] Responsive layout
- [x] Native timeframe popup
- [x] Native chart-type popup
- [x] Native Indicators dialog
- [x] Indicator Settings
- [x] Drawing menus/settings
- [x] Chart Settings/context menu
- [x] Snapshot popup (UI approved; actual image download validation remains incomplete)
- [x] Z navigation popup content/design
- [x] Research Symbol Information
- [x] Font family, size, weight and text colours
- [x] Icon style, size and stroke
- [x] Button spacing, hover, selected and focus states
- [x] Panel width, borders, scrolling and collapse behaviour
- [x] Loading/empty/error/unavailable states
- [x] Data/Settings page layout and navigation

## Needs edits — not approved

| ID     | Area                      | Requested revision                                          | Constraint / implementation status                                                                                                                                                                                                                                                                               |
| ------ | ------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI-R01 | Top toolbar               | Restore previous icons/buttons, following the TV header     | TV native controls remain approved. Custom icon restoration must not replace the native Indicators/timeframe/chart-type functionality. Arbitrary host buttons cannot be inserted inside the cross-origin hosted toolbar through the documented configuration.                                                    |
| UI-R02 | Watchlist sidebar         | Add button; keep ellipsis menu on the header row; follow TV | The hosted native watchlist differs from the full website editor. Its internal header/button arrangement cannot be patched from host CSS. Do not label the independent research Add action as a native TV list edit.                                                                                             |
| UI-R03 | Native panel rail         | Restore prior buttons and functions; follow TV              | Previous Zyrels research watchlist/info/help/fullscreen remain available through Z. No documented API inserts them in the native embedded rail. Object Tree/Data Window remain unsupported placeholders, not functioning features.                                                                               |
| UI-R04 | Z menu trigger            | Move to header; circular design                             | Popup itself approved. Trigger location/shape revision authorized; exact placement must avoid hiding native symbol search/Snapshot or introducing an unapproved second toolbar/rail.                                                                                                                             |
| UI-R05 | Symbol Search             | List all by default                                         | Confirmed by screenshot: native search with All category selected, All sources, and default results visible before typing. This is not the PostgreSQL research catalog. The native market search and app research catalog are separate datasets.                                                                 |
| UI-R06 | Research Watchlist dialog | Discoverable open button                                    | Restored direct external Research watchlist button plus circular header Z → Research watchlist. Awaiting user review.                                                                                                                                                                                            |
| UI-R07 | Add to Watchlist dialog   | Discoverable open button                                    | Restored direct external Add to research watchlist button plus the Z menu/list Add paths. Uses PostgreSQL stored source series. Direct Z → Add to research watchlist entry added; existing Z → Research watchlist → Add to watchlist path retained. Header discoverability and final UI approval remain pending. |

## No comment — not an approval or a requested change

- [ ] TradingView attribution (must remain visible)
- [ ] Chart Help dialog
- [ ] Dialog positioning

## Rules during revisions

- Keep the approved native drawing/chart/dialog implementations and their working functionality.
- Reuse official TV components before developing a replacement. Do not scrape the chart, manipulate iframe internals, use undocumented commands or impersonate native controls.
- Do not change approved layout areas to work around unsupported native toolbar/rail customisation.
- Report the hosted-widget/full-website difference explicitly before any necessary integration/layout change.
- Main chart remains independent of backend candles. Keep research watchlist/source data and backend architecture intact.
- Browser checks only at final meaningful acceptance/debugging; no routine repeated setup.

## Clarifications confirmed by the user

- Symbol Search: use the native TV search shown in the user's screenshot, default **All / All sources**, with instrument results before typing. Retain market-category tabs and source identity; do not substitute the stored-series chooser.
- Restore previous action inventory: header Replay, Undo/Redo, Settings, Fullscreen and Snapshot; right-panel actions Research watchlist, Object Tree/Data Window, Symbol information, Analysis and Help. Working commands stay connected; unimplemented commands have normal appearance/hover and truthful labels.
- Native Snapshot remains the functioning native camera command; do not add a broken duplicate.
- User direction: if insertion is not allowed, do not place app buttons inside the native widget. Restore them in an independent external action area. A 44px Zyrels action column is provided outside the widget, with a circular header-aligned Z trigger. No approved native controls may be covered or cropped. Native Snapshot remains on the TV header; Object Tree/Data Window and Analysis show honest pending/unavailable states.

## Implementation for review — external action area

- Circular Z button is header-aligned at the top of a separate 44px app column.
- Working direct buttons: Research watchlist, Add to research watchlist, Research symbol information, Fullscreen and Help.
- Restored entry points for Object Tree/Data Window and Analysis show unavailable/pending content; they do not read or imitate native chart state.
- Replay, Undo, Redo and Chart Settings are normal enabled-looking Planned placeholders with hover/cursor feedback. Native keyboard/context-menu functionality remains inside TradingView; no unsupported bridge is used.
- Native Snapshot stays on its existing working camera button. No duplicate snapshot placeholder is added.
- Widget occupies the remaining width. The app area does not overlay/crop its native toolbar, search, chart or watchlist. Its existing responsive behaviour remains intact.
- Watchlist +/ellipsis inside the hosted widget remain an unresolved full-website capability difference, not fixed by restoring research Add.
- These revised areas are awaiting the user's next UI review; no final layout lock is claimed.

## Latest verification

22 frontend tests, formatting, lint, type checks and production build passed. Final browser verified direct Add and Research watchlist buttons, Analysis pending dialog, viewport-centered research dialog (0px horizontal/vertical offset), circular top Z and non-overlapping boundaries (native widget right = external column left = 1396px at 1440px viewport). No page overflow was observed.

Native Symbol Search selects All / All sources and provides the screenshot-style multi-market default list after Clear. Important distinction: opening the hosted search initially pre-fills the current symbol (AAPL in this check). No documented setting was found to force an initially empty query, so automatic empty-query defaults are NOT marked completed. No iframe interception was added. Native watchlist header add/ellipsis parity remains unresolved.

## Latest implementation — only 4/5 (supersedes earlier external-column proposal)

User instruction: “123 dont touch, only proceed to 4 5”.

- [x] Disable native watchlist/details only. Native toolbar/drawing/chart configuration and renderer otherwise unchanged.
- [x] Replace region 4 with a custom upper watchlist and lower official Symbol Info/Technical Analysis. Info switches to the existing detailed information component.
- [x] Region 4 header has same-row Add and ellipsis. Ellipsis contains filter/sort; rows use the existing research data/source contract and selection/delete functions.
- [x] Region 5 is the only integrated app icon column. AppMenu no longer creates a second independent rail. Circular Z/navigation stays aligned with its header; functional list/info/fullscreen/help buttons retained.
- [x] Collapse/switch panel via rail; resize by pointer/keyboard with device width saved in LocalStorage. Narrow screens collapse initially, then open a readable overlay.
- [x] Tests verify panel switching/resizing/closing preserves the main chart node and that backend failures do not block the chart. Native sidebar configuration is off while other native controls remain enabled.
- [ ] Final user review of regions 4/5. Do not mark the whole UI approved/locked until confirmed.

The native quote list is replaced with actual stored research prices, explicitly labelled. Official summary widgets are independent TV data for the app selection; native internal symbol changes cannot synchronize back to the app. This limitation is visible and not disguised with copied chart data.

### Regions 4/5 final verification

23 frontend tests, formatting, lint, type checks and production build passed. Final browser confirmed:

- Desktop 1440px: chart container ends at x=1076; custom main panel is 320px wide at y=40; the single 44px icon rail starts at x=1396. The 4/5 shell has exactly two children and only one `.workspace-tools` rail exists. No horizontal page overflow.
- Add opens the existing source-aware chooser, including Already Added states; browser acceptance made no new database writes. The Add dialog center offsets were x=0/y=0.
- Ellipsis opens the filter/sort popup; filtering Apple removes the nonmatching stored row. Controls stay in the header row.
- Info switches to the existing information tabs; clicking the active icon collapses the main panel. Keyboard resize changed width 320→330 and restored it to 320. Component tests verify the main chart node is preserved by these operations.
- Official Symbol Info and Technical Analysis widgets render below the watchlist. Prices/ratings belong to TV widgets, separate from the explicitly labelled stored research rows.
- At 622px the main panel collapses on the breakpoint and reopens as a 360px overlay ending before the same single icon rail. No horizontal page overflow.

Native regions 1/2/3 were not reimplemented. The sole native option changes are disabling the region-4/5 watchlist and details. User UI approval remains pending.

## Region 4 tabs/header refinement — latest requested UI fix

- [x] Replace stacked Details/Technical Analysis widgets with separate Details / Technicals tabs in the lower main panel. Reuse SymbolDetails and mount only the active official widget.
- [x] Keep the existing full information view; its tabs scroll horizontally instead of wrapping into multiple rows.
- [x] Compact 44px Watchlist/Info headers, same-row Add/ellipsis, bounded title overflow and matching options-popup anchor. Compact symbol caption with selection limitation in tooltip.
- [x] Region 4 manages widget-stage sizing and scrolling; no styles or controls inside TV iframes are modified. Regions 1/2/3 are unchanged.
- Verification: 23 frontend tests, formatting/lint/type checks/build passed before final browser check. Tab switching preserves the main chart node and keeps only one detail script active.
- Final browser acceptance at 1440×900 confirmed Details / Technicals switching, a single active detail iframe, the complete technical gauge and rating counts, a 44px header, one integrated icon rail and no horizontal page overflow. Native regions 1/2/3 remain unchanged.
- [ ] User review of the latest 4/5 refinement; no overall layout lock yet.

### Whole-panel switching correction — latest user instruction, 2026-12-05

- [x] Watchlist header approved by the user; preserve its layout and actions.
- [x] Region 5 list/info icons switch the entire region 4: Watchlist alone or Symbol information alone. Remove the lower summary split and obsolete compact-summary mode/styles.
- [x] Reuse existing full information tabs and official widgets. Keep only one active widget; watchlist mode mounts none. Preserve region 1/2/3, resize/collapse behaviour and research data functions.
- [x] 23 frontend tests, formatting, lint, types and production build passed. Tests cover mutual exclusion, widget switching and preservation of the main chart node.
- [ ] User review of corrected whole-panel switching; no overall UI approval claimed.

### Header spacer and nested-tab correction — latest instruction

- [x] Remove nested information tabs. Info shows official supported widgets in one scrollable panel; Watchlist remains a separate full-height mode.
- [x] Remove the 40px main-panel top offset on desktop and narrow overlays. The Watchlist header now aligns with the workspace top; preserve its approved title/Add/options design. Move its options popup anchor accordingly.
- [x] Remove the long information introduction; keep app-selection/provenance limitations in the symbol tooltip. No native chart/toolbar/drawing changes.
- [ ] User visual approval remains pending.

### Research Data Window — explicit user scope, 2026-12-05

- [x] Data Window only, no Object Tree. Existing region-5 table icon opens the new full-height region-4 panel; preserve native 1/2/3, Watchlist and Info.
- [x] Screenshot-style grouped date/time, OHLCV, bar change and volume; Python EMA 20/50/100/200 and BB 20 SMA ± 2σ. BB uses population deviation; null warm-up, observed closed bars only, no future leakage. Reuse the existing indicators API; additive output fields, no schema/provider changes.
- [x] Exact app symbol/timeframe mapping, explicit source/basis choice for ambiguous series, selectable closed candle and UTC-to-KL display. No native crosshair connection or native indicator extraction claimed.
- [x] Real loading/empty/error states, provenance and independent chart loading. Tests cover timestamp alignment, null volume/warm-up, source ambiguity, missing matches and indicator failure.
- [x] 27 frontend tests, 4 Python indicator tests, lint/types/format/build passed. Final browser confirmed real stored AAPL values, historical bar switching/latest restoration, one rail and no page overflow. Display rounding polished after visual check; no database writes.
- [ ] User visual approval remains pending.

### Final Phase 03 UI acceptance — 2026-12-05

- [x] User approved the current workspace UI and confirmed native Snapshot export verification.
- Drawings/layout persistence and Malaysia/Forex/Gold coverage remain on hold per user direction.
- Watchlist Add search remains plan only. The hosted Advanced Chart Widget has no documented API to launch its native Symbol Search from Zyrels Watchlist Add or return the selected symbol to Zyrels.

### Native TradingView sidebar — user-authorized follow-up

- Enable the official hosted Watchlist, Symbol Details and Hotlists flags. The native Watchlist starts with the existing TradingView market shortcuts.
- The app panel starts collapsed. Region 5 still opens the separate Zyrels research panels.
- Native watchlist editing, persistence and synchronization require separate verification.
- Local browser confirmed the seeded native Watchlist, AAPL details and US Exchanges Volume Gainers. The hosted script dropped the Calendar setting during verification, so Calendar stays disabled.

- Local browser verified the native EMA legend entry and SPY comparison on the default AAPL chart. The existing top toolbar controls manage both presets.
- Latest indicator defaults replace EMA with Bollinger Bands and keep Volume. Requested band styles and an exchange-only legend toggle have no documented hosted embed settings.
- News Feed and Economic Calendar open individually in region 4 from the existing region 5 rail.
- Local verification confirmed that both sidebar entries open and both TradingView modules initialize. Story and event content remained unverified in the local browser.

- Expanded native Watchlist: local browser rendered all 15 requested rows plus AAPL and Maybank. The DXY row showed no quote during the check, and Maybank showed a TradingView sign-in requirement.
- Follow-up: the Capital.com DXY row displayed a quote. TradingView's Events iframe displayed dated calendar events in region 4 after replacing the web component that showed an error.

### Fixed right Icon Sidebar

- The user requested direct icons in place of the Z popup. The fixed rail contains Supercharts, Data and Settings on all routes. Supercharts also shows its workspace actions, including direct Add.
- Fullscreen is the top Supercharts icon. Its bottom divider uses the Main Sidebar header height and border.
- Settings is the single entry for connection status, data operations and display configuration. The old Data icon was removed and its URL redirects to Settings.
- The Settings icon opens a centered dialog over the current chart. Closing it restores access to the same chart instance.
- Workspace settings uses plain tables for data connections and configuration, with the existing sync and import forms below.
- Symbol information, News Feed and Economic Calendar open in a right drawer at 40% of the viewport width. The fixed icon rail stays accessible.
- Watchlist and Data Window now use the same 40% right drawer. Data Window uses the exact stored series selected in Zyrels Watchlist, including provider, timeframe and price basis.
- The Zyrels Watchlist drawer uses the same seeded instrument order as TradingView. Rows show saved research prices where available. Additional saved research series remain listed.
- The native TradingView roster includes mapped symbols from saved Zyrels watchlist series. Its seeded instruments stay listed, and multiple saved series for one chart symbol share a single native row. Widget changes do not sync back to Zyrels.
- Clicking outside a drawer or selecting a Watchlist symbol dismisses the drawer. Controls used to inspect content within a drawer remain usable.
- The existing Watchlist roster and order now come from PostgreSQL for both the Zyrels drawer and the TradingView embed. Saved research-series associations continue to supply stored quotes.
- Settings lists app-managed startup timeframe and indicator defaults. Saving them preserves the current chart session and takes effect when Zyrels is opened again or refreshed.
- Analysis has a compact toolbar for stored series, available timeframes and EMA visibility. The research chart sits to the left of its Data Window on wide screens. The fixed right rail retains its workspace actions.
- Analysis uses app-native symbol search and indicator dialogs, a compact timeframe and chart type toolbar, a visibly labeled rail entry, and equal-height chart and Data Window panes on desktop.
