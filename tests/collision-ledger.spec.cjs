const { test, expect } = require('@playwright/test');

const FILE = 'index-all.html';

async function startRun(page, map) {
  await page.goto(`/${FILE}?test=1`);
  await page.waitForFunction(() => !!window.__svTest);
  await page.evaluate(() => {
    const k = 'sombras-meta-TEST', m = JSON.parse(localStorage.getItem(k) || 'null') || {};
    m.chars = m.chars || {};
    for (const id of window.__svTest.charIds) m.chars[id] = 1;
    localStorage.setItem(k, JSON.stringify(m));
  });
  await page.reload();
  await page.waitForFunction(() => !!window.__svTest);
  await page.locator('#coverPlay').click();
  await expect(page.locator('#mapOverlay')).toBeVisible();
  const mapIndex = await page.evaluate(id => window.__svTest.mapIds.indexOf(id), map);
  await page.locator('#mapCards .mrow').nth(mapIndex).click();
  await page.locator('#diffRow [data-d="normal"]').click();
  await page.locator('#mapNextBtn').click();
  await expect(page.locator('#charOverlay')).toBeVisible();
  await page.locator('#charCards .crow').first().click();
  await page.locator('#startCharBtn').click();
  await page.waitForFunction(() => window.__svTest.state === 'playing');
}

test('el jugador, el caminante y el disparo no atraviesan un sólido', async ({ page }) => {
  await startRun(page, 'frondoso');
  const result = await page.evaluate(() => {
    const T = window.__svTest;
    T.killAll();
    const block = T.findBlock(640);
    if (!block) return { error: 'no hay sólido cerca' };
    const player = T.placeOn(block.x, block.y);
    const born = T.spawnWalker(block.x, block.y);
    const walked = T.walkInto(born.id, block.x, block.y);
    const shot = T.shotAt(block.x, block.y);
    return { player, born, walked, shot };
  });
  expect(result.error, result.error).toBeUndefined();
  expect(result.player.inside).toBe(false);
  expect(result.born.mode).toBe('walk');
  expect(result.born.inside).toBe(false);
  expect(result.walked.inside).toBe(false);
  expect(result.walked.dist).toBeGreaterThan(3);
  expect(result.shot.stopped).toBe(true);
  expect(result.shot.left).toBe(0);
});

test('la pausa muestra la reliquia y el escudo del mercader', async ({ page }) => {
  await startRun(page, 'bosque');
  const bought = await page.evaluate(() => {
    const T = window.__svTest;
    const relics = T.grantRelic('colmillo');
    const shop = T.buyShop('escudo');
    const text = T.pauseText();
    return { relics, shop, text };
  });
  expect(bought.relics).toContain('colmillo');
  expect(bought.shop.shield).toBeGreaterThan(0);
  expect(bought.shop.log).toEqual(expect.arrayContaining(['relic:colmillo', 'shop:escudo']));
  expect(bought.text.toLowerCase()).toContain('colmillo');
  expect(bought.text.toLowerCase()).toContain('escudo');
});
