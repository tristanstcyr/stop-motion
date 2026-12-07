import { LitElement, html } from 'lit';

type Appearance = 'system' | 'light' | 'dark';

const key = 'wiggleframe.appearance';
const device = matchMedia('(prefers-color-scheme: dark)');
const values: Record<Appearance, string> = { system: 'System', light: 'Light', dark: 'Dark' };

function read(): Appearance {
  try {
    const saved = localStorage.getItem(key);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Appearance still works in this tab if local storage is unavailable.
  }
  return 'system';
}

let preference = read();
const listeners = new Set<() => void>();

function apply() {
  const dark = preference === 'dark' || (preference === 'system' && device.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#171d31' : '#18223a');
  for (const notify of listeners) notify();
}

function select(appearance: Appearance) {
  preference = appearance;
  try {
    if (appearance === 'system') localStorage.removeItem(key);
    else localStorage.setItem(key, appearance);
  } catch {
    // Keep the choice for the current tab.
  }
  apply();
}

device.addEventListener('change', apply);
window.addEventListener('storage', (event) => {
  if (event.key !== key && event.key !== null) return;
  preference = read();
  apply();
});
apply();

class MotionAppearance extends LitElement {
  protected createRenderRoot() {
    return this;
  }
  private onAppearance = () => this.requestUpdate();

  connectedCallback() {
    super.connectedCallback();
    listeners.add(this.onAppearance);
  }
  disconnectedCallback() {
    listeners.delete(this.onAppearance);
    super.disconnectedCallback();
  }
  render() {
    return html`<label class="appearance-label"
      >Appearance
      <select
        @change=${(event: Event) => {
          const appearance = (event.currentTarget as HTMLSelectElement).value;
          if (appearance === 'system' || appearance === 'light' || appearance === 'dark')
            select(appearance);
        }}
      >
        ${Object.entries(values).map(([value, label]) => html`<option value=${value} .selected=${preference === value}>${label}</option>`)}
      </select>
    </label>`;
  }
}

customElements.define('motion-appearance', MotionAppearance);
