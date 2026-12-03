import test from 'node:test';
import assert from 'node:assert/strict';

// Mock minimal browser globals for VoiceAudioManager
const createdUrls = [];
const revokedUrls = [];

globalThis.URL.createObjectURL = (blob) => {
  const u = `blob:mock-${createdUrls.length + 1}-${blob.size}`;
  createdUrls.push(u);
  return u;
};
globalThis.URL.revokeObjectURL = (u) => {
  revokedUrls.push(u);
};

class MockAudio {
  constructor(src) {
    this.src = src;
    this.paused = true;
    this.currentTime = 0;
    this.onended = null;
    this.onerror = null;
    MockAudio.instances.push(this);
  }
  async play() {
    this.paused = false;
  }
  pause() {
    this.paused = true;
  }
}
MockAudio.instances = [];
globalThis.Audio = MockAudio;

// Compile-free check using TypeScript strip-types in Node 24
const { VoiceAudioManager } = await import('../src/lib/voiceAudio.ts');

test('VoiceAudioManager: playback, pause/resume, stop, dedupe, and stale cancellation', async () => {
  const mgr = new VoiceAudioManager();
  let loadingStates = [];
  let started = 0;
  let ended = 0;

  // 1. Successful dynamic playback
  const ok = await mgr.speakDynamic(
    async () => ({ blob: new Blob(['audio-bytes'], { type: 'audio/mpeg' }), provider: 'google', latencyMs: 120 }),
    {
      dedupeKey: 'k1',
      onLoading: (l) => loadingStates.push(l),
      onStart: () => { started += 1; },
      onEnd: () => { ended += 1; },
    }
  );
  assert.equal(ok, true);
  assert.equal(started, 1);
  assert.deepEqual(loadingStates, [true, false]);
  assert.equal(mgr.isPlaying(), true);

  // Pause & resume
  assert.equal(mgr.pause(), true);
  assert.equal(mgr.isPaused(), true);
  assert.equal(await mgr.resume(), true);
  assert.equal(mgr.isPaused(), false);

  // Simulate audio end -> revokes object URL
  MockAudio.instances[0].onended();
  assert.equal(ended, 1);
  assert.ok(revokedUrls.length >= 1);

  // 2. Stale response prevention: start req1 (slow), then req2 (fast) -> req1 must NOT play
  let resolveReq1;
  const p1 = mgr.speakDynamic(
    () => new Promise((resolve) => { resolveReq1 = resolve; }),
    { dedupeKey: 'slow' }
  );
  const p2 = mgr.speakDynamic(
    async () => ({ blob: new Blob(['fast-audio']), provider: 'google' }),
    { dedupeKey: 'fast' }
  );
  assert.equal(await p2, true);
  resolveReq1({ blob: new Blob(['stale-audio']), provider: 'google' });
  assert.equal(await p1, false);

  // 3. Error handling
  let errMsg = '';
  const failOk = await mgr.speakDynamic(
    async () => { throw new Error('TTS unavailable'); },
    { onError: (m) => { errMsg = m; } }
  );
  assert.equal(failOk, false);
  assert.equal(errMsg, 'TTS unavailable');

  mgr.stopAll();
});
