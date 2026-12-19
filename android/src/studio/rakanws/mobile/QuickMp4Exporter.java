package studio.rakanws.mobile;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.view.Surface;
import java.io.File;
import java.nio.ByteBuffer;

/**
 * Minimal real MediaCodec/MediaMuxer H.264 MP4 exporter (Native 18.1).
 * Uses Surface input to encode a 1-second 30fps 320x240 MP4 clip offline
 * and cleans up any partial file on failure.
 */
public class QuickMp4Exporter {
    public static String exportSampleMp4(Context ctx) {
        final int width = 320;
        final int height = 240;
        final int fps = 30;
        final int totalFrames = 30; // 1 second
        final File outFile = new File(ctx.getCacheDir(), "rakan_native_test.mp4");
        if (outFile.exists()) outFile.delete();

        MediaCodec codec = null;
        MediaMuxer muxer = null;
        Surface inputSurface = null;
        int trackIndex = -1;
        boolean muxerStarted = false;

        try {
            MediaFormat format = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, width, height);
            format.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);
            format.setInteger(MediaFormat.KEY_BIT_RATE, 600_000);
            format.setInteger(MediaFormat.KEY_FRAME_RATE, fps);
            format.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1);

            codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC);
            codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            inputSurface = codec.createInputSurface();
            codec.start();

            muxer = new MediaMuxer(outFile.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            Paint paint = new Paint();
            paint.setColor(Color.rgb(245, 197, 66));

            for (int i = 0; i < totalFrames; i++) {
                Canvas canvas = inputSurface.lockCanvas(null);
                canvas.drawColor(Color.rgb(10, 18, 36));
                float cx = 40f + (width - 80f) * (i / (float) (totalFrames - 1));
                canvas.drawCircle(cx, height / 2f, 28f, paint);
                inputSurface.unlockCanvasAndPost(canvas);

                drain(codec, muxer, info, false, trackIndex, muxerStarted);
                if (!muxerStarted) {
                    int outIdx = codec.dequeueOutputBuffer(info, 10_000);
                    if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        trackIndex = muxer.addTrack(codec.getOutputFormat());
                        muxer.start();
                        muxerStarted = true;
                    } else if (outIdx >= 0) {
                        codec.releaseOutputBuffer(outIdx, false);
                    }
                }
            }

            codec.signalEndOfInputStream();
            for (int spin = 0; spin < 60; spin++) {
                int outIdx = codec.dequeueOutputBuffer(info, 10_000);
                if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED && !muxerStarted) {
                    trackIndex = muxer.addTrack(codec.getOutputFormat());
                    muxer.start();
                    muxerStarted = true;
                } else if (outIdx >= 0) {
                    ByteBuffer buf = codec.getOutputBuffer(outIdx);
                    if (buf != null && info.size > 0 && muxerStarted &&
                        (info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0) {
                        buf.position(info.offset);
                        buf.limit(info.offset + info.size);
                        muxer.writeSampleData(trackIndex, buf, info);
                    }
                    codec.releaseOutputBuffer(outIdx, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) break;
                }
            }

            return "تم تصدير MP4: " + outFile.length() + " بايت";
        } catch (Exception e) {
            if (outFile.exists()) outFile.delete();
            return "فشل التصدير: " + e.getMessage();
        } finally {
            if (inputSurface != null) try { inputSurface.release(); } catch (Exception ignored) {}
            if (codec != null) try { codec.stop(); codec.release(); } catch (Exception ignored) {}
            if (muxer != null) {
                if (muxerStarted) try { muxer.stop(); } catch (Exception ignored) {}
                try { muxer.release(); } catch (Exception ignored) {}
            }
        }
    }

    private static void drain(MediaCodec codec, MediaMuxer muxer, MediaCodec.BufferInfo info,
                              boolean eos, int trackIndex, boolean muxerStarted) {
        if (!muxerStarted) return;
        int outIdx = codec.dequeueOutputBuffer(info, 0);
        while (outIdx >= 0) {
            ByteBuffer buf = codec.getOutputBuffer(outIdx);
            if (buf != null && info.size > 0 &&
                (info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0) {
                buf.position(info.offset);
                buf.limit(info.offset + info.size);
                muxer.writeSampleData(trackIndex, buf, info);
            }
            codec.releaseOutputBuffer(outIdx, false);
            if (eos && (info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) break;
            outIdx = codec.dequeueOutputBuffer(info, 0);
        }
    }
}
