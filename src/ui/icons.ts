import { html, svg } from 'lit';

const paths = {
  movie: svg`<path d="m3 10 17-4 1 4-17 4zM4 14h17v7H4zM7 9l3 3m3-5 3 3"/>`,
  back: svg`<path d="m15 5-7 7 7 7"/>`,
  camera: svg`<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3.5"/>`,
  play: svg`<path d="m8 5 12 7-12 7z" fill="currentColor"/>`,
  export: svg`<path d="M12 15V3m-4 4 4-4 4 4M4 12v8h16v-8"/>`,
  check: svg`<path d="m5 12 4 4 10-10"/>`,
  clock: svg`<circle cx="12" cy="12" r="9"/><path d="M12 7v5h4"/>`,
  download: svg`<path d="M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5"/>`,
  gear: svg`<circle cx="12" cy="12" r="3"/><path d="M10 3h4l1 3 3 1 3 3-1 4-2 2-1 4-4 1-3-2-4 1-2-4 1-3-2-3 2-4 4 1z"/>`,
} as const;
export const icon = (name: keyof typeof paths) =>
  html`<svg
    class="icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    ${paths[name]}
  </svg>`;
