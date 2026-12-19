package studio.rakanws.mobile;

import android.content.Context;
import android.media.Image;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.opengl.GLES30;
import java.io.File;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Zero-permission H.264 MP4 viewport recorder using Android MediaCodec + MediaMuxer
 * with COLOR_FormatYUV420Flexible (Image.getPlanes()) for universal device compatibility
 * across Snapdragon (SM-N986U), Exynos, and MediaTek without external codecs or permissions.
 */
public final class StudioVideoRecorder {
  public static final int OUT_WIDTH = 640;
  public static final int OUT_HEIGHT = 360;
  private static final int FPS = 20;
  private static final int BITRATE = 1_800_000;
  private static final int MAX_FRAMES = 600; // 30s safety cap

  private final File outputFile;
  private MediaCodec codec;
  private MediaMuxer muxer;
  private int trackIndex = -1;
  private boolean muxerStarted = false;
  private boolean active = false;
  private int framesEncoded = 0;
  private long lastCaptureNs = 0L;
  private int srcW = 0, srcH = 0;
  private ByteBuffer readBuf;
  private byte[] readBytes;
  private final MediaCodec.BufferInfo bufInfo = new MediaCodec.BufferInfo();

  public StudioVideoRecorder(Context ctx) {
    this.outputFile = new File(ctx.getCacheDir(), "rakan_studio_capture.mp4");
  }

  public File getOutputFile() {
    return outputFile;
  }

  public int getFramesEncoded() {
    return framesEncoded;
  }

  public boolean isActive() {
    return active;
  }

  public boolean start() {
    try {
      if (outputFile.exists()) outputFile.delete();
      MediaFormat fmt = MediaFormat.createVideoFormat("video/avc", OUT_WIDTH, OUT_HEIGHT);
      fmt.setInteger(MediaFormat.KEY_COLOR_FORMAT,
          MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible);
      fmt.setInteger(MediaFormat.KEY_BIT_RATE, BITRATE);
      fmt.setInteger(MediaFormat.KEY_FRAME_RATE, FPS);
      fmt.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1);

      codec = MediaCodec.createEncoderByType("video/avc");
      codec.configure(fmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
      codec.start();

      muxer = new MediaMuxer(outputFile.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
      trackIndex = -1;
      muxerStarted = false;
      framesEncoded = 0;
      lastCaptureNs = 0L;
      active = true;
      return true;
    } catch (Throwable ignored) {
      abortQuietly();
      return false;
    }
  }

  /** Must be called on the GL thread during onDrawFrame(). */
  public void captureGlFrame(int viewportW, int viewportH, long nowNs) {
    if (!active || codec == null || viewportW <= 0 || viewportH <= 0) return;
    if (framesEncoded >= MAX_FRAMES) return;
    // Throttle cleanly to target FPS (~50 ms per captured frame)
    if (lastCaptureNs != 0L && (nowNs - lastCaptureNs) < (1_000_000_000L / FPS)) return;
    lastCaptureNs = nowNs;

    try {
      if (readBuf == null || srcW != viewportW || srcH != viewportH) {
        srcW = viewportW;
        srcH = viewportH;
        int sz = srcW * srcH * 4;
        readBuf = ByteBuffer.allocateDirect(sz);
        readBuf.order(ByteOrder.nativeOrder());
        readBytes = new byte[sz];
      }
      readBuf.clear();
      GLES30.glReadPixels(0, 0, srcW, srcH, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, readBuf);
      readBuf.position(0);
      readBuf.get(readBytes, 0, readBytes.length);

      int inIdx = codec.dequeueInputBuffer(8000L);
      if (inIdx < 0) return;
      Image img = codec.getInputImage(inIdx);
      if (img != null) {
        fillYuvImageFromRgba(img, readBytes, srcW, srcH);
        img.close();
      }
      long ptsUs = (framesEncoded * 1_000_000L) / FPS;
      codec.queueInputBuffer(inIdx, 0, (OUT_WIDTH * OUT_HEIGHT * 3) / 2, ptsUs, 0);
      framesEncoded++;
      drain(false);
    } catch (Throwable ignored) {
      // Keep GL rendering smooth if one frame encounters encoder pressure
    }
  }

  private void fillYuvImageFromRgba(Image img, byte[] rgba, int sw, int sh) {
    Image.Plane[] planes = img.getPlanes();
    ByteBuffer yBuf = planes[0].getBuffer();
    ByteBuffer uBuf = planes[1].getBuffer();
    ByteBuffer vBuf = planes[2].getBuffer();
    int yRow = planes[0].getRowStride(), yPix = planes[0].getPixelStride();
    int uRow = planes[1].getRowStride(), uPix = planes[1].getPixelStride();
    int vRow = planes[2].getRowStride(), vPix = planes[2].getPixelStride();

    for (int y = 0; y < OUT_HEIGHT; y++) {
      // Flip vertically because OpenGL origin is bottom-left
      int sy = sh - 1 - (y * sh) / OUT_HEIGHT;
      if (sy < 0) sy = 0; else if (sy >= sh) sy = sh - 1;
      int rowOff = sy * sw;
      int yBase = y * yRow;
      int uvY = y >> 1;
      for (int x = 0; x < OUT_WIDTH; x++) {
        int sx = (x * sw) / OUT_WIDTH;
        int pOff = (rowOff + sx) << 2;
        int r = rgba[pOff] & 0xFF;
        int g = rgba[pOff + 1] & 0xFF;
        int b = rgba[pOff + 2] & 0xFF;

        int Y = ((66 * r + 129 * g + 25 * b + 128) >> 8) + 16;
        if (Y < 0) Y = 0; else if (Y > 255) Y = 255;
        yBuf.put(yBase + x * yPix, (byte) Y);

        if ((y & 1) == 0 && (x & 1) == 0) {
          int U = ((-38 * r - 74 * g + 112 * b + 128) >> 8) + 128;
          int V = ((112 * r - 94 * g - 18 * b + 128) >> 8) + 128;
          if (U < 0) U = 0; else if (U > 255) U = 255;
          if (V < 0) V = 0; else if (V > 255) V = 255;
          int uvX = x >> 1;
          uBuf.put(uvY * uRow + uvX * uPix, (byte) U);
          vBuf.put(uvY * vRow + uvX * vPix, (byte) V);
        }
      }
    }
  }

  private void drain(boolean eos) {
    if (codec == null || muxer == null) return;
    if (eos) {
      try {
        int inIdx = codec.dequeueInputBuffer(20000L);
        if (inIdx >= 0) {
          long ptsUs = (framesEncoded * 1_000_000L) / FPS;
          codec.queueInputBuffer(inIdx, 0, 0, ptsUs, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
        }
      } catch (Throwable ignored) {}
    }
    int attempts = 0;
    while (attempts < 120) {
      attempts++;
      int outIdx = codec.dequeueOutputBuffer(bufInfo, eos ? 15000L : 0L);
      if (outIdx == MediaCodec.INFO_TRY_AGAIN_LATER) {
        if (!eos) break;
      } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        if (!muxerStarted) {
          trackIndex = muxer.addTrack(codec.getOutputFormat());
          muxer.start();
          muxerStarted = true;
        }
      } else if (outIdx >= 0) {
        ByteBuffer enc = codec.getOutputBuffer(outIdx);
        if ((bufInfo.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) {
          bufInfo.size = 0;
        }
        if (enc != null && bufInfo.size > 0 && muxerStarted) {
          enc.position(bufInfo.offset);
          enc.limit(bufInfo.offset + bufInfo.size);
          muxer.writeSampleData(trackIndex, enc, bufInfo);
        }
        codec.releaseOutputBuffer(outIdx, false);
        if ((bufInfo.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) break;
      }
    }
  }

  public File stopAndFinish() {
    if (!active) return null;
    active = false;
    try {
      drain(true);
    } catch (Throwable ignored) {}
    boolean ok = muxerStarted && framesEncoded > 0;
    abortQuietly();
    return (ok && outputFile.isFile() && outputFile.length() > 1024L) ? outputFile : null;
  }

  public void abortQuietly() {
    active = false;
    if (codec != null) {
      try { codec.stop(); } catch (Throwable ignored) {}
      try { codec.release(); } catch (Throwable ignored) {}
      codec = null;
    }
    if (muxer != null) {
      if (muxerStarted) {
        try { muxer.stop(); } catch (Throwable ignored) {}
      }
      try { muxer.release(); } catch (Throwable ignored) {}
      muxer = null;
    }
    muxerStarted = false;
    trackIndex = -1;
  }
}
