const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const sandbox = { window: {}, Date, Math, JSON, Number, String, Array, Set, Map, Error, structuredClone };
vm.runInNewContext(fs.readFileSync("studio/engine/timeline-core.js", "utf8"), sandbox);
const Core = sandbox.window.CSATimeline;

test("left and right trims support both directions and preserve source/timeline sync", () => {
  const store = new Core.TimelineStore(Core.createProject("Trim test", "16:9"));
  const media = store.addMedia({ name: "sample.mp4", type: "video/mp4", duration: 12 });
  const clip = store.addClip(media.id, "v1", 2);

  assert.equal(store.trimClip(clip.id, "left", 2), true);
  assert.equal(clip.sourceIn, 2);
  assert.equal(clip.timelineStart, 4);

  store.trimClip(clip.id, "left", -1);
  assert.equal(clip.sourceIn, 1);
  assert.equal(clip.timelineStart, 3);

  store.trimClip(clip.id, "right", -3);
  assert.equal(clip.sourceOut, 9);
  store.trimClip(clip.id, "right", 20);
  assert.equal(clip.sourceOut, 12);
});

test("left trim cannot move before timeline zero or source zero", () => {
  const store = new Core.TimelineStore(Core.createProject());
  const media = store.addMedia({ name: "sample.mp4", type: "video/mp4", duration: 8 });
  const clip = store.addClip(media.id, "v1", 0.5);
  store.setClip(clip.id, { sourceIn: 1 });
  store.trimClip(clip.id, "left", -10);
  assert.equal(Core.findClip(store.project, clip.id).sourceIn, 0.5);
  assert.equal(Core.findClip(store.project, clip.id).timelineStart, 0);
});

test("undo and redo restore trim edits", () => {
  const store = new Core.TimelineStore(Core.createProject());
  const media = store.addMedia({ name: "sample.mp4", type: "video/mp4", duration: 8 });
  const clip = store.addClip(media.id, "v1", 1);
  store.trimClip(clip.id, "right", -2);
  assert.equal(clip.sourceOut, 6);
  store.undo();
  assert.equal(Core.findClip(store.project, clip.id).sourceOut, 8);
  store.redo();
  assert.equal(Core.findClip(store.project, clip.id).sourceOut, 6);
});

test("invalid trim requests are ignored", () => {
  const store = new Core.TimelineStore(Core.createProject());
  const media = store.addMedia({ name: "sample.mp4", type: "video/mp4", duration: 8 });
  const clip = store.addClip(media.id, "v1", 0);
  assert.equal(store.trimClip(clip.id, "middle", 1), false);
  assert.equal(store.trimClip(clip.id, "right", NaN), false);
  assert.equal(clip.sourceOut, 8);
});
