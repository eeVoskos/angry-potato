import { FilmStrip } from './filmStrip';

export class WaterslideFilm {
  private readonly video = document.createElement('video');
  private readonly strip: FilmStrip;
  private failed = false;
  private closed = false;

  constructor(container: HTMLElement, volume: number) {
    this.video.src = './video/waterslide-finale.mp4';
    this.video.playsInline = true;
    this.video.volume = volume;
    this.video.disablePictureInPicture = true;
    this.strip = new FilmStrip(container, 'Potato recovers the swim ring and splashes down the slide', this.video, 15);
    this.video.play().catch(() => {
      if (this.closed) return;
      // Some browsers require a fresh gesture for playback with sound.
      this.video.muted = true;
      return this.video.play().catch(() => { this.failed = true; });
    });
  }

  update(dt: number, skip: boolean): boolean {
    return this.strip.advance(dt, skip) || this.video.ended || this.failed || this.video.error !== null;
  }

  close(): void {
    this.closed = true;
    this.video.pause();
    this.video.removeAttribute('src');
    this.video.load();
    this.strip.close();
  }
}
