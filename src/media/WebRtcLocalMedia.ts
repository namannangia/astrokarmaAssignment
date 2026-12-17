import { mediaDevices, type MediaStream } from 'react-native-webrtc';
import { VIDEO_CONSTRAINTS } from '../config/constants';
import type { CameraFacing, LocalMedia } from './MediaFactory';

const toFacingMode = (facing: CameraFacing) =>
  facing === 'front' ? 'user' : 'environment';

export class WebRtcLocalMedia implements LocalMedia {
  private released = false;

  private constructor(
    readonly stream: MediaStream,
    private currentFacing: CameraFacing,
  ) {}

  static async open(facing: CameraFacing): Promise<WebRtcLocalMedia> {
    const stream = await mediaDevices.getUserMedia({
      audio: true,
      video: {
        facingMode: toFacingMode(facing),
        width: VIDEO_CONSTRAINTS.width,
        height: VIDEO_CONSTRAINTS.height,
        frameRate: VIDEO_CONSTRAINTS.frameRate,
      },
    });
    return new WebRtcLocalMedia(stream, facing);
  }

  get streamUrl(): string {
    return this.stream.toURL();
  }

  get facing(): CameraFacing {
    return this.currentFacing;
  }

  setAudioEnabled(enabled: boolean): void {
    this.stream.getAudioTracks().forEach(track => (track.enabled = enabled));
  }

  setVideoEnabled(enabled: boolean): void {
    this.stream.getVideoTracks().forEach(track => (track.enabled = enabled));
  }

  async switchCamera(): Promise<CameraFacing> {
    const [track] = this.stream.getVideoTracks();
    if (!track) {
      return this.currentFacing;
    }
    const next: CameraFacing =
      this.currentFacing === 'front' ? 'back' : 'front';
    await track.applyConstraints({ facingMode: toFacingMode(next) });
    this.currentFacing = next;
    return next;
  }

  release(): void {
    if (this.released) {
      return;
    }
    this.released = true;
    this.stream.getTracks().forEach(track => track.stop());
    this.stream.release();
  }
}
