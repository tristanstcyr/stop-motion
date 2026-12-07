import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function start(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'New Movie' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Capture', exact: true })).toBeEnabled();
}

test('shoots, moves through the responsive editor, and round trips a project', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 830 });
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(request.url());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'My Movies' })).toBeVisible();
  expect(scripts.join(' ')).not.toMatch(/editor|encode/);
  await page.getByRole('button', { name: 'New Movie' }).click();
  await page.getByRole('radio', { name: 'Square 1:1' }).check();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const capture = page.getByRole('button', { name: 'Capture', exact: true });
  await capture.click();
  await expect(page.getByRole('button', { name: 'Frame 1', exact: true })).toBeVisible();
  await expect(capture).toBeEnabled();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Frame 2', exact: true })).toBeVisible();
  await expect(page.getByRole('slider')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ghost' }).click();
  await expect(page.getByRole('slider')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Show previous frame' }).uncheck();
  await expect(page.getByRole('slider')).toBeDisabled();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Frame 1', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Resume Camera' })).toBeEnabled();
  await page.getByRole('button', { name: 'Delete Frame' }).click();
  await expect(page.getByRole('button', { name: 'Frame 2', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Frame 2', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Project settings' }).click();
  await page.getByLabel('Movie name').fill('Moon Mission');
  await page.getByLabel('Frames per second').selectOption('12');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByRole('heading', { name: 'Moon Mission' })).toBeVisible();
  await page.getByRole('button', { name: 'My Movies' }).click();
  await page.reload();
  await page.getByRole('button', { name: /Moon Mission/ }).click();
  await expect(page.getByRole('button', { name: 'Resume Camera' })).toBeVisible();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: /Save Project File/ }).click();
  const save = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download Project File' }).click();
  const download = await save;
  await page.getByRole('button', { name: 'My Movies' }).click();
  const fileInput = page.locator('input[type=file]');
  await expect(fileInput).toBeEnabled();
  await fileInput.setInputFiles(await download.path());
  await expect(page.getByRole('heading', { name: 'Moon Mission' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Frame 2', exact: true })).toBeVisible();
  expect(scripts.join(' ')).not.toMatch(/encode-/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('handles denied camera access without saving an empty movie', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('Denied', 'NotAllowedError'));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'New Movie' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Camera access is off');
  await page.getByRole('button', { name: 'My Movies' }).click();
  await expect(page.getByText('Make your first movie')).toBeVisible();
});
test('does not claim success after an aborted storage transaction', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called below with the original receiver
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (names, mode, options) {
      const tx = transaction.call(this, names, mode, options);
      if (mode === 'readwrite') queueMicrotask(() => tx.abort());
      return tx;
    };
  });
  await page.getByRole('button', { name: 'Capture', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Could not save the change');
  await expect(page.getByRole('button', { name: 'Frame 1', exact: true })).toHaveCount(0);
});
test('writes a playable MP4 with the correct size, timing and frame order', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => {
      const source = document.createElement('canvas');
      source.width = 320;
      source.height = 180;
      const context = source.getContext('2d');
      if (!context) throw new Error('No test canvas');
      const fill = (color: string) => {
        context.fillStyle = color;
        context.fillRect(0, 0, source.width, source.height);
      };
      const stream = source.captureStream(24);
      const track = stream.getVideoTracks()[0];
      let color = 'red';
      const paint = () => {
        if (track.readyState !== 'live') return;
        fill(color);
        requestAnimationFrame(paint);
      };
      paint();
      document.addEventListener(
        'next-test-frame',
        () => {
          color = 'blue';
        },
        { once: true },
      );
      return Promise.resolve(stream);
    };
  });
  await start(page);
  const supported = await page.evaluate(async () => {
    if (!window.VideoEncoder) return false;
    const result = await VideoEncoder.isConfigSupported({
      codec: 'avc1.42001f',
      width: 1280,
      height: 720,
      bitrate: 3000000,
      framerate: 8,
    });
    return !!result.supported;
  });
  test.skip(!supported, 'The test browser has no AVC encoder.');
  const capture = page.getByRole('button', { name: 'Capture', exact: true });
  const liveColor = () =>
    page.locator('video').evaluate((video) => {
      const ctx = document.createElement('canvas').getContext('2d');
      if (!ctx || !(video instanceof HTMLVideoElement) || !video.videoWidth) return 'unavailable';
      ctx.drawImage(video, 0, 0, 1, 1);
      const [r, , b] = ctx.getImageData(0, 0, 1, 1).data;
      return r > 120 ? 'red' : b > 120 ? 'blue' : 'unavailable';
    });
  await expect.poll(liveColor).toBe('red');
  await capture.click();
  await expect(page.getByRole('button', { name: 'Frame 1', exact: true })).toBeVisible();
  await page.evaluate(() => document.dispatchEvent(new Event('next-test-frame')));
  await expect.poll(liveColor).toBe('blue');
  await capture.click();
  await expect(page.getByRole('button', { name: 'Frame 2', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: /Save Video/ }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download Video' }).click();
  const mp4 = await readFile(await (await download).path());
  expect(mp4.subarray(4, 8).toString()).toBe('ftyp');
  const video = await page.evaluate(async () => {
    const url = document.querySelector<HTMLAnchorElement>('a[download$=".mp4"]')?.href;
    const element = document.createElement('video');
    element.src = url ?? '';
    await new Promise<void>((resolve, reject) => {
      element.onloadeddata = () => resolve();
      element.onerror = () => reject(new Error('Could not decode exported video'));
    });
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No test canvas');
    const sample = () => {
      ctx.drawImage(element, 0, 0, 1, 1);
      const [r, , b] = ctx.getImageData(0, 0, 1, 1).data;
      return r > 120 ? 'red' : b > 120 ? 'blue' : [r, b].join(',');
    };
    const seek = (time: number) =>
      new Promise<void>((resolve) => {
        element.onseeked = () => resolve();
        element.currentTime = time;
      });
    await seek(0.04);
    const first = sample();
    await seek(0.18);
    const second = sample();
    return {
      width: element.videoWidth,
      height: element.videoHeight,
      duration: element.duration,
      colors: [first, second],
    };
  });
  expect(video.width).toBe(1280);
  expect(video.height).toBe(720);
  expect(video.duration).toBeCloseTo(0.25, 2);
  expect(video.colors).toEqual(['red', 'blue']);
});

test('offers project-file export if the browser cannot encode MP4', async ({ page }) => {
  await page.addInitScript(() => {
    if (window.VideoEncoder)
      VideoEncoder.isConfigSupported = () => Promise.resolve({ supported: false });
  });
  await start(page);
  await page.getByRole('button', { name: 'Capture', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Frame 1', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: /Save Video/ }).click();
  await expect(page.getByRole('alert')).toContainText('Save a Project File');
  await expect(page.getByRole('button', { name: /Save Project File/ })).toBeEnabled();
});
