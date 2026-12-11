# Jello Menu

Jello Menu is a browser bookmarklet that adds a small floating toolbar to the
page you are viewing. It runs in the current tab and does not require an
extension, server, or additional packages.

## Install

1. Open `install.html` in a browser.
2. Show the browser's bookmarks bar if it is hidden.
3. Drag the **Jello Menu** link on the page to the bookmarks bar.
4. Visit a page and click the new bookmark to open the toolbar.

Alternatively, create a bookmark manually and set its URL to the complete
contents of `bookmarklet.txt` (including the `javascript:` prefix). Keep the
bookmarklet contents on one line.

## Toolbar functions

- **Top / Bottom** — smoothly scroll to the start or end of the page.
- **Reload** — reload the current page.
- **Invert** — toggle an inverted color filter.
- **CSS** — view page stylesheets and edit their CSS. Save applies changes to
  the current page; they are temporary and reset when the page reloads.
- **JS** — view page scripts and edit and re-run JavaScript on the current
  page. Re-running a script can register duplicate event listeners or timers.
- **Inspect** — hover over elements to highlight them and see their tag, size,
  ID, and classes. Click an element to copy a CSS selector. While inspecting,
  page interactions are intercepted; press **Esc** to exit.
- **Close** — remove the toolbar from the page.

Click the bookmarklet again to toggle the toolbar. **Esc** closes the active
inspector or editor first, then closes the toolbar.

The CSS and JavaScript editors also have a **Download** button for saving a
local copy of the selected source or your edits.

## Notes and limitations

- The editor works only on the current page; saving edits does not change the
  site's files.
- The browser may block bookmarklets on restricted pages. A page's Content
  Security Policy can also prevent JavaScript edited in the JS panel from
  running.
- Cross-origin restrictions may prevent the editor from loading external
  scripts or stylesheets. The CSS editor may be able to read a live stylesheet
  instead, but comments and formatting can differ.

## Project files

- `install.html` — bookmarklet link and a sample page for trying the toolbar.
- `bookmarklet.txt` — ready-to-use bookmark URL.
- `jello-menu.js` — readable JavaScript source for the bookmarklet.
