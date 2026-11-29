import { execFileSync } from 'node:child_process';

// Keep the timing and high-frequency detail of the recorded pass. Replace
// the pitched body with filtered air so a low resonant take can't sound voiced.
export function shapeAir(bytes, breath = false) {
  const duration = breath ? .16 : .32;
  const filter = [
    `[0:a]aresample=44100,aformat=channel_layouts=mono,silenceremove=start_periods=1:start_threshold=-46dB:start_silence=0.006,atrim=end=${duration},asplit[env][detail]`,
    '[env]aeval=abs(val(0)),lowpass=f=32,lowpass=f=32,volume=10[shape]',
    `anoisesrc=r=44100:d=${duration}:c=pink:seed=47,highpass=f=${breath ? 1600 : 300},lowpass=f=${breath ? 8200 : 4600}[air]`,
    '[air][shape]amultiply[rush]',
    '[detail]highpass=f=5200,volume=0.20[edge]',
    `[rush][edge]amix=inputs=2:duration=shortest:normalize=0,afade=t=in:d=0.014,afade=t=out:st=${duration * .58}:d=${duration * .42}`,
  ].join(';');
  const pcm = execFileSync('ffmpeg', ['-v','error','-i','pipe:0','-filter_complex',filter,'-f','f32le','pipe:1'], { input: bytes });
  let peak = 0;
  for (let i = 0; i < pcm.length; i += 4) peak = Math.max(peak, Math.abs(pcm.readFloatLE(i)));
  if (peak < .0001) throw new Error('Empty air effect');
  return execFileSync('ffmpeg', ['-v','error','-f','f32le','-ar','44100','-ac','1','-i','pipe:0',
    '-af',`volume=${(breath ? .48 : .78) / peak}`,'-c:a','libmp3lame','-b:a','128k','-f','mp3','pipe:1'], { input: pcm });
}
