# Skyline Relay and the Space bar that started a match too soon

At a tournament booth, a player can press **Space** to start a 60-second match. An operator can press **Tab** to focus **TEMPO**, then **Space** to adjust the pace. In the [original build](https://github.com/oppo2357/skyline-relay-c9/tree/d1474e126c911cdb1c43e8a8c5edaff09cbcc777), that second sequence started a match and left settings closed in [all three engines](qa/keyboard-before.json).

## Following the keystroke

Codex reproduced the bug with Playwright. The game's global shortcut handled Space on keydown, before the browser could activate the focused button on keyup.

Codex changed the [keyboard handler](src/main.ts) to let focused buttons handle Space. Opening settings now moves focus into the dialog and makes the background inert. Selecting a preset updates the existing button in place so it keeps focus. Escape returns focus to TEMPO.

## What the review added

Gemini reviewed the dialog change and suggested testing the header, Enter, and gameplay keys while settings were open. A separate Playwright run checked all three engines. Header clicks left sound unchanged, Enter and gameplay keys left the match idle, and Space still inserted a space in the JSON editor.

## What IntelliJ IDEA caught

An offline inspection of a source snapshot with IntelliJ IDEA 2026.3.1's `inspect.bat` flagged an unused constant, `SECTOR_LABELS`, in the [simulation engine](src/engine/simulation.ts). The [XML report](qa/inspection/before.xml) points to line 25 of the [original file](https://github.com/oppo2357/skyline-relay-c9/blob/d1474e126c911cdb1c43e8a8c5edaff09cbcc777/src/engine/simulation.ts#L25). A reference search confirmed the game never read this table. We removed it in [the keyboard update](https://github.com/oppo2357/skyline-relay-c9/commit/bd2205454a1ba2b56e29b800c62bf95999b97f62) and repeated the inspection with the [same profile](qa/inspection/Booth.xml).

```bat
inspect.bat "%CD%\inspection" "%CD%\Booth.xml" "%CD%\report" -v2
inspect.bat "%CD%\inspection" "%CD%\Booth.xml" "%CD%\report2" -v2
```

The second run no longer emitted `JSUnusedGlobalSymbols.xml`. Other warnings remained, including missing dependencies in the source-only snapshot. We used a separate build with installed dependencies to run the game.

## One warning worth a second look

Running the Booth profile on the updated dialog produced [one HTML warning](qa/inspection/HtmlWrongAttributeValue.xml) at line 126 of `src/main.ts`. IDEA saw an external fragment where it expected a value for `aria-pressed`. The browser tests passed, so the warning alone did not establish an accessibility failure. It did expose two ways of setting the same state. The initial render interpolated a value into HTML and later clicks used a DOM setter.

Now [syncPresetSelection](src/main.ts) handles both paths. Our test switches presets twice and checks that exactly one button is visually selected, has focus and reports `aria-pressed="true"`. Every other preset must report `false`.

The [inspection summary](qa/inspection/findings.json) lists findings by file and line. The two dialog runs used the same command with `inspection-final` as input. The HTML warning went from one in `report-final` to zero in `report4`. Both retained 26 CSS findings, one writing suggestion and three package warnings.

## What passed

The [keyboard regression test](qa/keyboard.py) passed in all three engines. On the start screen, Tab then Space opens TEMPO. Space alone still starts the match.


## Try the regression test

From the repository root with Node 22 and Python 3.10+ available, run:

```sh
npm ci
npm test
npm run build
python -m pip install playwright
python -m playwright install chromium firefox webkit
python qa/keyboard.py dist
```

Or [try it in the booth](https://oppo2357.github.io/skyline-relay-c9/). Press Tab, Space, then Shift+Tab. Focus should land on **DONE**. Press Enter to close settings. The player still has all 60 seconds.
