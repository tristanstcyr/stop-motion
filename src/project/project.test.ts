import { describe, expect, it, vi } from 'vitest';
import { applyEdit, ProjectStore } from './store';
import { crop, frameAt, newProject, timing } from './project';

describe('project rules', () => {
  it('deletes any frame and restores its original position', () => {
    const original = { ...newProject('p', 'portrait', 0), order: ['a', 'b', 'c'] };
    const edit = applyEdit(original, { kind: 'remove', id: 'b' }, 1);
    expect(edit.order).toEqual(['a', 'c']);
    expect(applyEdit(edit, { kind: 'restore', frame: { id: 'b', position: 1 } }, 2).order).toEqual(
      original.order,
    );
  });
  it('notifies only about committed changes and supports cleanup', () => {
    const store = new ProjectStore(newProject('p', 'landscape', 0));
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const next = store.propose({ kind: 'capture', id: 'image' }, 1);
    expect(listener).toHaveBeenCalledTimes(1);
    store.commit(next);
    expect(listener).toHaveBeenLastCalledWith(next);
    unsubscribe();
    store.commit(next);
    expect(listener).toHaveBeenCalledTimes(2);
  });
  it('center crops for preview framing and handles landscape and portrait', () => {
    expect(crop(1280, 720, 720, 720)).toEqual({ x: 280, y: 0, w: 720, h: 720 });
    expect(crop(720, 1280, 1280, 720)).toMatchObject({ x: 0, w: 720 });
  });
  it('uses a shared frame rate for playback and export', () => {
    expect(frameAt(249, 8, 10)).toBe(1);
    expect(frameAt(250, 8, 10)).toBe(2);
    expect(timing(2, 8)).toEqual({ start: 0.25, duration: 0.125 });
  });
  it('keeps opacity when the ghost is toggled off', () => {
    const original = { ...newProject('p', 'portrait', 0), opacity: 0.6 };
    expect(applyEdit(original, { kind: 'settings', settings: { ghost: false } }, 1)).toMatchObject({
      ghost: false,
      opacity: 0.6,
    });
  });
});
