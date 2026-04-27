# Browser Plugin for Local AI Home Assistant

A reusable plugin for the `doctarock/local-ai-home-assistant` observer plugin system. This plugin adds persistent Playwright browser automation tools for worker tasks, including navigation, screenshots, element interaction, HTML/text extraction, and PDF export.

## What it provides

- `browser_navigate`
- `browser_screenshot`
- `browser_click`
- `browser_fill`
- `browser_get_text`
- `browser_get_html`
- `browser_get_links`
- `browser_get_forms`
- `browser_evaluate_js`
- `browser_scroll`
- `browser_hover`
- `browser_type`
- `browser_select`
- `browser_wait_for`
- `browser_go_back`
- `browser_go_forward`
- `browser_reload`
- `browser_get_cookies`
- `browser_get_metrics`
- `browser_export_pdf`
- `browser_current_url`
- `browser_shutdown`

## Installation

### Option 1: Plugin folder install

1. Copy the `browser/` directory into your observer plugin discovery path.
   - For example: `server/plugins/browser/`
2. Ensure the entrypoint file is named `browser-plugin.js`.
3. Restart the observer service.
4. Enable the plugin in the Plugins UI.

### Option 2: UI upload

1. Zip the `browser/` directory containing `browser-plugin.js` and `lib/`.
2. Upload it through the Plugins UI.
3. Restart the observer if required.
4. Enable the plugin from the Plugins UI.

## Requirements

- Node.js installed for the observer runtime.
- `playwright` or `playwright-core` available to the observer process.
- Chromium installed for Playwright browser automation.

### Install Playwright

```bash
npm install playwright
npx playwright install chromium
```

If the observer is running inside a sandbox environment, the sandbox image must also contain the Playwright dependency and Chromium runtime.

## Usage

Once enabled, the plugin registers worker-scoped browser tools and exposes a minimal status route:

- `GET /api/plugin/browser/status`
- `POST /api/plugin/browser/shutdown`

Tool usage happens through the observer tool catalog and worker task execution.

## Privacy and security sweep

- No API keys, passwords, or personal credentials are present in this repository.
- No local Windows user paths or email addresses were found in the plugin source.
- The plugin does not embed third-party tracking or analytics.
- It runs in-process for the observer and only exposes browser automation APIs through the observer plugin system.

## Notes

- This plugin is intended for local or trusted deployments.
- Review observer sandbox policies and plugin permissions before enabling in production.
