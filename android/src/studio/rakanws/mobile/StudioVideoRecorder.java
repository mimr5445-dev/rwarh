package studio.rakanws.mobile;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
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
 * Zero-permission H.264 MP4 + AAC-LC Audio + Cinematic Letterbox/RTL Subtitle recorder (v3.1.19 / Engine 25.0).
 * - Supports 360p Fast (640x360) and 720p HD (1280x720)
 * - Uses COLOR_FormatYUV420Flexible (Image.getPlanes()) for universal device compatibility
 * - Muxes synchronized AAC-LC audio directly from WAV PCM16 when provided (graceful video-only fallback)
 * - Optionally burns crisp 2.39:1 letterbox bars, Arabic subtitle caption, speaker badge & Rakan WS watermark
 */
public final class StudioVideoRecorder {
  private static final int FPS = 20;
  private static final int MAX_FRAMES = 600; // 30s safety cap
  private static final int AAC_BITRATE = 96_000;

  private final File outputFile;
  private int outW = 640;
  private int outH = 360;
  private int videoBitrate = 1_800_000;

  private boolean burnOverlay = false;
  private int barH = 0;
  private int[] subtitleStripPixels;
  private int subtitleStripH = 0;
  private int[] watermarkPixels;
  private int watermarkW = 0, watermarkH = 0;

  private MediaCodec videoCodec;
  private MediaCodec audioCodec;
  private MediaMuxer muxer;
  private int videoTrack = -1;
  private int audioTrack = -1;
  private boolean hasAudio = false;
  private boolean videoFmtReady = false;
  private boolean audioFmtReady = false;
  private boolean muxerStarted = false;
  private boolean active = false;

  private int framesEncoded = 0;
  private long lastCaptureNs = 0L;
  private long audioSamplesFed = 0L;
  private short[] pcmSamples;
  private int pcmSampleRate = 16000;

  private int srcW = 0, srcH = 0;
  private ByteBuffer readBuf;
  private byte[] readBytes;
  private final MediaCodec.BufferInfo vBufInfo = new MediaCodec.BufferInfo();
  private final MediaCodec.BufferInfo aBufInfo = new MediaCodec.BufferInfo();

  public StudioVideoRecorder(Context ctx) {
    this.outputFile = new File(ctx.getCacheDir(), "rakan_studio_capture.mp4");
  }

  public File getOutputFile() {
    return outputFile;
  }

  public int getFramesEncoded() {
    return framesEncoded;
  }

  public boolean hasAudioTrack() {
    return hasAudio;
  }

  public boolean isActive() {
    return active;
  }

  public boolean start(boolean hd720, WavLipSyncHelper.DecodedPcm audioPcm,
                       boolean cinematicOverlay, String speakerBadge, String subtitleText) {
    try {
      if (outputFile.exists()) outputFile.delete();
      outW = hd720 ? 1280 : 640;
      outH = hd720 ? 720 : 360;
      videoBitrate = hd720 ? 4_200_000 : 1_800_000;

      buildCinematicOverlay(cinematicOverlay, speakerBadge, subtitleText);

      MediaFormat vFmt = MediaFormat.createVideoFormat("video/avc", outW, outH);
      vFmt.setInteger(MediaFormat.KEY_COLOR_FORMAT,
          MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible);
      vFmt.setInteger(MediaFormat.KEY_BIT_RATE, videoBitrate);
      vFmt.setInteger(MediaFormat.KEY_FRAME_RATE, FPS);
      vFmt.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1);

      videoCodec = MediaCodec.createEncoderByType("video/avc");
      videoCodec.configure(vFmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
      videoCodec.start();

      // Optional AAC-LC audio track synchronized to the exact WAV Lip Sync PCM
      hasAudio = false;
      audioCodec = null;
      pcmSamples = null;
      audioSamplesFed = 0L;
      if (audioPcm != null && audioPcm.samples != null && audioPcm.samples.length > 256) {
        try {
          MediaFormat aFmt = MediaFormat.createAudioFormat("audio/mp4a-latm", audioPcm.sampleRate, 1);
          aFmt.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
          aFmt.setInteger(MediaFormat.KEY_BIT_RATE, AAC_BITRATE);
          aFmt.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
          audioCodec = MediaCodec.createEncoderByType("audio/mp4a-latm");
          audioCodec.configure(aFmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
          audioCodec.start();
          pcmSamples = audioPcm.samples;
          pcmSampleRate = audioPcm.sampleRate;
          hasAudio = true;
        } catch (Throwable ignored) {
          if (audioCodec != null) {
            try { audioCodec.release(); } catch (Throwable ignored2) {}
            audioCodec = null;
          }
          hasAudio = false;
        }
      }

      muxer = new MediaMuxer(outputFile.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
      videoTrack = -1;
      audioTrack = -1;
      videoFmtReady = false;
      audioFmtReady = false;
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

  /** Pre-renders cinematic bottom subtitle strip & top Rakan WS watermark once at recording start. */
  private void buildCinematicOverlay(boolean enabled, String speakerBadge, String subtitleText) {
    burnOverlay = enabled;
    barH = 0;
    subtitleStripPixels = null;
    subtitleStripH = 0;
    watermarkPixels = null;
    watermarkW = 0;
    watermarkH = 0;
    if (!enabled) return;
    try {
      barH = Math.max(24, (int) (outH * 0.115f)) & ~1;
      subtitleStripH = barH + Math.max(22, (int) (outH * 0.085f));
      if (subtitleStripH > outH / 2) subtitleStripH = outH / 2;

      Bitmap subBmp = Bitmap.createBitmap(outW, subtitleStripH, Bitmap.Config.ARGB_8888);
      Canvas sc = new Canvas(subBmp);
      sc.drawColor(Color.TRANSPARENT);
      Paint barPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
      barPaint.setColor(0xFF05070B);
      sc.drawRect(0, subtitleStripH - barH, outW, subtitleStripH, barPaint);

      String line = (subtitleText != null) ? subtitleText.trim() : "";
      String spk = (speakerBadge != null) ? speakerBadge.trim() : "";
      if (!line.isEmpty() || !spk.isEmpty()) {
        Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        textPaint.setTextAlign(Paint.Align.CENTER);
        float mainSize = outH * 0.042f;
        textPaint.setTextSize(mainSize);
        textPaint.setColor(0xFFFFFFFF);
        textPaint.setShadowLayer(4f, 0f, 1.5f, 0xFF000000);
        float baseY = subtitleStripH - (barH * 0.30f);
        if (!line.isEmpty()) {
          String drawLine = line.length() > 70 ? line.substring(0, 70) + "…" : line;
          sc.drawText(drawLine, outW * 0.5f, baseY, textPaint);
        }
        if (!spk.isEmpty()) {
          Paint bPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
          float bSize = outH * 0.028f;
          bPaint.setTextSize(bSize);
          float bw = bPaint.measureText(spk) + outW * 0.032f;
          float bh = bSize * 1.65f;
          float bx = (outW - bw) * 0.5f;
          float by = subtitleStripH - barH - bh - 4f;
          Paint pill = new Paint(Paint.ANTI_ALIAS_FLAG);
          pill.setColor(0xCC0F172A);
          sc.drawRoundRect(new RectF(bx, by, bx + bw, by + bh), bh * 0.5f, bh * 0.5f, pill);
          bPaint.setColor(0xFFF5C542);
          bPaint.setTextAlign(Paint.Align.CENTER);
          sc.drawText(spk, outW * 0.5f, by + bh * 0.72f, bPaint);
        }
      }
      subtitleStripPixels = new int[outW * subtitleStripH];
      subBmp.getPixels(subtitleStripPixels, 0, outW, 0, 0, outW, subtitleStripH);
      subBmp.recycle();

      watermarkW = Math.min(outW / 3, (int) (outW * 0.24f));
      watermarkH = barH;
      Bitmap wmBmp = Bitmap.createBitmap(watermarkW, watermarkH, Bitmap.Config.ARGB_8888);
      Canvas wc = new Canvas(wmBmp);
      wc.drawColor(0xFF05070B);
      Paint wp = new Paint(Paint.ANTI_ALIAS_FLAG);
      wp.setColor(0xCCF5C542);
      wp.setTextSize(outH * 0.026f);
      wp.setFakeBoldText(true);
      wc.drawText("RAKAN WS · STUDIO", watermarkW * 0.08f, watermarkH * 0.64f, wp);
      watermarkPixels = new int[watermarkW * watermarkH];
      wmBmp.getPixels(watermarkPixels, 0, watermarkW, 0, 0, watermarkW, watermarkH);
      wmBmp.recycle();
    } catch (Throwable ignored) {
      burnOverlay = false;
      barH = 0;
      subtitleStripPixels = null;
      watermarkPixels = null;
    }
  }

  private void maybeStartMuxer() {
    if (muxerStarted || muxer == null) return;
    if (videoFmtReady && (!hasAudio || audioFmtReady)) {
      muxer.start();
      muxerStarted = true;
    }
  }

  /** Must be called on the GL thread during onDrawFrame(). */
  public void captureGlFrame(int viewportW, int viewportH, long nowNs) {
    if (!active || videoCodec == null || viewportW <= 0 || viewportH <= 0) return;
    if (framesEncoded >= MAX_FRAMES) return;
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

      int inIdx = videoCodec.dequeueInputBuffer(8000L);
      if (inIdx < 0) return;
      Image img = videoCodec.getInputImage(inIdx);
      if (img != null) {
        fillYuvImageFromRgba(img, readBytes, srcW, srcH);
        img.close();
      }
      long videoPtsUs = (framesEncoded * 1_000_000L) / FPS;
      videoCodec.queueInputBuffer(inIdx, 0, (outW * outH * 3) / 2, videoPtsUs, 0);
      framesEncoded++;

      // Lockstep AAC PCM feed keeping audio track aligned to videoPtsUs
      if (hasAudio && audioCodec != null && pcmSamples != null) {
        long targetSamples = ((framesEncoded * 1_000_000L) / FPS) * pcmSampleRate / 1_000_000L;
        feedAudioUpTo(targetSamples);
      }
      drainVideo(false);
      if (hasAudio) drainAudio(false);
    } catch (Throwable ignored) {}
  }

  private void feedAudioUpTo(long targetSamples) {
    int guard = 0;
    while (audioSamplesFed < targetSamples && guard < 12) {
      guard++;
      int aIn = audioCodec.dequeueInputBuffer(2000L);
      if (aIn < 0) break;
      ByteBuffer buf = audioCodec.getInputBuffer(aIn);
      if (buf == null) break;
      buf.clear();
      int maxSamples = Math.min(buf.remaining() / 2, 1024);
      int count = (int) Math.min(maxSamples, targetSamples - audioSamplesFed);
      if (count <= 0) {
        audioCodec.queueInputBuffer(aIn, 0, 0, (audioSamplesFed * 1_000_000L) / pcmSampleRate, 0);
        break;
      }
      long ptsUs = (audioSamplesFed * 1_000_000L) / pcmSampleRate;
      buf.order(ByteOrder.LITTLE_ENDIAN);
      for (int i = 0; i < count; i++) {
        int idx = (int) ((audioSamplesFed + i) % pcmSamples.length);
        buf.putShort(pcmSamples[idx]);
      }
      audioCodec.queueInputBuffer(aIn, 0, count * 2, ptsUs, 0);
      audioSamplesFed += count;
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
    int subStartY = outH - subtitleStripH;

    for (int y = 0; y < outH; y++) {
      int sy = sh - 1 - (y * sh) / outH;
      if (sy < 0) sy = 0; else if (sy >= sh) sy = sh - 1;
      int rowOff = sy * sw;
      int yBase = y * yRow;
      int uvY = y >> 1;
      boolean topBar = burnOverlay && y < barH;
      boolean inSubStrip = burnOverlay && subtitleStripPixels != null && y >= subStartY;
      int stripRow = inSubStrip ? (y - subStartY) * outW : 0;

      for (int x = 0; x < outW; x++) {
        int r, g, b;
        if (topBar) {
          if (watermarkPixels != null && x < watermarkW) {
            int argb = watermarkPixels[y * watermarkW + x];
            r = (argb >> 16) & 0xFF;
            g = (argb >> 8) & 0xFF;
            b = argb & 0xFF;
          } else {
            r = 5; g = 7; b = 11;
          }
        } else {
          int sx = (x * sw) / outW;
          int pOff = (rowOff + sx) << 2;
          r = rgba[pOff] & 0xFF;
          g = rgba[pOff + 1] & 0xFF;
          b = rgba[pOff + 2] & 0xFF;
          if (inSubStrip) {
            int argb = subtitleStripPixels[stripRow + x];
            int alpha = (argb >>> 24) & 0xFF;
            if (alpha > 0) {
              int sr = (argb >> 16) & 0xFF;
              int sg = (argb >> 8) & 0xFF;
              int sb = argb & 0xFF;
              if (alpha >= 250) {
                r = sr; g = sg; b = sb;
              } else {
                int inv = 255 - alpha;
                r = (sr * alpha + r * inv) >> 8;
                g = (sg * alpha + g * inv) >> 8;
                b = (sb * alpha + b * inv) >> 8;
              }
            }
          }
        }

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

  private void drainVideo(boolean eos) {
    if (videoCodec == null || muxer == null) return;
    if (eos) {
      try {
        int inIdx = videoCodec.dequeueInputBuffer(20000L);
        if (inIdx >= 0) {
          long ptsUs = (framesEncoded * 1_000_000L) / FPS;
          videoCodec.queueInputBuffer(inIdx, 0, 0, ptsUs, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
        }
      } catch (Throwable ignored) {}
    }
    int attempts = 0;
    while (attempts < 120) {
      attempts++;
      int outIdx = videoCodec.dequeueOutputBuffer(vBufInfo, eos ? 15000L : 0L);
      if (outIdx == MediaCodec.INFO_TRY_AGAIN_LATER) {
        if (!eos) break;
      } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        if (!videoFmtReady) {
          videoTrack = muxer.addTrack(videoCodec.getOutputFormat());
          videoFmtReady = true;
          maybeStartMuxer();
        }
      } else if (outIdx >= 0) {
        ByteBuffer enc = videoCodec.getOutputBuffer(outIdx);
        if ((vBufInfo.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) vBufInfo.size = 0;
        if (enc != null && vBufInfo.size > 0 && muxerStarted) {
          enc.position(vBufInfo.offset);
          enc.limit(vBufInfo.offset + vBufInfo.size);
          muxer.writeSampleData(videoTrack, enc, vBufInfo);
        }
        videoCodec.releaseOutputBuffer(outIdx, false);
        if ((vBufInfo.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) break;
      }
    }
  }

  private void drainAudio(boolean eos) {
    if (audioCodec == null || muxer == null) return;
    if (eos) {
      try {
        int inIdx = audioCodec.dequeueInputBuffer(20000L);
        if (inIdx >= 0) {
          long ptsUs = (audioSamplesFed * 1_000_000L) / pcmSampleRate;
          audioCodec.queueInputBuffer(inIdx, 0, 0, ptsUs, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
        }
      } catch (Throwable ignored) {}
    }
    int attempts = 0;
    while (attempts < 120) {
      attempts++;
      int outIdx = audioCodec.dequeueOutputBuffer(aBufInfo, eos ? 15000L : 0L);
      if (outIdx == MediaCodec.INFO_TRY_AGAIN_LATER) {
        if (!eos) break;
      } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        if (!audioFmtReady) {
          audioTrack = muxer.addTrack(audioCodec.getOutputFormat());
          audioFmtReady = true;
          maybeStartMuxer();
        }
      } else if (outIdx >= 0) {
        ByteBuffer enc = audioCodec.getOutputBuffer(outIdx);
        if ((aBufInfo.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) aBufInfo.size = 0;
        if (enc != null && aBufInfo.size > 0 && muxerStarted) {
          enc.position(aBufInfo.offset);
          enc.limit(aBufInfo.offset + aBufInfo.size);
          muxer.writeSampleData(audioTrack, enc, aBufInfo);
        }
        audioCodec.releaseOutputBuffer(outIdx, false);
        if ((aBufInfo.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) break;
      }
    }
  }

  public File stopAndFinish() {
    if (!active) return null;
    active = false;
    try {
      if (hasAudio) drainAudio(true);
      drainVideo(true);
    } catch (Throwable ignored) {}
    boolean ok = muxerStarted && framesEncoded > 0;
    abortQuietly();
    return (ok && outputFile.isFile() && outputFile.length() > 1024L) ? outputFile : null;
  }

  public void abortQuietly() {
    active = false;
    if (videoCodec != null) {
      try { videoCodec.stop(); } catch (Throwable ignored) {}
      try { videoCodec.release(); } catch (Throwable ignored) {}
      videoCodec = null;
    }
    if (audioCodec != null) {
      try { audioCodec.stop(); } catch (Throwable ignored) {}
      try { audioCodec.release(); } catch (Throwable ignored) {}
      audioCodec = null;
    }
    if (muxer != null) {
      if (muxerStarted) {
        try { muxer.stop(); } catch (Throwable ignored) {}
      }
      try { muxer.release(); } catch (Throwable ignored) {}
      muxer = null;
    }
    muxerStarted = false;
    videoFmtReady = false;
    audioFmtReady = false;
    videoTrack = -1;
    audioTrack = -1;
    hasAudio = false;
  }
}
