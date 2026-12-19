package studio.rakanws.mobile;

import android.app.ActivityManager;
import android.content.Context;
import android.graphics.Color;
import android.opengl.GLES30;
import android.os.Debug;

/**
 * Shared GLES 3.0 shaders (procedural PBR micro-detail + ACES + 1024x1024 PCF Shadow Map),
 * color utilities, and real device FPS/RAM telemetry monitor.
 */
final class StudioShaderHelper {
  static final int SHADOW_SIZE = 1024;
  static final String[] VISEME_NAMES = {
      "Sil", "PP", "FF", "TH", "DD", "KK", "CH", "SS", "NN", "RR", "AA", "EE", "IH", "OH", "OU"
  };

  static final String VS_SHADOW =
      "#version 300 es\n" +
      "precision highp float;\n" +
      "uniform mat4 uLightVp;\n" +
      "uniform mat4 uModel;\n" +
      "layout(location = 0) in vec3 aPos;\n" +
      "void main() {\n" +
      "  gl_Position = uLightVp * uModel * vec4(aPos, 1.0);\n" +
      "}\n";

  static final String FS_SHADOW =
      "#version 300 es\n" +
      "precision mediump float;\n" +
      "void main() {}\n";

  // 36-Bone X-Ray Skeleton Network shader (octahedral diamonds colored by anatomical group)
  static final String VS_RIG =
      "#version 300 es\n" +
      "precision highp float;\n" +
      "uniform mat4 uModel;\n" +
      "uniform mat4 uViewProj;\n" +
      "layout(location = 0) in vec3 aPos;\n" +
      "layout(location = 1) in vec3 aNorm;\n" +
      "layout(location = 2) in float aGroup;\n" +
      "out vec3 vNorm;\n" +
      "out float vGroup;\n" +
      "void main() {\n" +
      "  vNorm = normalize(mat3(uModel) * aNorm);\n" +
      "  vGroup = aGroup;\n" +
      "  gl_Position = uViewProj * uModel * vec4(aPos, 1.0);\n" +
      "}\n";

  static final String FS_RIG =
      "#version 300 es\n" +
      "precision mediump float;\n" +
      "in vec3 vNorm;\n" +
      "in float vGroup;\n" +
      "uniform float uAlpha;\n" +
      "out vec4 fragColor;\n" +
      "void main() {\n" +
      "  int g = int(floor(vGroup + 0.5));\n" +
      "  vec3 base = vec3(0.96, 0.77, 0.26);\n" +       // 0: Spine/Core gold
      "  if (g == 1) base = vec3(0.22, 0.74, 0.97);\n" + // 1: Arms/Fingers cyan
      "  else if (g == 2) base = vec3(0.20, 0.83, 0.60);\n" + // 2: Legs/Toes emerald
      "  else if (g == 3) base = vec3(0.65, 0.55, 0.98);\n" + // 3: Head/Jaw/Eyes violet
      "  else if (g == 4) base = vec3(0.98, 0.57, 0.24);\n" + // 4: Secondary physics hair/cloth amber
      "  float lit = 0.42 + 0.58 * abs(dot(normalize(vNorm), normalize(vec3(0.45, 0.8, 0.5))));\n" +
      "  fragColor = vec4(base * lit + base * 0.18, uAlpha);\n" +
      "}\n";

  // Smooth mesh PBR shader: procedural fabric weave, skin pores/blush, hair anisotropy, PCF shadow, ACES
  static final String VS_SMOOTH =
      "#version 300 es\n" +
      "precision highp float;\n" +
      "uniform mat4 uModel;\n" +
      "uniform mat4 uViewProj;\n" +
      "uniform mat4 uLightVp;\n" +
      "layout(location = 0) in vec3 aPos;\n" +
      "layout(location = 1) in vec3 aNorm;\n" +
      "layout(location = 2) in float aMatId;\n" +
      "out vec3 vWorldPos;\n" +
      "out vec3 vWorldNorm;\n" +
      "out vec3 vLocalPos;\n" +
      "out vec4 vShadowCoord;\n" +
      "out float vMatId;\n" +
      "void main() {\n" +
      "  vec4 wp = uModel * vec4(aPos, 1.0);\n" +
      "  vWorldPos = wp.xyz;\n" +
      "  vLocalPos = aPos;\n" +
      "  vWorldNorm = normalize(mat3(uModel) * aNorm);\n" +
      "  vShadowCoord = uLightVp * wp;\n" +
      "  vMatId = aMatId;\n" +
      "  gl_Position = uViewProj * wp;\n" +
      "}\n";

  static final String FS_SMOOTH =
      "#version 300 es\n" +
      "precision mediump float;\n" +
      "in vec3 vWorldPos;\n" +
      "in vec3 vWorldNorm;\n" +
      "in vec3 vLocalPos;\n" +
      "in vec4 vShadowCoord;\n" +
      "in float vMatId;\n" +
      "uniform sampler2D uShadowMap;\n" +
      "uniform float uShadowEnabled;\n" +
      "uniform vec3 uCameraPos;\n" +
      "uniform vec3 uKeyDir;\n" +
      "uniform vec3 uKeyColor;\n" +
      "uniform vec3 uFillDir;\n" +
      "uniform vec3 uFillColor;\n" +
      "uniform vec3 uRimColor;\n" +
      "uniform vec3 uGroundBounce;\n" +
      "uniform vec3 uMatColor0;\n" +
      "uniform vec3 uMatColor1;\n" +
      "uniform vec3 uMatColor2;\n" +
      "uniform vec3 uMatColor3;\n" +
      "uniform vec3 uMatColor4;\n" +
      "uniform vec3 uMatColor5;\n" +
      "uniform vec3 uMatColor6;\n" +
      "uniform vec3 uMatColor7;\n" +
      "uniform vec3 uMatColor8;\n" +
      "uniform vec3 uMatColor9;\n" +
      "uniform vec3 uMatColor10;\n" +
      "uniform float uTopRough;\n" +
      "uniform float uTopMetal;\n" +
      "out vec4 fragColor;\n" +
      "void getMat(int id, out vec3 alb, out float rough, out float metal, out float sss) {\n" +
      "  if (id == 0) { alb = uMatColor0; rough = 0.44; metal = 0.0; sss = 0.78; }\n" +
      "  else if (id == 1) { alb = uMatColor1; rough = 0.34; metal = 0.12; sss = 0.14; }\n" +
      "  else if (id == 2) { alb = uMatColor2; rough = uTopRough; metal = uTopMetal; sss = 0.0; }\n" +
      "  else if (id == 3) { alb = uMatColor3; rough = 0.80; metal = 0.0; sss = 0.0; }\n" +
      "  else if (id == 4) { alb = uMatColor4; rough = 0.46; metal = 0.06; sss = 0.0; }\n" +
      "  else if (id == 5) { alb = uMatColor5; rough = 0.12; metal = 0.0; sss = 0.16; }\n" +
      "  else if (id == 6) { alb = uMatColor6; rough = 0.08; metal = 0.0; sss = 0.0; }\n" +
      "  else if (id == 7) { alb = uMatColor7; rough = 0.54; metal = 0.0; sss = 0.0; }\n" +
      "  else if (id == 8) { alb = uMatColor8; rough = 0.90; metal = 0.0; sss = 0.0; }\n" +
      "  else if (id == 9) { alb = uMatColor9; rough = 0.30; metal = 0.0; sss = 0.52; }\n" +
      "  else { alb = uMatColor10; rough = 0.28; metal = 0.65; sss = 0.0; }\n" +
      "}\n" +
      "float calcShadow(vec4 sc, float ndl) {\n" +
      "  if (uShadowEnabled < 0.5) return 1.0;\n" +
      "  vec3 proj = sc.xyz / max(sc.w, 0.0001);\n" +
      "  proj = proj * 0.5 + 0.5;\n" +
      "  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) return 1.0;\n" +
      "  float bias = max(0.0025 * (1.0 - max(ndl, 0.0)), 0.0012);\n" +
      "  float texel = 1.0 / 1024.0;\n" +
      "  float sum = 0.0;\n" +
      "  for (int x = -1; x <= 1; x++) {\n" +
      "    for (int y = -1; y <= 1; y++) {\n" +
      "      float d = texture(uShadowMap, proj.xy + vec2(float(x), float(y)) * texel).r;\n" +
      "      sum += (proj.z - bias > d) ? 0.38 : 1.0;\n" +
      "    }\n" +
      "  }\n" +
      "  return sum / 9.0;\n" +
      "}\n" +
      "vec3 aces(vec3 x) {\n" +
      "  float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;\n" +
      "  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);\n" +
      "}\n" +
      "void main() {\n" +
      "  int id = int(floor(vMatId + 0.5));\n" +
      "  vec3 alb; float rough; float metal; float sss;\n" +
      "  getMat(id, alb, rough, metal, sss);\n" +
      "  vec3 N = normalize(vWorldNorm);\n" +
      "  // Procedural surface micro-detail (zero texture memory bloat)\n" +
      "  if (id == 0) {\n" +
      "    float pore = sin(vLocalPos.x * 260.0) * sin(vLocalPos.y * 260.0) * sin(vLocalPos.z * 260.0);\n" +
      "    rough = clamp(rough + pore * 0.04, 0.32, 0.62);\n" +
      "    float blush = smoothstep(1.50, 1.66, vLocalPos.y) * smoothstep(0.03, 0.12, vLocalPos.z);\n" +
      "    alb = mix(alb, alb * vec3(1.10, 0.88, 0.84), blush * 0.28);\n" +
      "  } else if (id == 1) {\n" +
      "    float strand = sin(vLocalPos.x * 180.0 + vLocalPos.z * 110.0);\n" +
      "    alb *= (0.93 + 0.09 * strand);\n" +
      "    rough = clamp(rough - 0.08 * strand, 0.22, 0.52);\n" +
      "  } else if (id == 2 || id == 3) {\n" +
      "    float weave = sin(vLocalPos.x * 220.0) * sin(vLocalPos.y * 220.0);\n" +
      "    alb *= (0.96 + 0.04 * weave);\n" +
      "    rough = clamp(rough + 0.06 * weave, 0.18, 0.94);\n" +
      "  } else if (id == 4) {\n" +
      "    float grain = sin(vLocalPos.x * 150.0 + vLocalPos.y * 190.0);\n" +
      "    rough = clamp(rough + 0.06 * grain, 0.30, 0.65);\n" +
      "  }\n" +
      "  vec3 linAlb = pow(max(clamp(alb, 0.0, 1.0), vec3(0.0001)), vec3(2.2));\n" +
      "  vec3 V = normalize(uCameraPos - vWorldPos);\n" +
      "  vec3 L1 = normalize(uKeyDir);\n" +
      "  vec3 L2 = normalize(uFillDir);\n" +
      "  vec3 H1 = normalize(L1 + V);\n" +
      "  float ndl1 = dot(N, L1);\n" +
      "  float shadow = calcShadow(vShadowCoord, ndl1);\n" +
      "  float diff1 = max(ndl1, 0.0) * shadow;\n" +
      "  float diff2 = max(dot(N, L2), 0.0);\n" +
      "  float wrap = clamp((ndl1 + 0.45) / 1.45, 0.0, 1.0);\n" +
      "  vec3 sssCol = vec3(0.95, 0.28, 0.18) * max(0.0, wrap - max(ndl1, 0.0)) * sss * 0.65;\n" +
      "  float specPow = mix(118.0, 10.0, clamp(rough, 0.0, 1.0));\n" +
      "  float specAmt = mix(0.68, 0.05, rough);\n" +
      "  vec3 f0 = mix(vec3(0.04), linAlb, metal);\n" +
      "  vec3 spec1 = f0 * pow(max(dot(N, H1), 0.0001), specPow) * specAmt * 2.2 * shadow;\n" +
      "  float hemi = 0.5 + 0.5 * N.y;\n" +
      "  vec3 ambient = linAlb * mix(uGroundBounce, vec3(0.42, 0.48, 0.60), hemi);\n" +
      "  float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.2);\n" +
      "  vec3 rim = uRimColor * fresnel * (0.35 + 0.45 * max(0.0, N.y + 0.3));\n" +
      "  vec3 diffAlb = linAlb * (1.0 - metal * 0.72);\n" +
      "  vec3 col = ambient + diffAlb * (uKeyColor * diff1 + uFillColor * diff2) + sssCol + spec1 + rim;\n" +
      "  col = aces(col);\n" +
      "  col = pow(max(col, vec3(0.0001)), vec3(1.0 / 2.2));\n" +
      "  fragColor = vec4(col, 1.0);\n" +
      "}\n";

  // Simple lit shader with optional studio grid + 3x3 PCF shadow reception
  static final String VS_SIMPLE =
      "#version 300 es\n" +
      "precision highp float;\n" +
      "uniform mat4 uModel;\n" +
      "uniform mat4 uViewProj;\n" +
      "uniform mat4 uLightVp;\n" +
      "layout(location = 0) in vec3 aPos;\n" +
      "layout(location = 1) in vec3 aNorm;\n" +
      "out vec3 vWorldPos;\n" +
      "out vec3 vWorldNorm;\n" +
      "out vec4 vShadowCoord;\n" +
      "void main() {\n" +
      "  vec4 wp = uModel * vec4(aPos, 1.0);\n" +
      "  vWorldPos = wp.xyz;\n" +
      "  vWorldNorm = normalize(mat3(uModel) * aNorm);\n" +
      "  vShadowCoord = uLightVp * wp;\n" +
      "  gl_Position = uViewProj * wp;\n" +
      "}\n";

  static final String FS_SIMPLE =
      "#version 300 es\n" +
      "precision mediump float;\n" +
      "in vec3 vWorldPos;\n" +
      "in vec3 vWorldNorm;\n" +
      "in vec4 vShadowCoord;\n" +
      "uniform sampler2D uShadowMap;\n" +
      "uniform float uShadowEnabled;\n" +
      "uniform float uGridEnabled;\n" +
      "uniform vec3 uAlbedo;\n" +
      "uniform float uRoughness;\n" +
      "uniform float uAlpha;\n" +
      "uniform vec3 uCameraPos;\n" +
      "uniform vec3 uKeyColor;\n" +
      "uniform vec3 uRimColor;\n" +
      "out vec4 fragColor;\n" +
      "float calcShadow(vec4 sc, float ndl) {\n" +
      "  if (uShadowEnabled < 0.5) return 1.0;\n" +
      "  vec3 proj = sc.xyz / max(sc.w, 0.0001);\n" +
      "  proj = proj * 0.5 + 0.5;\n" +
      "  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) return 1.0;\n" +
      "  float bias = max(0.003 * (1.0 - max(ndl, 0.0)), 0.0015);\n" +
      "  float texel = 1.0 / 1024.0;\n" +
      "  float sum = 0.0;\n" +
      "  for (int x = -1; x <= 1; x++) {\n" +
      "    for (int y = -1; y <= 1; y++) {\n" +
      "      float d = texture(uShadowMap, proj.xy + vec2(float(x), float(y)) * texel).r;\n" +
      "      sum += (proj.z - bias > d) ? 0.30 : 1.0;\n" +
      "    }\n" +
      "  }\n" +
      "  return sum / 9.0;\n" +
      "}\n" +
      "void main() {\n" +
      "  vec3 N = normalize(vWorldNorm);\n" +
      "  vec3 L = normalize(vec3(0.48, 0.72, 0.62));\n" +
      "  vec3 V = normalize(uCameraPos - vWorldPos);\n" +
      "  vec3 H = normalize(L + V);\n" +
      "  float ndl = dot(N, L);\n" +
      "  float shadow = calcShadow(vShadowCoord, ndl);\n" +
      "  vec3 alb = uAlbedo;\n" +
      "  if (uGridEnabled > 0.5) {\n" +
      "    vec2 g = abs(fract(vWorldPos.xz * 2.0 - 0.5) - 0.5);\n" +
      "    float line = smoothstep(0.03, 0.0, min(g.x, g.y));\n" +
      "    float dist = length(vWorldPos.xz);\n" +
      "    float fade = clamp(1.0 - dist * 0.22, 0.0, 1.0);\n" +
      "    alb = mix(alb, alb * 1.65 + vec3(0.06, 0.12, 0.22), line * fade * 0.65);\n" +
      "  }\n" +
      "  float lambert = max(ndl, 0.0) * shadow;\n" +
      "  float specPow = mix(96.0, 12.0, clamp(uRoughness, 0.0, 1.0));\n" +
      "  float spec = pow(max(dot(N, H), 0.0001), specPow) * mix(0.45, 0.05, uRoughness) * shadow;\n" +
      "  float hemi = 0.22 + 0.16 * (0.5 + 0.5 * N.y);\n" +
      "  float rim = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.0) * 0.20;\n" +
      "  vec3 col = alb * (uKeyColor * lambert + hemi) + uRimColor * rim + vec3(spec);\n" +
      "  col = col / (vec3(1.0) + col * 0.18);\n" +
      "  fragColor = vec4(clamp(col, 0.0, 1.0), uAlpha);\n" +
      "}\n";

  static int compile(int type, String src) {
    int s = GLES30.glCreateShader(type);
    GLES30.glShaderSource(s, src);
    GLES30.glCompileShader(s);
    return s;
  }

  static int linkProgram(String vsSrc, String fsSrc) {
    int vs = compile(GLES30.GL_VERTEX_SHADER, vsSrc);
    int fs = compile(GLES30.GL_FRAGMENT_SHADER, fsSrc);
    int p = GLES30.glCreateProgram();
    GLES30.glAttachShader(p, vs);
    GLES30.glAttachShader(p, fs);
    GLES30.glLinkProgram(p);
    GLES30.glDeleteShader(vs);
    GLES30.glDeleteShader(fs);
    return p;
  }

  /** Creates a 1024x1024 depth-only FBO + texture for real PCF soft shadow mapping. Returns {fbo, tex} or {0, 0}. */
  static int[] createShadowFbo() {
    try {
      int[] tex = new int[1];
      GLES30.glGenTextures(1, tex, 0);
      GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex[0]);
      GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_DEPTH_COMPONENT24,
          SHADOW_SIZE, SHADOW_SIZE, 0, GLES30.GL_DEPTH_COMPONENT, GLES30.GL_UNSIGNED_INT, null);
      GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_NEAREST);
      GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_NEAREST);
      GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE);
      GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE);

      int[] fbo = new int[1];
      GLES30.glGenFramebuffers(1, fbo, 0);
      GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo[0]);
      GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT,
          GLES30.GL_TEXTURE_2D, tex[0], 0);
      GLES30.glDrawBuffers(1, new int[] {GLES30.GL_NONE}, 0);
      GLES30.glReadBuffer(GLES30.GL_NONE);
      int status = GLES30.glCheckFramebufferStatus(GLES30.GL_FRAMEBUFFER);
      GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
      if (status != GLES30.GL_FRAMEBUFFER_COMPLETE) {
        GLES30.glDeleteFramebuffers(1, fbo, 0);
        GLES30.glDeleteTextures(1, tex, 0);
        return new int[] {0, 0};
      }
      return new int[] {fbo[0], tex[0]};
    } catch (Throwable ignored) {
      return new int[] {0, 0};
    }
  }

  static void setUniformColor(int loc, int argb) {
    GLES30.glUniform3f(loc, Color.red(argb) / 255f, Color.green(argb) / 255f, Color.blue(argb) / 255f);
  }

  static int darkenColor(int argb, float factor) {
    int r = Math.max(0, Math.min(255, Math.round(Color.red(argb) * factor)));
    int g = Math.max(0, Math.min(255, Math.round(Color.green(argb) * factor)));
    int b = Math.max(0, Math.min(255, Math.round(Color.blue(argb) * factor)));
    return Color.rgb(r, g, b);
  }

  static int blendColor(int a, int b, float t) {
    float it = 1f - t;
    int r = Math.round(Color.red(a) * it + Color.red(b) * t);
    int g = Math.round(Color.green(a) * it + Color.green(b) * t);
    int bl = Math.round(Color.blue(a) * it + Color.blue(b) * t);
    return Color.rgb(r, g, bl);
  }

  /** Lightweight real-time FPS, frame time, C++ build time, and RAM monitor. */
  static final class PerfMonitor {
    private long lastFrameNs = 0L;
    private long accumNs = 0L;
    private int frames = 0;
    volatile float fps = 0f;
    volatile float frameMs = 0f;
    volatile float cppBuildMs = 0f;

    void onFrameStart(long nowNs) {
      if (lastFrameNs != 0L) {
        long dt = nowNs - lastFrameNs;
        accumNs += dt;
        frames++;
        if (accumNs >= 500_000_000L) {
          fps = frames * 1_000_000_000f / Math.max(1L, accumNs);
          frameMs = accumNs / (frames * 1_000_000f);
          accumNs = 0L;
          frames = 0;
        }
      }
      lastFrameNs = nowNs;
    }

    String formatSummary(Context ctx, int verts, int tris, boolean shadowOk) {
      Runtime rt = Runtime.getRuntime();
      float javaUsedMb = (rt.totalMemory() - rt.freeMemory()) / (1024f * 1024f);
      float nativeMb = Debug.getNativeHeapAllocatedSize() / (1024f * 1024f);
      long availMb = 0L;
      try {
        ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
        if (am != null) {
          ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
          am.getMemoryInfo(mi);
          availMb = mi.availMem / (1024L * 1024L);
        }
      } catch (Throwable ignored) {}
      return String.format(
          "%.0f FPS (%.1fms) · C++ %.2fms\nVerts:%d · Tris:%d · Shadow:%s\nJava:%.1fMB · Native:%.1fMB · Free:%dMB",
          fps, frameMs, cppBuildMs, verts, tris, shadowOk ? "PCF1024" : "Disc",
          javaUsedMb, nativeMb, availMb);
    }
  }
}
