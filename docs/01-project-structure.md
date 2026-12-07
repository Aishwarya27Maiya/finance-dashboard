# How the project is organised

## Running it

```bash
npm install     # once, downloads the libraries
npm run dev     # starts the app at http://localhost:5173
```

## What happens when the app opens

1. `index.html` loads. A tiny script reads your saved theme so the page never flashes the wrong colours.
2. `src/main.jsx` starts React and loads the styles in `src/index.css`.
3. `src/App.jsx` wraps everything in:
   - `ThemeProvider` (`src/lib/theme.jsx`): light or dark mode, remembered in the browser
   - `PreferencesProvider` (`src/lib/preferences.jsx`): the currency (USD or INR) and the month you are viewing
   - The router: picks the page from the address bar
4. `src/app/Layout.jsx` draws the sidebar and top bar, then the current page inside them.

## Adding or renaming a page

Every page is listed once in `src/app/routes.js`: its address, sidebar label, icon and group.
The sidebar, the page title and the routes are all built from that list.

## Colours

All colours are CSS variables in `src/styles/theme.css`, one set for light and one for dark.
`src/index.css` turns them into Tailwind classes such as `bg-surface`, `text-muted` and `border-line`,
so components never contain raw colour codes. Change the variables and the whole app follows.
