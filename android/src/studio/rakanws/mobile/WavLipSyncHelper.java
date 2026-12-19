package studio.rakanws.mobile;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.media.MediaPlayer;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * Self-contained helper for real WAV/PCM audio Lip Sync on Android (zero extra permissions).
 * Can synthesize a realistic audible formant demo WAV in memory or play any SAF-imported WAV.
 */
public final class WavLipSyncHelper {
  public static final int DEMO_SAMPLE_RATE = 16000;
  public static final int MAX_WAV_BYTES = 24 * 1024 * 1024;

  private AudioTrack track;
  private MediaPlayer player;
  private long startMs = 0L;
  private float durationSec = 0f;
  private volatile boolean playing = false;
  private boolean looping = false;

  private static void putLe16(ByteArrayOutputStream out, int v) {
    out.write(v & 0xff);
    out.write((v >> 8) & 0xff);
  }

  private static void putLe32(ByteArrayOutputStream out, int v) {
    out.write(v & 0xff);
    out.write((v >> 8) & 0xff);
    out.write((v >> 16) & 0xff);
    out.write((v >> 24) & 0xff);
  }

  /**
   * Generates a 3.2-second 16kHz PCM16 mono WAV mimicking Arabic speech syllables
   * (voiced formant vowels + short pauses + fricative bursts) so RMS Lip Sync can be tested live.
   */
  public static byte[] buildDemoSpeechWav() {
    int sr = DEMO_SAMPLE_RATE;
    int total = (int) (sr * 3.2f);
    short[] pcm = new short[total];

    // Syllable segments: {startSec, endSec, baseHz, formantHz, amp, fricativeNoise}
    float[][] segs = {
        {0.10f, 0.42f, 155f, 620f, 0.78f, 0.0f}, // ma
        {0.44f, 0.68f, 170f, 440f, 0.65f, 0.0f}, // r
        {0.70f, 1.02f, 160f, 820f, 0.90f, 0.0f}, // ha-ba
        {1.18f, 1.38f, 185f, 1900f, 0.48f, 0.5f}, // ss/ee
        {1.40f, 1.76f, 150f, 520f, 0.85f, 0.0f}, // ya
        {1.94f, 2.34f, 168f, 740f, 0.92f, 0.0f}, // ra-ka
        {2.36f, 2.66f, 145f, 380f, 0.70f, 0.0f}, // an
        {2.72f, 2.95f, 190f, 2100f, 0.42f, 0.7f}, // s
    };

    long lcg = 1337L;
    for (int i = 0; i < total; i++) {
      float t = (float) i / sr;
      float sample = 0f;
      for (int s = 0; s < segs.length; s++) {
        float st = segs[s][0];
        float en = segs[s][1];
        if (t >= st && t <= en) {
          float len = Math.max(0.01f, en - st);
          float u = (t - st) / len;
          float env = (float) Math.sin(u * Math.PI);
          float base = segs[s][2];
          float fmt = segs[s][3];
          float amp = segs[s][4];
          float noiseMix = segs[s][5];
          float voiced = (float) (
              0.55 * Math.sin(2.0 * Math.PI * base * t) +
              0.30 * Math.sin(2.0 * Math.PI * fmt * t) +
              0.15 * Math.sin(2.0 * Math.PI * (base * 2.0) * t));
          lcg = (lcg * 1664525L + 1013904223L) & 0xffffffffL;
          float noise = (((float) (lcg & 0xffff) / 32768f) - 1f);
          sample = (voiced * (1f - noiseMix) + noise * noiseMix) * env * amp;
          break;
        }
      }
      int iv = Math.round(Math.max(-1f, Math.min(1f, sample)) * 30000f);
      pcm[i] = (short) iv;
    }

    int dataBytes = pcm.length * 2;
    ByteArrayOutputStream out = new ByteArrayOutputStream(44 + dataBytes);
    out.write('R'); out.write('I'); out.write('F'); out.write('F');
    putLe32(out, 36 + dataBytes);
    out.write('W'); out.write('A'); out.write('V'); out.write('E');
    out.write('f'); out.write('m'); out.write('t'); out.write(' ');
    putLe32(out, 16);
    putLe16(out, 1);
    putLe16(out, 1);
    putLe32(out, sr);
    putLe32(out, sr * 2);
    putLe16(out, 2);
    putLe16(out, 16);
    out.write('d'); out.write('a'); out.write('t'); out.write('a');
    putLe32(out, dataBytes);
    for (int i = 0; i < pcm.length; i++) {
      putLe16(out, pcm[i] & 0xffff);
    }
    return out.toByteArray();
  }

  public static byte[] readAllLimited(InputStream is) throws IOException {
    ByteArrayOutputStream baos = new ByteArrayOutputStream();
    byte[] buf = new byte[8192];
    int n;
    int total = 0;
    while ((n = is.read(buf)) >= 0) {
      total += n;
      if (total > MAX_WAV_BYTES) {
        throw new IOException("wav_too_large");
      }
      baos.write(buf, 0, n);
    }
    return baos.toByteArray();
  }

  public synchronized void playWavBytes(Context ctx, byte[] wavBytes, float durationSecIn, boolean loop) {
    stop();
    if (wavBytes == null || wavBytes.length < 44) return;
    this.durationSec = Math.max(0.1f, durationSecIn);
    this.looping = loop;

    // Cache file so MediaPlayer handles any RIFF PCM sample rate cleanly on Android 8-15
    try {
      File tmp = new File(ctx.getCacheDir(), "lipsync_active.wav");
      FileOutputStream fos = new FileOutputStream(tmp);
      try {
        fos.write(wavBytes);
        fos.flush();
      } finally {
        fos.close();
      }
      player = new MediaPlayer();
      player.setAudioAttributes(new AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_MEDIA)
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
          .build());
      player.setDataSource(tmp.getAbsolutePath());
      player.setLooping(loop);
      player.prepare();
      startMs = System.currentTimeMillis();
      player.start();
      playing = true;
      return;
    } catch (Exception ignored) {
      // Fallback: static AudioTrack assuming 16kHz PCM16 mono past 44-byte header
      stop();
    }

    try {
      int pcmLen = wavBytes.length - 44;
      if (pcmLen <= 0) return;
      track = new AudioTrack.Builder()
          .setAudioAttributes(new AudioAttributes.Builder()
              .setUsage(AudioAttributes.USAGE_MEDIA)
              .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
              .build())
          .setAudioFormat(new AudioFormat.Builder()
              .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
              .setSampleRate(DEMO_SAMPLE_RATE)
              .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
              .build())
          .setBufferSizeInBytes(pcmLen)
          .setTransferMode(AudioTrack.MODE_STATIC)
          .build();
      track.write(wavBytes, 44, pcmLen);
      startMs = System.currentTimeMillis();
      track.play();
      playing = true;
    } catch (Exception ignored) {
      stop();
    }
  }

  public synchronized float currentTimeSec() {
    if (!playing) return 0f;
    if (player != null) {
      try {
        return player.getCurrentPosition() * 0.001f;
      } catch (IllegalStateException ignored) {}
    }
    float t = (System.currentTimeMillis() - startMs) * 0.001f;
    if (looping && durationSec > 0f) return t % durationSec;
    return t;
  }

  public synchronized boolean isPlaying() {
    if (!playing) return false;
    if (player != null) {
      try {
        return player.isPlaying();
      } catch (IllegalStateException ignored) {
        return false;
      }
    }
    float t = (System.currentTimeMillis() - startMs) * 0.001f;
    return looping || t < durationSec;
  }

  public synchronized void stop() {
    playing = false;
    if (player != null) {
      try {
        player.stop();
      } catch (IllegalStateException ignored) {}
      player.release();
      player = null;
    }
    if (track != null) {
      try {
        track.stop();
      } catch (IllegalStateException ignored) {}
      track.release();
      track = null;
    }
  }
}
