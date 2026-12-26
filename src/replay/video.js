// Records what the canvas shows into a video file.

const FRAME_RATE = 60;
const BITS_PER_SECOND = 12_000_000;
const FORMATS = [
  { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
  { mimeType: 'video/webm', extension: 'webm' },
  { mimeType: 'video/mp4', extension: 'mp4' },
];

const findFormat = () =>
  globalThis.MediaRecorder &&
  FORMATS.find(({ mimeType }) => MediaRecorder.isTypeSupported(mimeType));

export const canRecordVideo = () => Boolean(findFormat());

export class VideoRecorder {
  constructor(canvas, audioTrack) {
    const { mimeType, extension } = findFormat();
    this.extension = extension;
    const stream = canvas.captureStream(FRAME_RATE);
    if (audioTrack) stream.addTrack(audioTrack);
    this.recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: BITS_PER_SECOND });
    this.chunks = [];
    this.recorder.ondataavailable = ({ data }) => this.chunks.push(data);
    this.recorder.start();
  }

  /** Ends the recording and returns the video as a Blob. */
  stop() {
    return new Promise((resolve) => {
      this.recorder.onstop = () => {
        for (const track of this.recorder.stream.getTracks()) track.stop();
        resolve(new Blob(this.chunks, { type: this.recorder.mimeType }));
      };
      this.recorder.stop();
    });
  }
}
