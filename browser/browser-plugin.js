/**
 * Plugin Name: Browser
 * Plugin Slug: browser
 * Description: Persistent Playwright browser automation. Provides workers with tools to navigate pages,
 *              take screenshots, interact with elements, extract content, and run JavaScript.
 *              Uses a long-lived Chromium daemon (~100-200ms per command after first navigation).
 * Version: 1.0.0
 * Author: OpenClaw Observer
 */

import { fileURLToPath } from "node:url";
import path from "node:path";
import { createBrowserDaemon } from "./lib/browser-daemon.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createBrowserPlugin(options = {}) {
  const {
    pluginId = "browser",
    pluginName = "Browser",
    description = "Playwright browser automation for workers."
  } = options;

  let daemon = null;

  function getDaemon() {
    if (!daemon) daemon = createBrowserDaemon();
    return daemon;
  }

  async function handleToolCall(payload = {}) {
    const name = String(payload?.name || "").trim();
    const args = payload?.args && typeof payload.args === "object" ? payload.args : {};

    const BROWSER_TOOLS = new Set([
      "browser_navigate", "browser_screenshot", "browser_click", "browser_fill",
      "browser_get_text", "browser_get_html", "browser_get_links", "browser_get_forms",
      "browser_evaluate_js", "browser_scroll", "browser_hover", "browser_type",
      "browser_select", "browser_wait_for", "browser_go_back", "browser_go_forward",
      "browser_reload", "browser_get_cookies", "browser_get_metrics",
      "browser_export_pdf", "browser_current_url", "browser_shutdown",
      "browser_key_press", "browser_get_console_errors", "browser_get_accessibility"
    ]);

    if (!BROWSER_TOOLS.has(name)) return payload;

    const d = getDaemon();

    try {
      let result;

      if (name === "browser_navigate") {
        const url = String(args.url || "").trim();
        if (!url) throw new Error("url is required");
        result = await d.navigate(url, {
          waitUntil: args.waitUntil || "domcontentloaded",
          timeoutMs: Number(args.timeoutMs || 30000)
        });

      } else if (name === "browser_screenshot") {
        const base64 = await d.screenshot({
          fullPage: args.fullPage === true,
          selector: String(args.selector || "").trim()
        });
        result = { base64, format: "png", length: base64.length };

      } else if (name === "browser_click") {
        const selector = String(args.selector || "").trim();
        if (!selector) throw new Error("selector is required");
        result = await d.click(selector, { timeoutMs: Number(args.timeoutMs || 10000) });

      } else if (name === "browser_fill") {
        const selector = String(args.selector || "").trim();
        const value = String(args.value ?? "");
        if (!selector) throw new Error("selector is required");
        result = await d.fill(selector, value, { timeoutMs: Number(args.timeoutMs || 10000) });

      } else if (name === "browser_get_text") {
        const selector = String(args.selector || "body").trim();
        const text = await d.getText(selector);
        result = { text: text.slice(0, 8000), truncated: text.length > 8000, charCount: text.length };

      } else if (name === "browser_get_html") {
        const selector = String(args.selector || "").trim();
        const html = await d.getHtml(selector);
        result = { html: html.slice(0, 12000), truncated: html.length > 12000, charCount: html.length };

      } else if (name === "browser_get_links") {
        result = { links: await d.getLinks() };

      } else if (name === "browser_get_forms") {
        result = { forms: await d.getForms() };

      } else if (name === "browser_evaluate_js") {
        const expression = String(args.expression || args.js || "").trim();
        if (!expression) throw new Error("expression is required");
        result = await d.evaluateJs(expression);

      } else if (name === "browser_scroll") {
        result = await d.scroll({
          direction: String(args.direction || "down").trim(),
          amount: Number(args.amount || 500)
        });

      } else if (name === "browser_hover") {
        const selector = String(args.selector || "").trim();
        if (!selector) throw new Error("selector is required");
        result = await d.hover(selector);

      } else if (name === "browser_type") {
        const selector = String(args.selector || "").trim();
        const text = String(args.text || "");
        if (!selector) throw new Error("selector is required");
        result = await d.type(selector, text, { delay: Number(args.delay || 50) });

      } else if (name === "browser_select") {
        const selector = String(args.selector || "").trim();
        const value = String(args.value || "").trim();
        if (!selector) throw new Error("selector is required");
        result = await d.selectOption(selector, value);

      } else if (name === "browser_wait_for") {
        const selector = String(args.selector || "").trim();
        if (!selector) throw new Error("selector is required");
        result = await d.waitForSelector(selector, {
          timeoutMs: Number(args.timeoutMs || 10000),
          state: String(args.state || "visible")
        });

      } else if (name === "browser_go_back") {
        result = await d.goBack();

      } else if (name === "browser_go_forward") {
        result = await d.goForward();

      } else if (name === "browser_reload") {
        result = await d.reload();

      } else if (name === "browser_get_cookies") {
        result = { cookies: await d.getCookies() };

      } else if (name === "browser_get_metrics") {
        result = await d.getPageMetrics();

      } else if (name === "browser_export_pdf") {
        const outputPath = String(args.path || args.outputPath || "").trim();
        if (!outputPath) throw new Error("path is required");
        result = await d.exportPdf(outputPath);

      } else if (name === "browser_current_url") {
        result = { url: await d.currentUrl() };

      } else if (name === "browser_shutdown") {
        await d.shutdown();
        daemon = null;
        result = { shutdown: true };

      } else if (name === "browser_key_press") {
        const key = String(args.key || "").trim();
        if (!key) throw new Error("key is required");
        result = await d.keyPress(key, { selector: String(args.selector || "").trim() });

      } else if (name === "browser_get_console_errors") {
        const errors = d.checkConsoleErrors({ clear: args.clear === true });
        result = { errors, count: errors.length };

      } else if (name === "browser_get_accessibility") {
        const snapshot = await d.getAccessibility();
        result = { snapshot };
      }

      return { ...payload, handled: true, result };
    } catch (error) {
      return {
        ...payload,
        handled: true,
        result: {
          error: true,
          message: String(error?.message || error || "browser error"),
          hint: error?.message?.includes("not installed")
            ? "Install Playwright: cd nova-observer && npm install playwright && npx playwright install chromium"
            : undefined
        }
      };
    }
  }

  const TOOL_DEFINITIONS = [
    {
      name: "browser_navigate",
      description: "Navigate the browser to a URL. Returns the final URL, HTTP status, and page title.",
      scopes: ["worker"],
      parameters: { url: "string (required)", waitUntil: "string: domcontentloaded|load|networkidle", timeoutMs: "number" }
    },
    {
      name: "browser_screenshot",
      description: "Take a screenshot of the current page. Returns base64-encoded PNG. Use fullPage:true for full-page capture.",
      scopes: ["worker"],
      parameters: { fullPage: "boolean", selector: "string — capture only a specific element" }
    },
    {
      name: "browser_click",
      description: "Click an element by CSS selector or text locator.",
      scopes: ["worker"],
      parameters: { selector: "string (required)", timeoutMs: "number" }
    },
    {
      name: "browser_fill",
      description: "Fill an input or textarea with a value.",
      scopes: ["worker"],
      parameters: { selector: "string (required)", value: "string (required)", timeoutMs: "number" }
    },
    {
      name: "browser_get_text",
      description: "Extract visible text from the page or a specific element. Returns up to 8000 characters.",
      scopes: ["worker"],
      parameters: { selector: "string (default: body)" }
    },
    {
      name: "browser_get_html",
      description: "Get the HTML source of the page or a specific element. Returns up to 12000 characters.",
      scopes: ["worker"],
      parameters: { selector: "string (empty for full page)" }
    },
    {
      name: "browser_get_links",
      description: "Extract all hyperlinks from the current page. Returns up to 200 links with text and href.",
      scopes: ["worker"],
      parameters: {}
    },
    {
      name: "browser_get_forms",
      description: "List all forms on the page with their fields, actions, and methods.",
      scopes: ["worker"],
      parameters: {}
    },
    {
      name: "browser_evaluate_js",
      description: "Execute JavaScript in the browser page context and return the result.",
      scopes: ["worker"],
      parameters: { expression: "string (required) — JS expression to evaluate" }
    },
    {
      name: "browser_scroll",
      description: "Scroll the page in a direction.",
      scopes: ["worker"],
      parameters: { direction: "string: up|down|left|right", amount: "number (pixels, default 500)" }
    },
    {
      name: "browser_hover",
      description: "Hover over an element (triggers :hover styles, tooltips).",
      scopes: ["worker"],
      parameters: { selector: "string (required)" }
    },
    {
      name: "browser_type",
      description: "Type text character by character into an element (simulates real keyboard input).",
      scopes: ["worker"],
      parameters: { selector: "string (required)", text: "string (required)", delay: "number (ms between keystrokes, default 50)" }
    },
    {
      name: "browser_select",
      description: "Select an option in a <select> dropdown.",
      scopes: ["worker"],
      parameters: { selector: "string (required)", value: "string (required)" }
    },
    {
      name: "browser_wait_for",
      description: "Wait until a selector appears on the page before continuing.",
      scopes: ["worker"],
      parameters: { selector: "string (required)", state: "string: visible|hidden|attached", timeoutMs: "number" }
    },
    {
      name: "browser_go_back",
      description: "Navigate back in browser history.",
      scopes: ["worker"],
      parameters: {}
    },
    {
      name: "browser_go_forward",
      description: "Navigate forward in browser history.",
      scopes: ["worker"],
      parameters: {}
    },
    {
      name: "browser_reload",
      description: "Reload the current page.",
      scopes: ["worker"],
      parameters: {}
    },
    {
      name: "browser_get_cookies",
      description: "Get all cookies for the current page context.",
      scopes: ["worker"],
      parameters: {}
    },
    {
      name: "browser_get_metrics",
      description: "Get page metrics: DOM node count, script count, image count, link count, scroll height, title, URL.",
      scopes: ["worker"],
      parameters: {}
    },
    {
      name: "browser_export_pdf",
      description: "Export the current page as a PDF file.",
      scopes: ["worker"],
      parameters: { path: "string (required) — output path for the PDF file" }
    },
    {
      name: "browser_current_url",
      description: "Get the current page URL.",
      scopes: ["worker"],
      parameters: {}
    },
    {
      name: "browser_shutdown",
      description: "Shut down the browser daemon to free resources. It will restart on the next browser tool call.",
      scopes: ["worker"],
      parameters: {}
    },
    {
      name: "browser_key_press",
      description: "Press a keyboard key, optionally focused on an element. Supports Playwright key names: Enter, Tab, Escape, ArrowDown, Control+A, etc.",
      scopes: ["worker"],
      parameters: { key: "string (required) — Playwright key name e.g. Enter, Tab, Escape, ArrowDown, Control+C", selector: "string — focus this element before pressing (optional)" }
    },
    {
      name: "browser_get_console_errors",
      description: "Return JavaScript console errors captured since the browser was last started. Pass clear:true to flush the buffer after reading.",
      scopes: ["worker"],
      parameters: { clear: "boolean — flush the error buffer after returning (default false)" }
    },
    {
      name: "browser_get_accessibility",
      description: "Return the ARIA accessibility tree snapshot of the current page. Useful for understanding page structure without parsing raw HTML.",
      scopes: ["worker"],
      parameters: {}
    }
  ];

  return {
    id: pluginId,
    name: pluginName,
    version: "1.0.0",
    description,
    manifest: {
      schemaVersion: 1,
      permissions: {
        routes: true,
        uiPanels: true,
        data: false,
        tools: TOOL_DEFINITIONS.map((t) => t.name),
        capabilities: ["browser.daemon"],
        hooks: ["intake:tool-call"],
        runtimeContext: []
      },
      dependencies: {
        requiredCapabilities: [],
        optionalCapabilities: []
      },
      security: { isolation: "inprocess" }
    },

    async init(api) {
      // Register all browser tools
      if (typeof api.registerTool === "function") {
        for (const tool of TOOL_DEFINITIONS) {
          api.registerTool(tool);
        }
      }

      // Expose the daemon as a capability so QA plugin can reuse it
      if (typeof api.provideCapability === "function") {
        api.provideCapability("browser.daemon", () => getDaemon(), { priority: 10 });
      }

      if (typeof api.addHook !== "function") return;

      // Handle all browser tool calls
      api.addHook("intake:tool-call", handleToolCall);
    },

    async registerRoutes({ app, api }) {
      if (!app || typeof api?.canRegisterRoutes !== "function" || !api.canRegisterRoutes()) return;

      // Status endpoint
      app.get("/api/plugin/browser/status", async (_req, res) => {
        res.json({
          ok: true,
          active: daemon?.isActive ?? false,
          lastUsedAt: daemon?.lastUsedAt ?? 0
        });
      });

      // Manual shutdown
      app.post("/api/plugin/browser/shutdown", async (_req, res) => {
        if (daemon) {
          await daemon.shutdown();
          daemon = null;
        }
        res.json({ ok: true, shutdown: true });
      });
    }
  };
}
