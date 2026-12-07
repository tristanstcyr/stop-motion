import { html, nothing } from 'lit';
import type { ExportKind } from '../project/export-version';
import type { ExportState } from './export-flow';
import { icon } from '../ui/icons';

export function exportLabel(state: ExportState, previous: boolean) {
  if (state.job)
    return state.job.cancelling
      ? 'Cancelling export…'
      : state.job.kind === 'video'
        ? 'Making video…'
        : 'Preparing project file…';
  if (state.failure) return 'Export failed';
  if (state.cancelled) return 'Export cancelled';
  if (state.download)
    return previous
      ? 'Previous export'
      : state.download.kind === 'video'
        ? 'Video ready'
        : 'Project file ready';
  return '';
}

export function exportStatusIcon(state: ExportState, previous: boolean) {
  if (state.job) return html`<span class="export-ring" aria-hidden="true"></span>`;
  if (state.failure) return html`<span class="export-symbol failed" aria-hidden="true">!</span>`;
  if (state.download)
    return html`<span class="export-symbol ${previous ? 'previous' : 'ready'}" aria-hidden="true"
      >${icon(previous ? 'clock' : 'check')}</span
    >`;
  return icon('export');
}

interface Menu {
  state: ExportState;
  previous: boolean;
  formats: boolean;
  hasFrames: boolean;
  start: (kind: ExportKind) => void;
  showFormats: (show: boolean) => void;
  cancel: () => void;
}

export function exportMenu({
  state,
  previous,
  formats,
  hasFrames,
  start,
  showFormats,
  cancel,
}: Menu) {
  const { job, download, failure } = state;
  return html`<section class="options export-options" id="export-options" aria-label="Exports">
    ${
      job
        ? html`
            <h2 id="export-heading" tabindex="-1">
              ${exportLabel(state, previous)}${job.percent === undefined || job.cancelling ? '' : ' ' + job.percent + '%'}
            </h2>
            <progress
              aria-label="Export progress"
              max="100"
              value=${job.percent ?? nothing}
            ></progress>
            <button ?disabled=${job.cancelling} @click=${cancel}>Cancel Export</button>
          `
        : formats || (!download && !failure && !state.cancelled)
          ? html`
              <h2 id="export-heading" tabindex="-1">${formats ? 'New Export' : 'Export movie'}</h2>
              <button class="primary" ?disabled=${!hasFrames} @click=${() => start('video')}>
                Save Video (.mp4)<small>Watch or share</small>
              </button>
              <button ?disabled=${!hasFrames} @click=${() => start('project')}>
                Save Project File<small>Edit on another device</small>
              </button>
              ${formats ? html`<button @click=${() => showFormats(false)}>Back to Exports</button>` : nothing}
            `
          : html`
              ${
                failure
                  ? html`
                      <h2 id="export-heading" tabindex="-1">Export failed</h2>
                      <p class="export-note" role="alert">${failure.message}</p>
                      ${failure.kind === 'video' ? html`<button class="primary" ?disabled=${!hasFrames} @click=${() => start('project')}>Save Project File</button>` : nothing}
                    `
                  : state.cancelled
                    ? html`<h2 id="export-heading" tabindex="-1">Export cancelled</h2>`
                    : nothing
              }
              ${
                download
                  ? html`
                      ${
                        failure || state.cancelled
                          ? html`<strong
                              >${previous ? 'Previous export' : download.kind === 'video' ? 'Video ready' : 'Project file ready'}</strong
                            >`
                          : html`<h2 id="export-heading" tabindex="-1">
                              ${exportLabel(state, previous)}
                            </h2>`
                      }
                      ${previous ? html`<p class="export-note">Made before your edits</p>` : nothing}
                      <a
                        class="download ${previous || failure ? 'secondary' : ''}"
                        href=${download.url}
                        download=${download.name}
                      >
                        ${icon('download')}
                        ${download.kind === 'video' ? 'Download Video' : 'Download Project File'}
                      </a>
                    `
                  : nothing
              }
              <button
                class=${!failure && (previous || !download) ? 'primary' : ''}
                ?disabled=${!hasFrames}
                @click=${() => showFormats(true)}
              >
                New Export…
              </button>
            `
    }
  </section>`;
}
