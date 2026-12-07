import { expect, test } from '@playwright/test';

function parseCurrency(text: string): number {
  const cleaned = text.replace(/[^0-9.-]/g, '');
  return Number.parseFloat(cleaned);
}

test.describe('AI Business Tycoon 3D — Full E2E Gameplay', () => {
  test('renders 3D scene cleanly and completes core gameplay, fake email, upgrades, investments, AI automation, and leaderboard flow', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const unexpectedConsoleErrors: string[] = [];
    let allowExpectedAiHttpError = false;

    const uniqueHandle = `E2E_${Date.now().toString().slice(-6)}`;

    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (
          allowExpectedAiHttpError &&
          text.includes('Failed to load resource') &&
          (text.includes('400') || text.includes('401'))
        ) {
          return;
        }
        unexpectedConsoleErrors.push(text);
      }
    });

    await page.goto('/');

    // 1. Start modal: verify selectable business types & $1,000 start, switch selection, then launch Software Company
    const modal = page.getByTestId('business-selector-modal');
    await expect(modal).toBeVisible();

    for (const bizId of [
      'software',
      'finance',
      'investments',
      'bank',
      'college',
      'ai_lab',
      'custom',
    ]) {
      await expect(page.getByTestId(`business-card-${bizId}`)).toBeVisible();
    }

    // Switch business type to college, then back to software
    await page.getByTestId('business-card-college').click();
    await expect(page.getByTestId('start-business-btn')).toContainText(
      'College / University ($1,000)'
    );
    await page.getByTestId('business-card-software').click();
    await expect(page.getByTestId('start-business-btn')).toContainText(
      'Software Company ($1,000)'
    );

    await page.getByTestId('handle-input').fill(uniqueHandle);
    await page.getByTestId('business-name-input').fill('OrbitStack AI');
    await page.getByTestId('start-business-btn').click();

    await expect(modal).toBeHidden();

    // 2. Verify 3D scene & WebGL canvas (or clean schematic fallback) render with zero runtime errors
    const sceneContainer = page.getByTestId('business-scene-3d');
    await expect(sceneContainer).toBeVisible();

    const canvas = page.getByTestId('three-canvas');
    const fallback = page.getByTestId('scene-fallback');
    if (await canvas.isVisible()) {
      const box = await canvas.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThan(200);
      expect(box!.height).toBeGreaterThan(200);
    } else {
      await expect(fallback).toBeVisible();
    }

    // 3. Verify $1,000 starting capital & run a work cycle tick
    const cashEl = page.getByTestId('hud-cash');
    const netWorthEl = page.getByTestId('hud-net-worth');
    await expect(cashEl).toContainText('1,000');
    await expect(netWorthEl).toContainText('1,000');

    const startCash = parseCurrency(await cashEl.innerText());
    const [tickRes] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/game/') && r.request().method() === 'PATCH'
      ),
      page.getByTestId('run-tick-btn').click(),
    ]);
    expect(tickRes.status()).toBe(200);
    await expect
      .poll(async () => parseCurrency(await cashEl.innerText()))
      .toBeGreaterThan(startCash);

    // 4. Fake Email App: read starter email, act on it, compose & receive reply
    await page.getByTestId('nav-email').click();
    const emailDrawer = page.getByTestId('email-drawer');
    await expect(emailDrawer).toBeVisible();

    const emailItems = page.locator('[data-testid^="email-list-item-"]');
    await expect(emailItems.first()).toBeVisible();
    const initialEmailCount = await emailItems.count();
    expect(initialEmailCount).toBeGreaterThanOrEqual(3);

    await emailItems.first().click();
    const actionBtns = page.getByTestId('email-action-btn');
    await expect(actionBtns.first()).toBeVisible();
    const [emailActRes] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/emails/') && r.url().endsWith('/act')
      ),
      actionBtns.first().click(),
    ]);
    expect(emailActRes.status()).toBe(200);

    // Compose outbound email -> triggers contextual reply
    await page.getByTestId('email-tab-compose').click();
    await page.getByTestId('compose-to').fill('deals@enterprise-buyer.example');
    await page.getByTestId('compose-subject').fill('Enterprise Pilot Proposal');
    await page
      .getByTestId('compose-body')
      .fill('Would love to launch a 100-seat pilot this month.');
    const [sendEmailRes] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().endsWith('/api/emails') && r.request().method() === 'POST'
      ),
      page.getByTestId('send-email-btn').click(),
    ]);
    expect(sendEmailRes.status()).toBe(201);

    await page.getByTestId('email-tab-inbox').click();
    await expect
      .poll(async () => page.locator('[data-testid^="email-list-item-"]').count())
      .toBeGreaterThan(initialEmailCount);

    // 5. Business Upgrades: purchase Talent tier 1
    await page.getByTestId('nav-upgrades').click();
    const cashBeforeUpgrade = parseCurrency(await cashEl.innerText());
    const [upgradeRes] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/game/') && r.request().method() === 'PATCH'
      ),
      page.getByTestId('upgrade-btn-talent').click(),
    ]);
    expect(upgradeRes.status()).toBe(200);
    await expect
      .poll(async () => parseCurrency(await cashEl.innerText()))
      .toBeLessThan(cashBeforeUpgrade);

    // 6. Financial Investments: buy 1 share of index_etf then sell 1 share
    await page.getByTestId('nav-investments').click();
    const cashBeforeBuy = parseCurrency(await cashEl.innerText());
    const [buyRes] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/game/') && r.request().method() === 'PATCH'
      ),
      page.getByTestId('buy-1-index_etf').click(),
    ]);
    expect(buyRes.status()).toBe(200);
    await expect
      .poll(async () => parseCurrency(await cashEl.innerText()))
      .toBeLessThan(cashBeforeBuy);

    const cashAfterBuy = parseCurrency(await cashEl.innerText());
    const [sellRes] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/game/') && r.request().method() === 'PATCH'
      ),
      page.getByTestId('sell-1-index_etf').click(),
    ]);
    expect(sellRes.status()).toBe(200);
    await expect
      .poll(async () => parseCurrency(await cashEl.innerText()))
      .toBeGreaterThan(cashAfterBuy);

    // 7. AI Automation Console: graceful missing key -> graceful invalid key -> fallback succeeds
    await page.getByTestId('nav-automation').click();
    allowExpectedAiHttpError = true;

    // Ensure key input is empty and run AI -> expect graceful 400 error banner
    await page.getByTestId('ai-key-input').fill('');
    const [noKeyRes] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/ai/automate') && r.request().method() === 'POST'
      ),
      page.getByTestId('ai-run-btn').click(),
    ]);
    expect(noKeyRes.status()).toBe(400);
    const aiErrorBanner = page.getByTestId('ai-error-banner');
    await expect(aiErrorBanner).toBeVisible();

    // Enter invalid key -> expect graceful 401 invalid key error banner
    await page.getByTestId('ai-key-input').fill('sk-invalid-test-key');
    const [invalidKeyRes] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/ai/automate') && r.request().method() === 'POST'
      ),
      page.getByTestId('ai-run-btn').click(),
    ]);
    expect(invalidKeyRes.status()).toBe(401);
    await expect(aiErrorBanner).toBeVisible();
    await expect(aiErrorBanner).toContainText(/rejected|invalid/i);

    allowExpectedAiHttpError = false;

    // Clear invalid key, then run deterministic fallback engine -> updates ai-log-list
    await page.getByTestId('ai-clear-key-btn').click();
    const [fallbackRes] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/ai/automate') && r.request().method() === 'POST'
      ),
      page.getByTestId('ai-fallback-btn').click(),
    ]);
    expect(fallbackRes.status()).toBe(200);
    const aiLogList = page.getByTestId('ai-log-list');
    await expect(aiLogList).toBeVisible();
    await expect(aiLogList).toContainText('Rule Engine');

    // 8. Leaderboard: submit score and verify #1 Champion row & submitted handle appear
    await page.getByTestId('nav-leaderboard').click();
    const lbHandleInput = page.getByTestId('leaderboard-handle-input');
    await lbHandleInput.fill(uniqueHandle);
    await page.getByTestId('leaderboard-submit-btn').click();

    await expect(page.getByTestId('leaderboard-row-rank-1')).toBeVisible();
    await expect(page.getByTestId('leaderboard-table')).toContainText(uniqueHandle);

    expect(pageErrors).toEqual([]);
    expect(unexpectedConsoleErrors).toEqual([]);
  });
});
