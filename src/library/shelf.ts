import { html } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { shapes, type Shape } from '../project/project';
import type { ShelfEntry } from '../storage/database';

export interface ShelfCard extends ShelfEntry {
  url?: string;
}
export function shelf(
  cards: readonly ShelfCard[],
  add: () => void,
  open: (card: ShelfCard) => Promise<void>,
  importFile: (file: File) => Promise<void>,
  disabled: boolean,
) {
  return html` <section class="shelf" aria-labelledby="shelf-title">
    <div class="shelf-head">
      <h1 id="shelf-title" tabindex="-1">My Movies</h1>
      <button class="primary" @click=${add} ?disabled=${disabled}>＋ New Movie</button>
    </div>
    ${
      cards.length
        ? html` <ul class="cards">
            ${repeat(
              cards,
              (card) => card.project.id,
              (card) =>
                html` <li>
                  <button class="movie-card" @click=${() => open(card)} ?disabled=${disabled}>
                    <span class="poster">
                      ${card.url ? html`<img src=${card.url} alt="" loading="lazy" decoding="async" />` : html`<span aria-hidden="true">🎬</span>`}
                      <span class="badge"
                        >${card.project.order.length}
                        ${card.project.order.length === 1 ? 'frame' : 'frames'}</span
                      >
                    </span>
                    <span class="movie-name"
                      >${card.project.title} <span aria-hidden="true">›</span></span
                    >
                  </button>
                </li>`,
            )}
          </ul>`
        : html`<p class="empty">Make your first movie one frame at a time.</p>`
    }
    <label class="file-link">
      <input
        type="file"
        accept=".stopmotion,application/octet-stream"
        ?disabled=${disabled}
        @change=${(event: Event) => {
          const input = event.currentTarget as HTMLInputElement;
          const file = input.files?.[0];
          input.value = '';
          if (file) void importFile(file);
        }}
      />
      <span>Open Project File</span>
    </label>
  </section>`;
}

export function setup(shape: Shape, select: (shape: Shape) => void, start: () => Promise<void>) {
  return html` <section class="setup" aria-labelledby="new-title">
    <h1 id="new-title" tabindex="-1">New Movie</h1>
    <fieldset>
      <legend>Choose a shape</legend>
      ${(Object.keys(shapes) as Shape[]).map(
        (key) =>
          html` <label class="shape ${key === shape ? 'chosen' : ''}">
            <span class="shape-icon ${key}" aria-hidden="true"></span>
            <strong>${shapes[key].label} <span>${shapes[key].ratio}</span></strong>
            <input
              type="radio"
              name="shape"
              value=${key}
              .checked=${key === shape}
              @change=${() => select(key)}
            />
          </label>`,
      )}
    </fieldset>
    <button class="primary start" @click=${start}>Start</button>
  </section>`;
}
