Jaguar FX — Complete Migration from TradingView Lightweight Charts to LuxAlgo Vela
1. Project Context
I am building Jaguar FX, a modern trading platform focused on forex traders, especially beginners and developing traders.
Our current charting implementation uses TradingView Lightweight Charts. However, we are reaching its limitations and want to migrate to LuxAlgo Vela as our primary charting engine.
I have already installed the LuxAlgo Vela skills globally for Claude Code. Make use of the relevant installed skills, especially those relating to Vela's chart engine, workspace, plugins, and data providers.
Your task is to investigate the existing implementation and carry out a carefully planned migration to Vela.
This is an actual migration project, not just a theoretical assessment.
2. Primary Objective
Replace TradingView Lightweight Charts with LuxAlgo Vela as the chart-rendering foundation of Jaguar FX.
We want more control over our charting capabilities, extensibility, customization, and future development.
Vela should become the foundation for our charting experience, allowing us to expand Jaguar FX without being unnecessarily constrained by our current chart library.
However, this migration must not compromise the existing Jaguar FX application.
3. Critical UI Requirements
Do not replace Jaguar FX's entire application interface with Vela's default workspace.
Jaguar FX already has its own identity, design system, layout, and trading experience.
Preserve:

* Existing Jaguar FX sidebar and navigation.
* Existing dashboard layout.
* Existing trading interface.
* Existing buy/sell panels.
* Existing account balance and equity displays.
* Existing watchlist and market panels.
* Existing application theme and styling.
* Existing responsive behaviour.
* Existing application-wide components.

Vela should power the charting experience inside our existing application.
Vela integration approach
Investigate the available integration options:

1. Vela chart engine independently.
2. Vela workspace.
3. Vela UI components independently.
4. A hybrid approach combining Vela's chart engine with Jaguar FX's existing interface.

Prefer a hybrid architecture where:

* Vela handles chart rendering and chart-specific functionality.
* Jaguar FX controls the surrounding application interface.
* We can selectively use Vela components where they genuinely improve the charting experience.
* Vela's default workspace does not dictate our application's overall layout.

Do not assume that Vela's default UI is mandatory.
Use Vela's theming and customization APIs to make the chart feel native to Jaguar FX.
4. First: Inspect the Existing Codebase
Before making changes, thoroughly inspect the repository.
Identify:

* Where TradingView Lightweight Charts is installed and initialized.
* All chart-related components.
* Chart configuration and initialization logic.
* Current market-data provider.
* Historical candle fetching.
* Live price updates and subscriptions.
* Timeframe management.
* Symbol management.
* Indicator implementation.
* Drawing tools, if implemented.
* Trade markers and position overlays.
* Crosshair and tooltip behaviour.
* Chart event handlers.
* Chart state management.
* Chart-related API routes and server actions.
* Existing WebSocket or streaming infrastructure.
* Any chart-related database structures.
* Existing tests.

Search the entire codebase for references to Lightweight Charts.
Do not assume how the current architecture works. Verify it from the actual source code.
5. Study Vela Before Implementing
Read the installed Vela skills and official documentation.
Investigate the actual APIs and capabilities available in the installed version.
Pay particular attention to:

* Core chart initialization.
* Chart rendering architecture.
* Candlestick charts.
* Line charts and other supported chart types.
* Timeframe handling.
* Symbol switching.
* Historical OHLCV data.
* Real-time data updates.
* Custom data providers.
* Indicators.
* Drawing tools and chart interactions.
* Crosshair and chart events.
* Chart themes and customization.
* Plugin SDK and extensibility.
* Multi-chart support.
* Workspace functionality.
* Responsive layouts.
* Performance and memory management.

Verify which features are available natively, which require plugins, and which require custom implementation.
Do not invent APIs or assume that examples from another version are compatible with our installed version.
6. Market Data Integration
This is one of the most important parts of the migration.
Jaguar FX must retain control over its market-data architecture.
Inspect our current market-data source and determine exactly how data reaches the chart.
We need Vela to support our existing data infrastructure wherever technically possible.
Requirements:

* Historical OHLCV candle loading.
* Real-time price updates.
* Multiple timeframes.
* Symbol switching.
* Correct candle timestamps.
* Correct timezone handling.
* Accurate OHLC values.
* Proper candle updates.
* No duplicate candles.
* No missing candle intervals without appropriate handling.
* Efficient subscription management.
* Proper loading and error states.
* Reconnection handling.
* Data validation.

Investigate Vela's custom data-provider architecture.
Do not automatically switch our data provider to Binance, Coinbase, or Hyperliquid just because Vela offers integrations for them.
Our existing market-data source should remain the source of truth unless there is a documented technical reason to change it and I approve that change.
If the current provider cannot integrate directly, propose an adapter layer.
The architecture should ideally separate:
Market Data Provider → Jaguar FX Data Adapter → Vela Chart Engine
This should allow us to change data providers in the future without rebuilding the entire charting system.
7. Charting Features We Want
Build the migration with extensibility in mind.
Investigate and implement the following features where supported and appropriate.
Core chart functionality

* Candlestick charts.
* Line charts.
* Multiple timeframes.
* Symbol switching.
* Zooming and scrolling.
* Crosshair.
* Price scale.
* Time scale.
* OHLC information.
* Live price updates.
* Historical chart navigation.
* Chart resizing.
* Fullscreen chart mode.
* Responsive chart layout.

Technical analysis
Investigate support for:

* Moving averages.
* EMA.
* SMA.
* RSI.
* MACD.
* Bollinger Bands.
* Stochastic oscillator.
* Volume indicators.
* ATR.
* Other useful technical indicators.

Determine which are available natively and which require custom plugins or calculations.
Do not duplicate indicator calculations unnecessarily if reliable implementations already exist.
Drawing and analysis tools
Investigate support for:

* Trendlines.
* Horizontal lines.
* Vertical lines.
* Rectangles.
* Support and resistance zones.
* Fibonacci retracement.
* Price annotations.
* Text annotations.
* Drawing selection and deletion.
* Drawing persistence.

Where possible, drawings should be saved and restored for authenticated users.
Trading-specific overlays
Investigate implementation of:

* Buy and sell markers.
* Entry price lines.
* Stop-loss lines.
* Take-profit lines.
* Open position overlays.
* Historical trade markers.
* Risk/reward visualization.

These must integrate with Jaguar FX's existing paper-trading engine.
The chart must not independently calculate or modify financial balances or execute trades.
The server-side trading engine remains authoritative.
8. Multi-Chart Workspace
Investigate Vela's multi-chart capabilities.
We may eventually want traders to view:

* XAUUSD on the 1-minute timeframe.
* XAUUSD on the 15-minute timeframe.
* XAUUSD on the 1-hour timeframe.
* XAUUSD on the 4-hour timeframe.

We may also want to compare different trading instruments.
Determine whether we can support:

* Single-chart mode.
* Two-chart layout.
* Four-chart layout.
* Custom chart layouts.
* Independent symbol and timeframe selection.
* Synchronized crosshairs where supported.
* Synchronized time navigation where supported.
* Saved chart layouts.

Do not make multi-chart mode mandatory.
Single-chart mode must remain excellent and should be the default unless our existing product design suggests otherwise.
Implement multi-chart support in a modular way so it can be introduced progressively.
9. Jaguar FX Design Integration
The chart should look like it belongs to Jaguar FX.
Inspect our existing design tokens and visual conventions.
Maintain consistency with:

* Background colours.
* Candle colours.
* Typography.
* Borders.
* Spacing.
* Buttons.
* Dropdowns.
* Tooltips.
* Menus.
* Dark/light theme behaviour, if supported.
* Accent colours.

Do not blindly use Vela's default theme.
Create a reusable Jaguar FX Vela theme configuration.
Keep chart-specific controls visually consistent with the rest of Jaguar FX.
Do not redesign unrelated pages or components.
10. Architecture and Code Quality
The migration must produce maintainable code.
Avoid putting the entire chart implementation into one massive component.
Create sensible modules based on the existing project structure.
Consider separating:

* Vela chart initialization.
* Chart configuration.
* Market-data adapter.
* Historical data loading.
* Real-time subscriptions.
* Timeframe management.
* Symbol management.
* Indicator management.
* Drawing management.
* Trade overlays.
* Chart persistence.
* Theme configuration.
* Multi-chart workspace.

Use TypeScript properly.
Avoid unnecessary `any` types.
Follow existing project conventions.
Clean up obsolete Lightweight Charts code only after the Vela migration is verified and the old implementation is no longer needed.
Avoid unnecessary dependencies.
11. Performance and Scalability
Jaguar FX is intended to support a growing number of traders.
Do not design the charting system around only one user.
Consider:

* Efficient real-time updates.
* Shared market-data subscriptions where appropriate.
* Avoiding duplicate provider connections.
* Proper component lifecycle management.
* Memory leak prevention.
* Efficient chart resizing.
* Avoiding unnecessary React re-renders.
* Historical data pagination or progressive loading.
* Efficient indicator calculations.
* Cleanup of WebSocket subscriptions.
* Handling multiple charts without excessive resource consumption.

Do not create a separate market-data connection for every chart if our architecture can safely reuse a shared feed.
Avoid introducing Redis, queues, microservices, or other infrastructure without a demonstrated need.
12. Security and Data Integrity
Maintain Jaguar FX's existing security architecture.
Ensure:

* No private API keys are exposed in browser code.
* Market-data input is validated.
* Untrusted market-data values are not rendered as executable HTML.
* Authenticated users can only access their own saved chart configurations and drawings.
* Database writes use the correct authorization checks.
* Existing Supabase Row Level Security policies remain intact.
* No client-side chart event can bypass server-side trading validation.
* Trade overlays accurately represent server-authoritative trade records.

Do not weaken authentication or database security to simplify the migration.
13. Migration Strategy
Perform the migration in controlled phases.
Phase 1 — Codebase and Vela assessment

* Inspect the existing chart implementation.
* Read the relevant Vela documentation and skills.
* Identify compatibility issues.
* Map existing features to Vela capabilities.
* Identify missing functionality.
* Produce the proposed migration architecture.

Phase 2 — Vela proof of concept
Create a separate Vela proof of concept inside the project.
It must:

* Render a working candlestick chart.
* Load historical data.
* Display live updates using our existing market-data source, if compatible.
* Support timeframe switching.
* Support symbol switching.
* Match Jaguar FX's visual theme.

Do not replace the production chart yet.
Phase 3 — Core chart migration
Once the proof of concept works:

* Integrate Vela into the existing chart component architecture.
* Migrate historical data loading.
* Migrate live price updates.
* Migrate symbol and timeframe handling.
* Implement chart configuration.
* Preserve the existing application layout.

Phase 4 — Trading and analysis features
Migrate or implement:

* Technical indicators.
* Drawing tools.
* Trade markers.
* Entry, stop-loss and take-profit lines.
* Risk/reward overlays.
* Chart persistence where appropriate.

Phase 5 — Workspace and advanced functionality
Introduce multi-chart capabilities as a separate feature.
Keep the default single-chart experience simple.
Phase 6 — Cleanup
After verification:

* Remove obsolete Lightweight Charts dependencies.
* Remove obsolete chart components.
* Remove unused chart utilities.
* Update documentation.
* Update tests.
* Check for duplicate implementations.

Do not remove the old chart implementation until the replacement is verified.
14. Testing Requirements
Test the migration thoroughly.
At minimum:
Functional tests

* Chart initializes correctly.
* Historical candles load.
* Live updates work.
* Timeframe switching works.
* Symbol switching works.
* Chart resizing works.
* Indicators render correctly.
* Drawings behave correctly.
* Trade overlays match actual paper-trading records.

Data integrity tests

* No duplicate candles.
* Correct timestamps.
* Correct OHLC values.
* No incorrect candle updates.
* No stale subscriptions after symbol changes.
* No unexpected gaps caused by the adapter.

Performance tests

* Chart remains responsive during live updates.
* Multiple charts do not cause excessive memory consumption.
* No repeated WebSocket subscriptions.
* No memory leaks after mounting and unmounting.
* No unnecessary React rendering.

Regression tests

* Existing Jaguar FX navigation works.
* Trading panels still work.
* Paper-trading functionality remains intact.
* Watchlists remain intact.
* Account balances and equity displays remain intact.
* Existing application responsiveness remains intact.

Use the testing tools already available in the repository where possible.
Do not run destructive tests against production data.
15. Documentation
Create or update:
`docs/charting/`
Include:

* `CHARTING_ARCHITECTURE.md`
* `VELA_INTEGRATION.md`
* `MARKET_DATA_ADAPTER.md`
* `INDICATORS_AND_DRAWING_TOOLS.md`
* `MULTI_CHART_WORKSPACE.md`
* `CHARTING_TEST_PLAN.md`
* `MIGRATION_NOTES.md`

Document the architecture, important decisions, integration details, known limitations, and future extension points.
16. Licensing and Commercial Use
Before completing the migration, inspect the licences of the exact Vela packages and dependencies we intend to use.
Identify:

* Core package licence.
* Workspace package licence.
* UI package licence.
* Plugin-related licences.
* Any commercial-use restrictions.
* Attribution requirements.
* Any restrictions that could affect Jaguar FX as a commercial product.

Do not assume that every package in the Vela ecosystem has the same licence.
Flag any licence uncertainty before proceeding with a commercial deployment.
17. Important Rules

* Do not redesign Jaguar FX.
* Do not replace the entire application interface with Vela's default workspace.
* Do not change unrelated features.
* Do not change the database schema without a documented reason and approval.
* Do not modify existing Supabase RLS policies without approval.
* Do not change our market-data provider without approval.
* Do not remove existing working functionality.
* Do not fake market data to make the chart appear functional.
* Do not claim a feature is implemented when it is only a placeholder.
* Do not invent Vela APIs.
* Do not install unnecessary packages.
* Do not expose secrets or credentials.
* Do not perform destructive production operations.

If a feature cannot be implemented with Vela directly, explain the limitation and propose a suitable alternative.
18. Final Acceptance Criteria
The migration is successful when:

1. Vela replaces Lightweight Charts as Jaguar FX's actual chart-rendering engine.
2. Jaguar FX retains its existing application layout and identity.
3. Our existing market-data source works through a reliable integration.
4. Historical and real-time candle data work correctly.
5. Symbol and timeframe switching work.
6. Existing paper-trading functionality remains intact.
7. Chart-specific controls integrate visually with Jaguar FX.
8. The implementation is modular and maintainable.
9. Performance and regression tests pass.
10. The exact licences of the selected Vela packages have been reviewed.
11. The migration is documented.

19. How to Execute
Start by inspecting the repository and reading the installed Vela skills.
Then produce a concise technical assessment containing:

* Current chart architecture.
* Existing chart features.
* Vela packages and APIs verified.
* Proposed integration architecture.
* Market-data compatibility.
* Features requiring custom implementation.
* Licensing findings.
* Migration risks.

After the assessment, proceed with the migration in phases.
Do not stop at producing a proposal: implement the migration and verify it, while respecting all approval gates above.
If you encounter a decision that could break existing functionality, require a database change, affect production market-data infrastructure, or introduce a significant licensing or security risk, stop and explain the issue before proceeding.
At the end, provide:

* What was migrated.
* Files created or modified.
* Packages added or removed.
* Features successfully implemented.
* Tests executed and their results.
* Known limitations.
* Remaining work.
* Confirmation that existing Jaguar FX functionality was preserved.

The ultimate goal is to make Vela the charting foundation of Jaguar FX, not to turn Jaguar FX into a copy of Vela's default trading interface.

And explain:

1. What you did.
2. Why you did it.
3. What alternatives existed.
4. What it means for Jaguar FX long-term.
