/** Uniform interface over HTML5 <video> and the YouTube IFrame player. */
export interface PlayerHandle {
  /** Resolves true if playback actually started (false if blocked by autoplay policy). */
  play(): Promise<boolean>;
  pause(): void;
  seekTo(seconds: number): void;
  setRate(rate: number): boolean;
  getRate(): number;
  getTime(): number;
  getDuration(): number;
  isPlaying(): boolean;
  setVolume(volume01: number): void;
  setMuted(muted: boolean): void;
  supportsRate(rate: number): boolean;
  /** Can the player change speed smoothly (used for drift nudging)? */
  readonly canNudge: boolean;
}

export interface PlayerEvents {
  onReady: (handle: PlayerHandle) => void;
  onBuffering: (buffering: boolean) => void;
  onEnded: () => void;
  onError: (message: string) => void;
  onDuration: (seconds: number) => void;
  onTitle?: (title: string) => void;
}
