package studio.rakanws.mobile;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;

/**
 * Minimal offline PCM AudioTrack player for Android (Native 17.1).
 * Synthesizes a clean 440Hz sine chime with fade-in/out envelope so it can be
 * tested immediately on device with no network or external asset files.
 */
public class AndroidAudioPlayer {
    private static final int SAMPLE_RATE = 44100;
    private AudioTrack track;
    private volatile boolean playing = false;

    public synchronized void playChime(float volume) {
        stop();
        final float clampedVol = Math.max(0f, Math.min(1f, volume));
        final int numSamples = SAMPLE_RATE / 2; // 0.5s chime
        final short[] pcm = new short[numSamples];
        for (int i = 0; i < numSamples; i++) {
            double t = (double) i / SAMPLE_RATE;
            double fade = 1.0;
            if (i < 2205) fade = i / 2205.0;
            else if (i > numSamples - 4410) fade = (numSamples - i) / 4410.0;
            double sample = Math.sin(2.0 * Math.PI * 440.0 * t) * fade * clampedVol;
            pcm[i] = (short) (sample * Short.MAX_VALUE);
        }

        int bufferBytes = pcm.length * 2;
        track = new AudioTrack.Builder()
            .setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build())
            .setAudioFormat(new AudioFormat.Builder()
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setSampleRate(SAMPLE_RATE)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                .build())
            .setBufferSizeInBytes(bufferBytes)
            .setTransferMode(AudioTrack.MODE_STATIC)
            .build();

        track.write(pcm, 0, pcm.length);
        track.play();
        playing = true;
    }

    public synchronized void stop() {
        playing = false;
        if (track != null) {
            try {
                track.stop();
            } catch (IllegalStateException ignored) {}
            track.release();
            track = null;
        }
    }

    public boolean isPlaying() {
        return playing;
    }
}
