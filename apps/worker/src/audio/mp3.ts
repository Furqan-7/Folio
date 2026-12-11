/**
 * Just enough MP3 to join provider chunks into one chapter file: find the frames, add up their
 * duration, and drop the ID3 tags and Xing/Info header frames (a header frame in the middle of a
 * joined file would tell players the wrong length).
 */
const BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const SAMPLE_RATES: Record<number, number[]> = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

export class Mp3Error extends Error {}

export interface Mp3Audio {
  /** Audio frames only, ready to append to other frames of the same format. */
  data: Buffer;
  duration: number;
  sampleRate: number;
  frames: number;
}

function id3v2Length(buf: Buffer, at: number) {
  if (buf.length < at + 10 || buf.toString("latin1", at, at + 3) !== "ID3") return 0;
  const size = ((buf[at + 6]! & 0x7f) << 21) | ((buf[at + 7]! & 0x7f) << 14) | ((buf[at + 8]! & 0x7f) << 7) | (buf[at + 9]! & 0x7f);
  const footer = buf[at + 5]! & 0x10 ? 10 : 0;
  return 10 + size + footer;
}

export function readMp3(buf: Buffer): Mp3Audio {
  let i = id3v2Length(buf, 0);
  const keep: Buffer[] = [];
  let duration = 0;
  let frames = 0;
  let sampleRate = 0;
  let first = true;
  while (i + 4 <= buf.length) {
    if (buf.toString("latin1", i, i + 3) === "TAG" && buf.length - i === 128) break; // ID3v1 at the end
    const skip = id3v2Length(buf, i);
    if (skip) {
      i += skip;
      continue;
    }
    const b1 = buf[i + 1]!;
    const b2 = buf[i + 2]!;
    const b3 = buf[i + 3]!;
    const version = (b1 >> 3) & 3; // 3: MPEG-1, 2: MPEG-2, 0: MPEG-2.5
    const layer = (b1 >> 1) & 3; // 1: Layer III
    const bitrateIndex = b2 >> 4;
    const rateIndex = (b2 >> 2) & 3;
    if (buf[i] !== 0xff || (b1 & 0xe0) !== 0xe0 || version === 1 || layer !== 1 || bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) {
      i++;
      continue;
    }
    const v1 = version === 3;
    const bitrate = (v1 ? BITRATES_V1_L3 : BITRATES_V2_L3)[bitrateIndex]! * 1000;
    const rate = SAMPLE_RATES[version]![rateIndex]!;
    const padding = (b2 >> 1) & 1;
    const length = Math.floor(((v1 ? 144 : 72) * bitrate) / rate) + padding;
    if (i + length > buf.length) break;
    const mono = b3 >> 6 === 3;
    const sideInfo = v1 ? (mono ? 17 : 32) : mono ? 9 : 17;
    const tag = buf.toString("latin1", i + 4 + sideInfo, i + 8 + sideInfo);
    const isHeaderFrame = first && (tag === "Xing" || tag === "Info" || buf.toString("latin1", i + 36, i + 40) === "VBRI");
    first = false;
    if (!isHeaderFrame) {
      if (sampleRate && rate !== sampleRate) throw new Mp3Error(`Mixed sample rates (${sampleRate} and ${rate} Hz).`);
      sampleRate = rate;
      keep.push(buf.subarray(i, i + length));
      duration += (v1 ? 1152 : 576) / rate;
      frames++;
    }
    i += length;
  }
  if (frames === 0) throw new Mp3Error("No MP3 audio in the provider's answer.");
  return { data: Buffer.concat(keep), duration, sampleRate, frames };
}
