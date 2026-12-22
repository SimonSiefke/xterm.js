/**
 * Copyright (c) 2026 The xterm.js authors. All rights reserved.
 * @license MIT
 */

import { assert } from 'chai';
import { scheduleAtNextAnimationFrame } from './Dom';

class FakeWindow {
  public nextId = 1;
  public frames = new Map<number, () => void>();

  public requestAnimationFrame(callback: () => void): number {
    const id = this.nextId++;
    this.frames.set(id, callback);
    return id;
  }

  public cancelAnimationFrame(id: number): void {
    this.frames.delete(id);
  }

  public runFrame(): void {
    // Like the browser: callbacks added during a frame wait for the next one, and callbacks
    // canceled during a frame don't run.
    for (const id of Array.from(this.frames.keys())) {
      const callback = this.frames.get(id);
      this.frames.delete(id);
      callback?.();
    }
  }
}

describe('Dom', () => {
  describe('scheduleAtNextAnimationFrame', () => {
    let fakeWindow: FakeWindow;
    let calls: string[];

    function schedule(name: string, targetWindow: FakeWindow = fakeWindow): { dispose(): void } {
      return scheduleAtNextAnimationFrame(targetWindow as any, () => calls.push(name));
    }

    beforeEach(() => {
      fakeWindow = new FakeWindow();
      calls = [];
    });

    it('should run callbacks once and in order on the next frame', () => {
      schedule('a');
      schedule('b');
      assert.deepEqual(calls, []);
      fakeWindow.runFrame();
      assert.deepEqual(calls, ['a', 'b']);
      fakeWindow.runFrame();
      assert.deepEqual(calls, ['a', 'b']);
    });

    it('should cancel the frame when disposed', () => {
      const disposable = schedule('a');
      disposable.dispose();
      assert.equal(fakeWindow.frames.size, 0);
      fakeWindow.runFrame();
      assert.deepEqual(calls, []);
    });

    it('should not run a callback disposed by an earlier callback in the same frame', () => {
      scheduleAtNextAnimationFrame(fakeWindow as any, () => {
        calls.push('a');
        disposable.dispose();
      });
      const disposable = schedule('b');
      schedule('c');
      fakeWindow.runFrame();
      assert.deepEqual(calls, ['a', 'c']);
    });

    it('should run a callback scheduled during a frame on the next frame', () => {
      scheduleAtNextAnimationFrame(fakeWindow as any, () => {
        calls.push('a');
        schedule('b');
      });
      fakeWindow.runFrame();
      assert.deepEqual(calls, ['a']);
      fakeWindow.runFrame();
      assert.deepEqual(calls, ['a', 'b']);
    });

    it('should not keep state for a window whose frame never fires', () => {
      schedule('a');
      // The window is closed or its document is replaced, which drops the pending frame
      fakeWindow.frames.clear();
      schedule('b');
      assert.equal(fakeWindow.frames.size, 1);
      fakeWindow.runFrame();
      assert.deepEqual(calls, ['b']);
    });

    it('should only cancel on the window the callback was scheduled on', () => {
      const otherWindow = new FakeWindow();
      const disposable = schedule('a');
      schedule('b', otherWindow);
      disposable.dispose();
      assert.equal(fakeWindow.frames.size, 0);
      assert.equal(otherWindow.frames.size, 1);
      otherWindow.runFrame();
      assert.deepEqual(calls, ['b']);
    });
  });
});
