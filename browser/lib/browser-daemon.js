/**
 * Browser daemon — manages a persistent Playwright Chromium process.
 * Uses a long-lived browser page to avoid the 3-5s cold-start penalty per command.
 * All communication is in-process via the Playwright API (no HTTP server needed).
 */

let playwrightModule = null;

async function loadPlaywright() {
  if (playwrightModule) return playwrightModule;
  try {
    playwrightModule = await import("playwright");
    return playwrightModule;
  } catch {
    try {
      playwrightModule = await import("playwright-core");
      return playwrightModule;
    } catch {
      return null;
    }
  }
}

const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

export function createBrowserDaemon() {
  let browser = null;
  let context = null;
  let page = null;
  let idleTimer = null;
  let lastUsedAt = 0;
  const consoleErrors = [];

  function resetIdleTimer() {
    if (idleTimer) clearTimeout(idleTimer);
    lastUsedAt = Date.now();
    idleTimer = setTimeout(async () => {
      await shutdown();
    }, IDLE_TIMEOUT_MS);
  }

  async function ensureBrowser() {
    const pw = await loadPlaywright();
    if (!pw) {
      throw new Error("Playwright is not installed. Run: npm install playwright && npx playwright install chromium");
    }
    if (!browser) {
      browser = await pw.chromium.launch({ headless: true });
      context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        userAgent: "Mozilla/5.0 (compatible; OpenClawBrowser/1.0)"
      });
      page = await context.newPage();
      page.on("console", (msg) => {
        if (msg.type() === "error") {
          consoleErrors.push({ text: msg.text(), time: Date.now() });
          if (consoleErrors.length > 200) consoleErrors.shift();
        }
      });
    }
    resetIdleTimer();
    return page;
  }

  async function shutdown() {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    try { if (page) await page.close(); } catch {}
    try { if (context) await context.close(); } catch {}
    try { if (browser) await browser.close(); } catch {}
    page = null;
    context = null;
    browser = null;
  }

  async function navigate(url, { waitUntil = "domcontentloaded", timeoutMs = 30000 } = {}) {
    const p = await ensureBrowser();
    const response = await p.goto(url, { waitUntil, timeout: timeoutMs });
    return {
      url: p.url(),
      status: response?.status() ?? null,
      title: await p.title()
    };
  }

  async function screenshot({ fullPage = false, selector = "" } = {}) {
    const p = await ensureBrowser();
    let buffer;
    if (selector) {
      const el = await p.$(selector);
      if (!el) throw new Error(`Element not found: ${selector}`);
      buffer = await el.screenshot();
    } else {
      buffer = await p.screenshot({ fullPage });
    }
    return buffer.toString("base64");
  }

  async function click(selector, { timeoutMs = 10000 } = {}) {
    const p = await ensureBrowser();
    await p.click(selector, { timeout: timeoutMs });
    return { clicked: selector, url: p.url() };
  }

  async function fill(selector, value, { timeoutMs = 10000 } = {}) {
    const p = await ensureBrowser();
    await p.fill(selector, value, { timeout: timeoutMs });
    return { filled: selector };
  }

  async function selectOption(selector, value) {
    const p = await ensureBrowser();
    await p.selectOption(selector, value);
    return { selected: selector, value };
  }

  async function getText(selector = "body") {
    const p = await ensureBrowser();
    if (selector === "body" || !selector) {
      return p.evaluate(() => document.body?.innerText ?? "");
    }
    const el = await p.$(selector);
    if (!el) throw new Error(`Element not found: ${selector}`);
    return el.innerText();
  }

  async function getHtml(selector = "") {
    const p = await ensureBrowser();
    if (!selector) {
      return p.content();
    }
    const el = await p.$(selector);
    if (!el) throw new Error(`Element not found: ${selector}`);
    return el.innerHTML();
  }

  async function getLinks() {
    const p = await ensureBrowser();
    return p.evaluate(() =>
      Array.from(document.querySelectorAll("a[href]")).map((a) => ({
        text: a.innerText?.trim() ?? "",
        href: a.href,
        rel: a.rel ?? ""
      })).slice(0, 200)
    );
  }

  async function getForms() {
    const p = await ensureBrowser();
    return p.evaluate(() =>
      Array.from(document.querySelectorAll("form")).map((form, i) => ({
        index: i,
        action: form.action,
        method: form.method,
        fields: Array.from(form.elements).map((el) => ({
          name: el.name,
          type: el.type,
          tagName: el.tagName.toLowerCase(),
          id: el.id,
          placeholder: el.placeholder ?? ""
        })).filter((f) => f.name || f.id)
      }))
    );
  }

  async function evaluateJs(expression) {
    const p = await ensureBrowser();
    // Wrap in async IIFE so statement-style code (let x = 1; return x) works
    const result = await p.evaluate(`(async () => { ${expression} })()`);
    return { result };
  }

  async function getAccessibility() {
    const p = await ensureBrowser();
    const snapshot = await p.accessibility.snapshot();
    return snapshot;
  }

  async function scroll({ direction = "down", amount = 500 } = {}) {
    const p = await ensureBrowser();
    await p.evaluate(({ direction, amount }) => {
      if (direction === "down") window.scrollBy(0, amount);
      else if (direction === "up") window.scrollBy(0, -amount);
      else if (direction === "right") window.scrollBy(amount, 0);
      else if (direction === "left") window.scrollBy(-amount, 0);
    }, { direction, amount });
    return { scrolled: direction, amount };
  }

  async function exportPdf(outputPath) {
    const p = await ensureBrowser();
    const pdfBuffer = await p.pdf({ path: outputPath, format: "A4" });
    return {
      path: outputPath,
      sizeBytes: pdfBuffer.length
    };
  }

  async function getCookies() {
    const p = await ensureBrowser();
    const cookies = await context.cookies();
    return cookies.map((c) => ({ name: c.name, domain: c.domain, path: c.path, secure: c.secure }));
  }

  async function currentUrl() {
    const p = await ensureBrowser();
    return p.url();
  }

  async function goBack() {
    const p = await ensureBrowser();
    await p.goBack();
    return { url: p.url() };
  }

  async function goForward() {
    const p = await ensureBrowser();
    await p.goForward();
    return { url: p.url() };
  }

  async function reload() {
    const p = await ensureBrowser();
    await p.reload();
    return { url: p.url() };
  }

  async function waitForSelector(selector, { timeoutMs = 10000, state = "visible" } = {}) {
    const p = await ensureBrowser();
    await p.waitForSelector(selector, { timeout: timeoutMs, state });
    return { ready: selector };
  }

  async function hover(selector) {
    const p = await ensureBrowser();
    await p.hover(selector);
    return { hovered: selector };
  }

  async function type(selector, text, { delay = 50 } = {}) {
    const p = await ensureBrowser();
    await p.type(selector, text, { delay });
    return { typed: text.length + " chars into " + selector };
  }

  function checkConsoleErrors({ clear = false } = {}) {
    const snapshot = consoleErrors.slice();
    if (clear) consoleErrors.length = 0;
    return snapshot;
  }

  async function keyPress(key, { selector = "" } = {}) {
    const p = await ensureBrowser();
    if (selector) {
      await p.locator(selector).press(key);
    } else {
      await p.keyboard.press(key);
    }
    return { pressed: key };
  }

  async function getPageMetrics() {
    const p = await ensureBrowser();
    return p.evaluate(() => ({
      domNodes: document.querySelectorAll("*").length,
      scripts: document.querySelectorAll("script").length,
      images: document.querySelectorAll("img").length,
      links: document.querySelectorAll("a").length,
      forms: document.querySelectorAll("form").length,
      inputs: document.querySelectorAll("input, textarea, select").length,
      scrollHeight: document.documentElement.scrollHeight,
      title: document.title,
      url: window.location.href
    }));
  }

  return {
    navigate,
    screenshot,
    click,
    fill,
    selectOption,
    getText,
    getHtml,
    getLinks,
    getForms,
    evaluateJs,
    getAccessibility,
    scroll,
    exportPdf,
    getCookies,
    currentUrl,
    goBack,
    goForward,
    reload,
    waitForSelector,
    hover,
    type,
    keyPress,
    checkConsoleErrors,
    getPageMetrics,
    shutdown,
    get isActive() { return browser !== null; },
    get lastUsedAt() { return lastUsedAt; }
  };
}
