import { LitElement, html } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

export class MotionFilmstrip extends LitElement {
  static properties = {
    frames: { attribute: false },
    selected: { attribute: false },
    disabled: { type: Boolean },
  };
  declare frames: readonly { id: string; url: string }[];
  declare selected: string | undefined;
  declare disabled: boolean;
  protected createRenderRoot() {
    return this;
  }
  constructor() {
    super();
    this.frames = [];
    this.disabled = false;
  }
  protected updated() {
    const active = this.querySelector<HTMLElement>('[aria-pressed="true"]');
    const strip = this.querySelector<HTMLElement>('.filmstrip');
    if (!active || !strip) return;
    const item = active.getBoundingClientRect(),
      track = strip.getBoundingClientRect();
    if (item.right > track.right) strip.scrollLeft += item.right - track.right + 8;
    if (item.left < track.left) strip.scrollLeft -= track.left - item.left + 8;
  }
  render() {
    return html`<ol class="filmstrip" aria-label="Movie frames">
      ${
        this.frames.length
          ? repeat(
              this.frames,
              (frame) => frame.id,
              (frame, index) =>
                html` <li>
                  <button
                    type="button"
                    class="frame"
                    aria-label=${'Frame ' + (index + 1)}
                    aria-pressed=${this.selected === frame.id}
                    ?disabled=${this.disabled}
                    @click=${() =>
                      this.dispatchEvent(
                        new CustomEvent<string>('frame-select', {
                          detail: frame.id,
                          bubbles: true,
                          composed: true,
                        }),
                      )}
                  >
                    <img src=${frame.url} alt="" decoding="async" loading="lazy" /><span
                      >${index + 1}</span
                    >
                  </button>
                </li>`,
            )
          : html`<li class="film-empty">Your frames will appear here.</li>`
      }
    </ol>`;
  }
}
customElements.define('motion-filmstrip', MotionFilmstrip);
