const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('requestfailed', (req) => {
    consoleErrors.push(`REQUEST FAILED: ${req.url()} - ${req.failure()?.errorText}`);
  });

  await page.goto('http://localhost:5174/welcome', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  // Check horizontal overflow
  const scrollInfo = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));

  await page.screenshot({ path: 'C:\\Users\\Dell\\AppData\\Local\\Temp\\claude\\c--Users-Dell-Desktop-eduranceai-tsa\\a4ece5c5-b4d5-478b-97ce-33aa3788540d\\scratchpad\\top.png', fullPage: true });

  // Find "How it works" heading and scroll to it
  const howItWorksLoc = page.locator('text=How it works').first();
  const count = await howItWorksLoc.count();
  if (count > 0) {
    await howItWorksLoc.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
  }
  await page.screenshot({ path: 'C:\\Users\\Dell\\AppData\\Local\\Temp\\claude\\c--Users-Dell-Desktop-eduranceai-tsa\\a4ece5c5-b4d5-478b-97ce-33aa3788540d\\scratchpad\\howitworks.png' });

  // Check broken images
  const brokenImages = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('img'));
    return imgs.filter(img => !img.complete || img.naturalWidth === 0).map(img => img.src);
  });

  console.log('SCROLL_INFO', JSON.stringify(scrollInfo));
  console.log('CONSOLE_ERRORS', JSON.stringify(consoleErrors));
  console.log('PAGE_ERRORS', JSON.stringify(pageErrors));
  console.log('BROKEN_IMAGES', JSON.stringify(brokenImages));

  await browser.close();
})();
