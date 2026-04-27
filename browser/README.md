# Browser Plugin

This plugin provides persistent Playwright browser automation tools for the `local-ai-home-assistant` observer.

## Plugin structure

- `browser-plugin.js` — plugin entrypoint and tool registration
- `lib/browser-daemon.js` — persistent Chromium daemon and browser helper functions

## Features

The plugin registers worker-scoped tools for browser automation:

- Navigate to URLs
- Take screenshots
- Click and fill page elements
- Extract page text and HTML
- List links and forms
- Execute JavaScript in the page context
- Scroll and hover
- Export page content to PDF
- Read cookies and page metrics
- Navigate browser history and reload pages
- Shut down the browser daemon gracefully

## Requirements

- Observer runtime with Node.js
- `playwright` or `playwright-core`
- Chromium installed for Playwright

Install locally with:

```bash
npm install playwright
npx playwright install chromium
```

## Installation

Place the `browser/` directory in a plugin discovery path, or upload a zipped package containing `browser-plugin.js` and the `lib/` directory.

Recommended target locations:

- `server/plugins/browser/`
- `.derpy-observer-runtime/plugins-runtime/modules/browser/`

Then restart the observer and enable the plugin in the Plugins UI.

## HTTP routes

- `GET /api/plugin/browser/status`
- `POST /api/plugin/browser/shutdown`

## Security and privacy

- This repository contains no embedded secrets or credentials.
- No local user-specific or machine-specific data is included.
- The plugin only exposes browser automation within the observer plugin framework.
