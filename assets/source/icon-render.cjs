const { chromium } = require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright');
const BG = `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFD3E6"/><stop offset="1" stop-color="#C7B2FF"/></linearGradient></defs><rect width="100" height="100" fill="url(#bg)"/>`;
const HEART = (fill) => `<path d="M50 63c-1.1 0-2.2-.4-3-1.1C40.7 56.6 34 51 34 44.2 34 39.7 37.5 36 42 36c3 0 5.6 1.6 8 4.4 2.4-2.8 5-4.4 8-4.4 4.5 0 8 3.7 8 8.2 0 6.8-6.7 12.4-13 17.7-.8.7-1.9 1.1-3 1.1z" fill="${fill}"/>`;
// 말풍선 (둥근 사각 + 왼쪽 아래 꼬리)
const BUBBLE = (fill) => `<path d="M30 24h40c7.7 0 14 6.3 14 14v20c0 7.7-6.3 14-14 14H45l-11 9c-1.5 1.2-3.6.1-3.4-1.8l.9-7.4C24.4 70.6 16 64.8 16 58V38c0-7.7 6.3-14 14-14z" fill="${fill}"/>`;
const GRAD = `<defs><linearGradient id="h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF7EB3"/><stop offset="1" stop-color="#9B6BFF"/></linearGradient><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.6" stdDeviation="2" flood-color="#7A4FD6" flood-opacity=".25"/></filter></defs>`;
const SPARK = `<path d="M85 12l1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2 3-1.2z" fill="#fff" opacity=".95"/><path d="M90.5 24l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7z" fill="#fff" opacity=".8"/>`;
const full = `${BG}${GRAD}<g filter="url(#s)">${BUBBLE('#fff')}</g>${HEART('url(#h)')}${SPARK}`;
// 적응형 전경: 안전 영역(가운데 66%) 안에 들어가게 축소
const fg = `${GRAD}<g transform="translate(50 50) scale(.8) translate(-50 -50)"><g filter="url(#s)">${BUBBLE('#fff')}</g>${HEART('url(#h)')}${SPARK}</g>`;
const mono = `<defs><mask id="m"><rect width="100" height="100" fill="#fff"/>${HEART('#000')}</mask></defs><g transform="translate(50 50) scale(.8) translate(-50 -50)" mask="url(#m)">${BUBBLE('#fff')}</g>`;
const jobs = [
  ['icon.png', 1024, full, false],
  ['android-icon-foreground.png', 512, fg, true],
  ['android-icon-background.png', 512, BG, false],
  ['android-icon-monochrome.png', 432, mono, true],
  ['favicon.png', 48, full, false],
];
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }).catch(() => chromium.launch());
  for (const [name, size, body, transparent] of jobs) {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    await p.setContent(`<html><body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">${body}</svg></body></html>`);
    await p.screenshot({ path: process.argv[2] + '/' + name, omitBackground: transparent });
    await p.close();
  }
  await b.close();
})();
