# Our own copy of the chart library

These are the exact packages from npm (`@luxalgo/vela` 0.11.2 and `@luxalgo/vela-ui` 0.4.7, Apache-2.0; the LICENSE and NOTICE files are inside each). `package.json` installs from here, so Jaguar keeps building and running if Vela's company closes, removes the package or releases a version that breaks things.

To upgrade, never in a hurry:

1. Read Vela's changelog.
2. On a branch, run `npm pack @luxalgo/vela@<version> @luxalgo/vela-ui@<version>` in this folder.
3. Change both paths in `package.json` (`dependencies` and `overrides`), then run `npm install`.
4. Run `npm test` (`vela-contract.test.ts` lists what Jaguar needs; `vela-surface.test.ts` fails if the new version adds a network call, `eval` or a new web address: read why before allowing it), `npm run build` and `npm run smoke`.
5. Look at the chart, drawings and indicators yourself. Only then merge, and delete the old files.

To go back, undo the commit.
