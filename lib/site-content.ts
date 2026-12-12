import { Film, Link2, Lock, MessageCircle, Mic, RefreshCw, Shield, SmilePlus, Users, Zap, type LucideIcon } from "lucide-react";

export const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: RefreshCw, title: "Server-synchronized playback", body: "The host's play, pause and seek reach everyone, and late joiners land on the exact current moment. A drift check keeps every screen aligned." },
  { icon: MessageCircle, title: "Live chat", body: "Messages, typing indicators and history that persists for the room. Moderators can remove messages in one click." },
  { icon: Mic, title: "Voice chat", body: "Talk while you watch with LiveKit voice: mute, speaking indicators and connection status built in." },
  { icon: SmilePlus, title: "Instant reactions", body: "Float an emoji over the screen without interrupting the scene. Everyone sees it at the same time." },
  { icon: Lock, title: "Private by design", body: "Public or private rooms, optional passwords, room locking and invite links. Roles are enforced on the server." },
  { icon: Users, title: "Friends & invitations", body: "Add friends, see who's online, and invite them straight into your room with a notification." },
  { icon: Shield, title: "Host & moderator tools", body: "Remove participants, mute, assign moderators, transfer ownership or end the room." },
  { icon: Link2, title: "Join in seconds", body: "Share a link or a short code. No installs, works on desktop, tablet and mobile." },
];

export const STEPS = [
  { n: "01", title: "Create a room", body: "Name it, choose public or private, add a password if you like, and pick a video." },
  { n: "02", title: "Invite people", body: "Send the invite link or code, or invite friends directly from your list." },
  { n: "03", title: "Press play together", body: "The host controls the show. Everyone stays in sync while you chat and talk." },
];

export const SOURCES = {
  supported: [
    { name: "YouTube", note: "Through the official IFrame Player API" },
    { name: "Direct MP4 / WebM links", note: "https links to files you're authorized to share" },
    { name: "Your own uploads", note: "MP4 / WebM up to 50 MB, stored privately" },
  ],
  unsupported: [
    { name: "Netflix, Disney+, Prime Video, Max, Hulu…", note: "Protected by DRM. Not supported without an authorized integration." },
  ],
};

export const FAQ: { q: string; a: string }[] = [
  { q: "What can we watch together?", a: "YouTube videos, direct MP4/WebM links you're authorized to share, and videos you upload yourself. Protected streaming services such as Netflix or Disney+ are not supported, because their DRM can't be (and shouldn't be) bypassed." },
  { q: "Who controls playback?", a: "The host by default. Hosts can allow everyone in the room to control playback from the room settings." },
  { q: "How does synchronization work?", a: "The server keeps the single source of truth for each room (what is playing, where, how fast). Every browser follows it and corrects small drift automatically, and people who join late or reconnect jump straight to the live state." },
  { q: "Do we need an account?", a: "Yes. Accounts keep rooms private and let hosts moderate safely. Registration only takes a minute and a verified email." },
  { q: "Can I keep a room private?", a: "Yes. Make it private, add a password, lock it once everyone has arrived, and remove anyone you don't want there." },
  { q: "Does voice chat work on mobile?", a: "Yes, on modern mobile browsers. You'll be asked for microphone permission when you join voice." },
];

export const USE_CASES = [
  { icon: Film, title: "Long-distance movie nights", body: "Press play at the same moment, react at the same punchline, whichever city you're in." },
  { icon: Users, title: "Club screenings", body: "Run a regular watch club with a private room, moderators and a room code members can reuse." },
  { icon: Zap, title: "Study sessions & lectures", body: "Watch a lecture together, pause to discuss and keep everyone on the same slide." },
];

/** Add real, permissioned testimonials here: { quote, name, role }. Left empty on purpose. */
export const TESTIMONIALS: { quote: string; name: string; role: string }[] = [];
