import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function start(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'New Movie' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Capture', exact: true })).toBeEnabled();
}

async function supportsAvc(page: Page) {
  return page.evaluate(async () => {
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
  const supported = await supportsAvc(page);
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
  // Decode frames in presentation order; seeking a paused, detached video can
  // return an unpainted frame, even when the underlying MP4 has the right pixels.
  const decoder = '/__test/mediabunny.mjs';
  await page.route('**' + decoder, (route) =>
    route.fulfill({
      path: 'node_modules/mediabunny/dist/bundles/mediabunny.mjs',
      contentType: 'text/javascript',
    }),
  );
  const video = await page.evaluate(async (modulePath) => {
    const { Input, BlobSource, MP4, VideoSampleSink } = (await import(
      modulePath
    )) as typeof import('mediabunny');
    const url = document.querySelector<HTMLAnchorElement>('a[download$=".mp4"]')?.href;
    if (!url) throw new Error('No video URL');
    const input = new Input({
      formats: [MP4],
      source: new BlobSource(await (await fetch(url)).blob()),
    });
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('No video track');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No test canvas');
    const colors: string[] = [];
    for await (const sample of new VideoSampleSink(track).samples()) {
      try {
        sample.draw(ctx, 0, 0, 1, 1);
        const [r, , b] = ctx.getImageData(0, 0, 1, 1).data;
        colors.push(r > 120 ? 'red' : b > 120 ? 'blue' : [r, b].join(','));
      } finally {
        sample.close();
      }
    }
    return {
      width: await track.getDisplayWidth(),
      height: await track.getDisplayHeight(),
      duration: await input.computeDuration(),
      audio: (await input.getAudioTracks()).length,
      colors,
    };
  }, decoder);
  expect(video.width).toBe(1280);
  expect(video.height).toBe(720);
  expect(video.duration).toBeCloseTo(0.25, 2);
  expect(video.audio).toBe(0);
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
  await expect(page.getByRole('alert')).toContainText('Save a project file');
  await expect(page.getByRole('button', { name: /Save Project File/ })).toBeEnabled();
});

test('exports from a fixed toolbar dropdown and keeps the previous file after an edit', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await start(page);
  const shutter = page.getByRole('button', { name: 'Capture', exact: true });
  await shutter.click();
  await expect(page.getByRole('button', { name: 'Frame 1', exact: true })).toBeVisible();
  const preview = page.getByLabel('Movie preview', { exact: true });
  const position = await preview.boundingBox();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  expect(await preview.boundingBox()).toEqual(position);
  await page.getByRole('button', { name: /Save Project File/ }).click();
  const oldLink = page.getByRole('link', { name: 'Download Project File' });
  await expect(oldLink).toBeVisible();
  const oldUrl = await oldLink.getAttribute('href');
  expect(await preview.boundingBox()).toEqual(position);
  await page.keyboard.press('Escape');
  await expect(oldLink).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Exports', exact: true })).toBeFocused();
  await shutter.click();
  await expect(page.getByRole('button', { name: 'Frame 2', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Exports', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Previous export' })).toBeVisible();
  await expect(oldLink).toHaveAttribute('href', oldUrl ?? '');
  await page.getByRole('button', { name: 'New Export…', exact: true }).click();
  await expect(page.getByRole('button', { name: /Save Video/ })).toBeVisible();
  await page.getByRole('button', { name: /Save Project File/ }).click();
  await expect(page.getByRole('heading', { name: 'Project file ready' })).toBeVisible();
  expect(await oldLink.getAttribute('href')).not.toEqual(oldUrl);
  expect(await preview.boundingBox()).toEqual(position);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('closing export progress keeps it running; cancelling keeps frames and the last download', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const decode = window.createImageBitmap.bind(window);
    let calls = 0;
    Object.defineProperty(window, 'createImageBitmap', {
      value: async (blob: Blob) => {
        if (++calls === 2) {
          document.documentElement.dataset.decodePaused = 'true';
          await new Promise<void>((resolve) =>
            document.addEventListener('resume-test-decode', () => resolve(), { once: true }),
          );
        }
        return decode(blob);
      },
    });
  });
  await start(page);
  test.skip(!(await supportsAvc(page)), 'The test browser has no AVC encoder.');
  const shutter = page.getByRole('button', { name: 'Capture', exact: true });
  await shutter.click();
  await expect(page.getByRole('button', { name: 'Frame 1', exact: true })).toBeVisible();
  await shutter.click();
  await expect(page.getByRole('button', { name: 'Frame 2', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: /Save Project File/ }).click();
  const file = page.getByRole('link', { name: 'Download Project File' });
  await expect(file).toBeVisible();
  const fileUrl = await file.getAttribute('href');
  await page.getByRole('button', { name: 'New Export…', exact: true }).click();
  await page.getByRole('button', { name: /Save Video/ }).click();
  const progress = page.getByRole('progressbar', { name: 'Export progress' });
  await expect(progress).toHaveAttribute('value', '50');
  await expect(page.locator('html')).toHaveAttribute('data-decode-paused', 'true');
  await page.keyboard.press('Escape');
  await expect(progress).toHaveCount(0);
  const exports = page.getByRole('button', { name: 'Exports', exact: true });
  await expect(exports.locator('.export-ring')).toBeVisible();
  await exports.click();
  await expect(progress).toHaveAttribute('value', '50');
  await page.getByRole('button', { name: 'Cancel Export' }).click();
  await page.evaluate(() => document.dispatchEvent(new Event('resume-test-decode')));
  await expect(page.getByRole('heading', { name: 'Export cancelled' })).toBeVisible();
  await expect(file).toHaveAttribute('href', fileUrl ?? '');
  await expect(page.getByRole('button', { name: 'Frame 2', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Download Video' })).toHaveCount(0);
});

test('WiggleFrame follows the device and remembers a shared theme override', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page).toHaveTitle('WiggleFrame');
  await expect(page.getByText('WiggleFrame', { exact: true })).toBeVisible();
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(html).toHaveCSS('color-scheme', 'dark');
  await page.getByLabel('App settings', { exact: true }).first().click();
  const appearance = page.getByRole('combobox', { name: 'Appearance', exact: true });
  await expect(appearance).toHaveValue('system');
  await appearance.selectOption('light');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'New Movie' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('button', { name: 'Project settings', exact: true }).click();
  await expect(appearance).toHaveValue('light');
  await appearance.selectOption('dark');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await appearance.selectOption('system');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html).toHaveAttribute('data-theme', 'dark');
});
