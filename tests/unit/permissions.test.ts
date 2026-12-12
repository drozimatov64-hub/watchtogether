import { describe, expect, it } from "vitest";
import { can, canActOnMember } from "@/lib/shared/permissions";

const strict = { membersCanChat: true, membersCanReact: true, membersCanControlPlayback: false };
const open = { ...strict, membersCanControlPlayback: true };

describe("permission matrix", () => {
  it("host can do everything", () => {
    for (const a of ["playback.control", "video.change", "member.remove", "member.promote", "room.end", "room.transfer", "room.lock", "room.update"] as const) {
      expect(can("host", a, strict)).toBe(true);
    }
  });
  it("members only control playback when the room allows it", () => {
    expect(can("member", "playback.control", strict)).toBe(false);
    expect(can("member", "playback.control", open)).toBe(true);
  });
  it("moderators moderate but cannot run the room", () => {
    expect(can("moderator", "chat.delete.any", strict)).toBe(true);
    expect(can("moderator", "member.remove", strict)).toBe(true);
    expect(can("moderator", "room.end", strict)).toBe(false);
    expect(can("moderator", "room.transfer", strict)).toBe(false);
    expect(can("moderator", "member.promote", strict)).toBe(false);
    expect(can("moderator", "playback.control", strict)).toBe(false);
  });
  it("regular members cannot moderate", () => {
    for (const a of ["chat.delete.any", "member.remove", "member.mute", "member.promote", "room.lock", "room.end"] as const) {
      expect(can("member", a, open)).toBe(false);
    }
  });
  it("muted members can't chat or react", () => {
    expect(can("member", "chat.send", strict, { muted: true })).toBe(false);
    expect(can("member", "react", strict, { muted: true })).toBe(false);
    expect(can("member", "chat.send", strict)).toBe(true);
  });
  it("target rules protect the host and peers", () => {
    expect(canActOnMember("moderator", "host", false)).toBe(false);
    expect(canActOnMember("moderator", "moderator", false)).toBe(false);
    expect(canActOnMember("moderator", "member", false)).toBe(true);
    expect(canActOnMember("host", "moderator", false)).toBe(true);
    expect(canActOnMember("host", "host", true)).toBe(false);
    expect(canActOnMember("member", "member", false)).toBe(false);
  });
});
