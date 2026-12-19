package studio.rakanws.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.opengl.GLES30;
import android.opengl.GLSurfaceView;
import android.opengl.Matrix;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.view.View;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.nio.IntBuffer;
import java.util.List;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/**
 * Native Android Character Editor & Studio (v3.1.13 / Engine 20.1.0-hybrid).
 * Renders the smooth sculpted procedural humanoid mesh from C++20 via JNI
 * (with graceful Java fallback), per-material PBR + Wrap-SSS + ACES tone mapping,
 * 3 studio lighting moods, circular pedestal + contact shadow, real-time Arabic/English
 * Lip Sync via VisemeChannel, pinch-to-zoom + face close-up camera, and zero-permission
 * SAF GLB 2.0 export / validation / UpdateFileProvider sharing.
 */
public final class CharacterEditorActivity extends Activity implements GLSurfaceView.Renderer {
  private static final int REQ_EXPORT_GLB = 4101;
  private static final int REQ_IMPORT_GLB = 4102;
  private static final int MAX_IMPORT_GLB_BYTES = 24 * 1024 * 1024;
  private static final int VERT_FLOATS = 7; // px, py, pz, nx, ny, nz, matId

  private static final String[] VISEME_NAMES = {
      "Sil", "AA", "EE", "OH", "OU", "PP", "FV", "TH", "LN", "SS"
  };

  private static final String[] LIGHTING_LABELS = {"استوديو", "ذهبي", "نيون"};

  // Smooth C++20 mesh shader: per-material PBR + Wrap-SSS + 3-point studio + ACES filmic
  private static final String VS_SMOOTH =
      "#version 300 es\n" +
      "precision highp float;\n" +
      "uniform mat4 uModel;\n" +
      "uniform mat4 uViewProj;\n" +
      "layout(location = 0) in vec3 aPos;\n" +
      "layout(location = 1) in vec3 aNorm;\n" +
      "layout(location = 2) in float aMatId;\n" +
      "out vec3 vWorldPos;\n" +
      "out vec3 vWorldNorm;\n" +
      "out float vMatId;\n" +
      "void main() {\n" +
      "  vec4 wp = uModel * vec4(aPos, 1.0);\n" +
      "  vWorldPos = wp.xyz;\n" +
      "  vWorldNorm = normalize(mat3(uModel) * aNorm);\n" +
      "  vMatId = aMatId;\n" +
      "  gl_Position = uViewProj * wp;\n" +
      "}\n";

  private static final String FS_SMOOTH =
      "#version 300 es\n" +
      "precision mediump float;\n" +
      "in vec3 vWorldPos;\n" +
      "in vec3 vWorldNorm;\n" +
      "in float vMatId;\n" +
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
      "  else if (id == 1) { alb = uMatColor1; rough = 0.36; metal = 0.10; sss = 0.14; }\n" +
      "  else if (id == 2) { alb = uMatColor2; rough = uTopRough; metal = uTopMetal; sss = 0.0; }\n" +
      "  else if (id == 3) { alb = uMatColor3; rough = 0.82; metal = 0.0; sss = 0.0; }\n" +
      "  else if (id == 4) { alb = uMatColor4; rough = 0.46; metal = 0.06; sss = 0.0; }\n" +
      "  else if (id == 5) { alb = uMatColor5; rough = 0.30; metal = 0.58; sss = 0.0; }\n" +
      "  else if (id == 6) { alb = uMatColor6; rough = 0.12; metal = 0.0; sss = 0.16; }\n" +
      "  else if (id == 7) { alb = uMatColor7; rough = 0.08; metal = 0.0; sss = 0.0; }\n" +
      "  else if (id == 8) { alb = uMatColor8; rough = 0.32; metal = 0.0; sss = 0.50; }\n" +
      "  else if (id == 9) { alb = uMatColor9; rough = 0.56; metal = 0.0; sss = 0.0; }\n" +
      "  else { alb = uMatColor10; rough = 0.90; metal = 0.0; sss = 0.0; }\n" +
      "}\n" +
      "vec3 aces(vec3 x) {\n" +
      "  float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;\n" +
      "  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);\n" +
      "}\n" +
      "void main() {\n" +
      "  int id = int(floor(vMatId + 0.5));\n" +
      "  vec3 alb; float rough; float metal; float sss;\n" +
      "  getMat(id, alb, rough, metal, sss);\n" +
      "  vec3 linAlb = pow(max(clamp(alb, 0.0, 1.0), vec3(0.0001)), vec3(2.2));\n" +
      "  vec3 N = normalize(vWorldNorm);\n" +
      "  vec3 V = normalize(uCameraPos - vWorldPos);\n" +
      "  vec3 L1 = normalize(uKeyDir);\n" +
      "  vec3 L2 = normalize(uFillDir);\n" +
      "  vec3 H1 = normalize(L1 + V);\n" +
      "  float ndl1 = dot(N, L1);\n" +
      "  float diff1 = max(ndl1, 0.0);\n" +
      "  float diff2 = max(dot(N, L2), 0.0);\n" +
      "  float wrap = clamp((ndl1 + 0.45) / 1.45, 0.0, 1.0);\n" +
      "  vec3 sssCol = vec3(0.95, 0.28, 0.18) * max(0.0, wrap - diff1) * sss * 0.65;\n" +
      "  float specPow = mix(112.0, 10.0, clamp(rough, 0.0, 1.0));\n" +
      "  float specAmt = mix(0.65, 0.05, rough);\n" +
      "  vec3 f0 = mix(vec3(0.04), linAlb, metal);\n" +
      "  vec3 spec1 = f0 * pow(max(dot(N, H1), 0.0001), specPow) * specAmt * 2.2;\n" +
      "  float hemi = 0.5 + 0.5 * N.y;\n" +
      "  vec3 ambient = linAlb * mix(uGroundBounce, vec3(0.40, 0.46, 0.58), hemi);\n" +
      "  float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.2);\n" +
      "  vec3 rim = uRimColor * fresnel * (0.35 + 0.45 * max(0.0, N.y + 0.3));\n" +
      "  vec3 diffAlb = linAlb * (1.0 - metal * 0.72);\n" +
      "  vec3 col = ambient + diffAlb * (uKeyColor * diff1 + uFillColor * diff2) + sssCol + spec1 + rim;\n" +
      "  col = aces(col);\n" +
      "  col = pow(max(col, vec3(0.0001)), vec3(1.0 / 2.2));\n" +
      "  fragColor = vec4(col, 1.0);\n" +
      "}\n";

  // Simple lit shader for pedestal, ring, contact shadow, and Java fallback cubes
  private static final String VS_SIMPLE =
      "#version 300 es\n" +
      "uniform mat4 uModel;\n" +
      "uniform mat4 uViewProj;\n" +
      "layout(location = 0) in vec3 aPos;\n" +
      "layout(location = 1) in vec3 aNorm;\n" +
      "out vec3 vWorldPos;\n" +
      "out vec3 vWorldNorm;\n" +
      "void main() {\n" +
      "  vec4 wp = uModel * vec4(aPos, 1.0);\n" +
      "  vWorldPos = wp.xyz;\n" +
      "  vWorldNorm = normalize(mat3(uModel) * aNorm);\n" +
      "  gl_Position = uViewProj * wp;\n" +
      "}\n";

  private static final String FS_SIMPLE =
      "#version 300 es\n" +
      "precision mediump float;\n" +
      "in vec3 vWorldPos;\n" +
      "in vec3 vWorldNorm;\n" +
      "uniform vec3 uAlbedo;\n" +
      "uniform float uRoughness;\n" +
      "uniform float uAlpha;\n" +
      "uniform vec3 uCameraPos;\n" +
      "uniform vec3 uKeyColor;\n" +
      "uniform vec3 uRimColor;\n" +
      "out vec4 fragColor;\n" +
      "void main() {\n" +
      "  vec3 N = normalize(vWorldNorm);\n" +
      "  vec3 L = normalize(vec3(0.45, 0.78, 0.65));\n" +
      "  vec3 V = normalize(uCameraPos - vWorldPos);\n" +
      "  vec3 H = normalize(L + V);\n" +
      "  float lambert = max(dot(N, L), 0.0);\n" +
      "  float specPow = mix(96.0, 12.0, clamp(uRoughness, 0.0, 1.0));\n" +
      "  float spec = pow(max(dot(N, H), 0.0001), specPow) * mix(0.45, 0.05, uRoughness);\n" +
      "  float hemi = 0.22 + 0.16 * (0.5 + 0.5 * N.y);\n" +
      "  float rim = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.0) * 0.22;\n" +
      "  vec3 col = uAlbedo * (uKeyColor * lambert + hemi) + uRimColor * rim + vec3(spec);\n" +
      "  col = col / (vec3(1.0) + col * 0.18);\n" +
      "  fragColor = vec4(clamp(col, 0.0, 1.0), uAlpha);\n" +
      "}\n";

  // Unit cube: 36 vertices x (px, py, pz, nx, ny, nz) for fallback + accents
  private static final float[] UNIT_BOX = {
      -0.5f,-0.5f, 0.5f,  0, 0, 1,   0.5f,-0.5f, 0.5f,  0, 0, 1,   0.5f, 0.5f, 0.5f,  0, 0, 1,
      -0.5f,-0.5f, 0.5f,  0, 0, 1,   0.5f, 0.5f, 0.5f,  0, 0, 1,  -0.5f, 0.5f, 0.5f,  0, 0, 1,
       0.5f,-0.5f,-0.5f,  0, 0,-1,  -0.5f,-0.5f,-0.5f,  0, 0,-1,  -0.5f, 0.5f,-0.5f,  0, 0,-1,
       0.5f,-0.5f,-0.5f,  0, 0,-1,  -0.5f, 0.5f,-0.5f,  0, 0,-1,   0.5f, 0.5f,-0.5f,  0, 0,-1,
      -0.5f,-0.5f,-0.5f, -1, 0, 0,  -0.5f,-0.5f, 0.5f, -1, 0, 0,  -0.5f, 0.5f, 0.5f, -1, 0, 0,
      -0.5f,-0.5f,-0.5f, -1, 0, 0,  -0.5f, 0.5f, 0.5f, -1, 0, 0,  -0.5f, 0.5f,-0.5f, -1, 0, 0,
       0.5f,-0.5f, 0.5f,  1, 0, 0,   0.5f,-0.5f,-0.5f,  1, 0, 0,   0.5f, 0.5f,-0.5f,  1, 0, 0,
       0.5f,-0.5f, 0.5f,  1, 0, 0,   0.5f, 0.5f,-0.5f,  1, 0, 0,   0.5f, 0.5f, 0.5f,  1, 0, 0,
      -0.5f, 0.5f, 0.5f,  0, 1, 0,   0.5f, 0.5f, 0.5f,  0, 1, 0,   0.5f, 0.5f,-0.5f,  0, 1, 0,
      -0.5f, 0.5f, 0.5f,  0, 1, 0,   0.5f, 0.5f,-0.5f,  0, 1, 0,  -0.5f, 0.5f,-0.5f,  0, 1, 0,
      -0.5f,-0.5f,-0.5f,  0,-1, 0,   0.5f,-0.5f,-0.5f,  0,-1, 0,   0.5f,-0.5f, 0.5f,  0,-1, 0,
      -0.5f,-0.5f,-0.5f,  0,-1, 0,   0.5f,-0.5f, 0.5f,  0,-1, 0,  -0.5f,-0.5f, 0.5f,  0,-1, 0,
  };

  private static final int PEDESTAL_SEGS = 48;
  private static final int[] SKIN_SWATCHES = {0xffe4be9e, 0xffd1a17b, 0xffc69470, 0xff9d6a49, 0xff6b442b};
  private static final int[] HAIR_SWATCHES = {0xff181412, 0xff3b281c, 0xff6d4c32, 0xffa67c52, 0xffcbd5e1};
  private static final int[] CLOTH_SWATCHES = {0xff28466e, 0xff1f2937, 0xff7f1d1d, 0xff14532d, 0xffd97706, 0xffe2e8f0};

  private GLSurfaceView glView;
  private ScaleGestureDetector scaleDetector;
  private CharacterLibraryStore store;
  private CharacterDefinitionModel current;
  private final CharacterDefinitionModel.History history = new CharacterDefinitionModel.History();
  private volatile CharacterDefinitionModel renderDef;
  private volatile boolean lipSyncSpeakingUi = false;
  private volatile String lipSyncVisemeUi = "Sil";
  private boolean dirty = false;
  private long engineHandle = 0L;
  private String nativeVerStr = "Java";
  private volatile int lastNativeTriCount = 0;

  private LinearLayout panelContent;
  private TextView titleLabel;
  private TextView statusLabel;
  private TextView visemeBadge;
  private TextView undoBtn;
  private TextView redoBtn;
  private TextView saveBtn;
  private TextView focusBtn;
  private TextView lightBtn;
  private String activeTab = "body";

  // GL programs & locations
  private int smoothProg = 0;
  private int sModelLoc, sViewProjLoc, sCamLoc;
  private int sKeyDirLoc, sKeyColLoc, sFillDirLoc, sFillColLoc, sRimColLoc, sGroundBounceLoc;
  private int sTopRoughLoc, sTopMetalLoc;
  private final int[] sMatColorLoc = new int[11];

  private int simpleProg = 0;
  private int pModelLoc, pViewProjLoc, pAlbedoLoc, pRoughLoc, pAlphaLoc, pCamLoc, pKeyColLoc, pRimColLoc;

  // Dynamic VBO/EBO for C++20 smooth mesh
  private int smoothVbo = 0;
  private int smoothEbo = 0;
  private int smoothVboCapFloats = 0;
  private int smoothEboCapInts = 0;
  private int smoothIndexCount = 0;
  private int cachedTopologyKey = -1;
  private FloatBuffer smoothVertBuf;
  private IntBuffer smoothIdxBuf;

  // Client buffers for pedestal disc, contact shadow & Java fallback
  private FloatBuffer boxBuf;
  private FloatBuffer discBuf;
  private int discVertCount = 0;

  private final float[] projMat = new float[16];
  private final float[] viewMat = new float[16];
  private final float[] vpMat = new float[16];
  private final float[] tmpMat = new float[16];
  private final float[] modelMat = new float[16];
  private final float[] identMat = new float[16];

  private volatile float yawDeg = 18f;
  private volatile float pitchDeg = 9f;
  private volatile float zoomDist = 2.85f;
  private volatile float targetOffsetY = 0.94f;
  private volatile boolean faceFocus = false;
  private float lastX = 0f, lastY = 0f;
  private boolean scaling = false;
  private long startMs = 0L;
  private long lastHudPostMs = 0L;

  private byte[] pendingGlbExport = null;

  private int dp(float n) {
    return Math.round(n * getResources().getDisplayMetrics().density);
  }

  private TextView txt(String s, float sizeSp, int color) {
    TextView tv = new TextView(this);
    tv.setText(s);
    tv.setTextSize(sizeSp);
    tv.setTextColor(color);
    tv.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
    return tv;
  }

  private TextView chip(String label, boolean active, View.OnClickListener listener) {
    TextView tv = txt(label, 12, active ? 0xff0a0f1e : 0xfff8fafc);
    tv.setGravity(Gravity.CENTER);
    tv.setTypeface(active ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
    tv.setPadding(dp(11), dp(7), dp(11), dp(7));
    tv.setBackgroundColor(active ? 0xfff5c542 : 0xff1e293b);
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
    lp.setMarginEnd(dp(6));
    tv.setLayoutParams(lp);
    tv.setOnClickListener(listener);
    return tv;
  }

  private static FloatBuffer buildDiscBuffer(int segs) {
    // Each triangle around top face: 3 verts x 6 floats (px,py,pz,nx,ny,nz)
    float[] data = new float[segs * 3 * 6];
    int k = 0;
    for (int i = 0; i < segs; i++) {
      double a0 = (Math.PI * 2.0 * i) / segs;
      double a1 = (Math.PI * 2.0 * (i + 1)) / segs;
      float x0 = (float) Math.cos(a0) * 0.5f;
      float z0 = (float) Math.sin(a0) * 0.5f;
      float x1 = (float) Math.cos(a1) * 0.5f;
      float z1 = (float) Math.sin(a1) * 0.5f;
      data[k++] = 0f; data[k++] = 0f; data[k++] = 0f; data[k++] = 0f; data[k++] = 1f; data[k++] = 0f;
      data[k++] = x1; data[k++] = 0f; data[k++] = z1; data[k++] = 0f; data[k++] = 1f; data[k++] = 0f;
      data[k++] = x0; data[k++] = 0f; data[k++] = z0; data[k++] = 0f; data[k++] = 1f; data[k++] = 0f;
    }
    ByteBuffer bb = ByteBuffer.allocateDirect(data.length * 4);
    bb.order(ByteOrder.nativeOrder());
    FloatBuffer fb = bb.asFloatBuffer();
    fb.put(data).position(0);
    return fb;
  }

  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    startMs = System.currentTimeMillis();
    Matrix.setIdentityM(identMat, 0);

    ByteBuffer bb = ByteBuffer.allocateDirect(UNIT_BOX.length * 4);
    bb.order(ByteOrder.nativeOrder());
    boxBuf = bb.asFloatBuffer();
    boxBuf.put(UNIT_BOX).position(0);

    discBuf = buildDiscBuffer(PEDESTAL_SEGS);
    discVertCount = PEDESTAL_SEGS * 3;

    if (NativeEngineBridge.isLoaded()) {
      engineHandle = NativeEngineBridge.nativeCreate(
          getCacheDir().getAbsolutePath(), getFilesDir().getAbsolutePath());
      nativeVerStr = NativeEngineBridge.safeVersion();
    }

    store = new CharacterLibraryStore(this);
    List<CharacterDefinitionModel> all = store.listAll();
    current = all.get(0).copy();
    history.reset(current);
    renderDef = current.copy();

    scaleDetector = new ScaleGestureDetector(this, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
      @Override public boolean onScaleBegin(ScaleGestureDetector d) {
        scaling = true;
        return true;
      }
      @Override public boolean onScale(ScaleGestureDetector d) {
        float next = zoomDist / Math.max(0.5f, Math.min(2.0f, d.getScaleFactor()));
        zoomDist = Math.max(0.75f, Math.min(5.2f, next));
        return true;
      }
      @Override public void onScaleEnd(ScaleGestureDetector d) {
        scaling = false;
      }
    });

    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    root.setBackgroundColor(0xff0a0f1e);

    // Top live GLES 3.0 viewport (~49% height)
    FrameLayout vpFrame = new FrameLayout(this);
    glView = new GLSurfaceView(this);
    glView.setEGLContextClientVersion(3);
    glView.setRenderer(this);
    glView.setRenderMode(GLSurfaceView.RENDERMODE_CONTINUOUSLY);
    glView.setOnTouchListener(new View.OnTouchListener() {
      @Override public boolean onTouch(View v, MotionEvent e) {
        scaleDetector.onTouchEvent(e);
        int a = e.getActionMasked();
        if (a == MotionEvent.ACTION_DOWN) {
          lastX = e.getX();
          lastY = e.getY();
        } else if (a == MotionEvent.ACTION_MOVE && !scaling && e.getPointerCount() == 1) {
          float dx = e.getX() - lastX;
          float dy = e.getY() - lastY;
          lastX = e.getX();
          lastY = e.getY();
          yawDeg += dx * 0.45f;
          pitchDeg = Math.max(-22f, Math.min(45f, pitchDeg + dy * 0.30f));
        } else if (a == MotionEvent.ACTION_POINTER_UP || a == MotionEvent.ACTION_UP) {
          lastX = e.getX();
          lastY = e.getY();
        }
        return true;
      }
    });
    vpFrame.addView(glView, new FrameLayout.LayoutParams(-1, -1));

    // Compact translucent top action bar
    LinearLayout topBar = new LinearLayout(this);
    topBar.setOrientation(LinearLayout.HORIZONTAL);
    topBar.setGravity(Gravity.CENTER_VERTICAL);
    topBar.setPadding(dp(10), dp(7), dp(10), dp(7));
    topBar.setBackgroundColor(0xaa0a0f1e);

    TextView backBtn = txt("→", 18, 0xfff5c542);
    backBtn.setPadding(dp(6), dp(2), dp(10), dp(2));
    backBtn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { onBackPressed(); }
    });
    topBar.addView(backBtn);

    titleLabel = txt(current.displayName, 14, 0xfff8fafc);
    titleLabel.setTypeface(Typeface.DEFAULT_BOLD);
    topBar.addView(titleLabel, new LinearLayout.LayoutParams(0, -2, 1));

    undoBtn = chip("↶", false, new View.OnClickListener() {
      @Override public void onClick(View v) {
        CharacterDefinitionModel p = history.undo();
        if (p != null) applyModel(p, false);
      }
    });
    topBar.addView(undoBtn);

    redoBtn = chip("↷", false, new View.OnClickListener() {
      @Override public void onClick(View v) {
        CharacterDefinitionModel n = history.redo();
        if (n != null) applyModel(n, false);
      }
    });
    topBar.addView(redoBtn);

    saveBtn = chip("حفظ", true, new View.OnClickListener() {
      @Override public void onClick(View v) { saveCurrent(true); }
    });
    topBar.addView(saveBtn);
    vpFrame.addView(topBar, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));

    // Bottom viewport HUD: live stats + camera focus + lighting mood
    LinearLayout hudBottom = new LinearLayout(this);
    hudBottom.setOrientation(LinearLayout.HORIZONTAL);
    hudBottom.setGravity(Gravity.CENTER_VERTICAL);
    hudBottom.setPadding(dp(8), dp(5), dp(8), dp(5));
    hudBottom.setBackgroundColor(0xa60a0f1e);

    statusLabel = txt("", 10, 0xff38bdf8);
    hudBottom.addView(statusLabel, new LinearLayout.LayoutParams(0, -2, 1));

    focusBtn = txt(" وجه ", 11, 0xfff5c542);
    focusBtn.setPadding(dp(6), dp(2), dp(6), dp(2));
    focusBtn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { toggleCameraFocus(); }
    });
    hudBottom.addView(focusBtn);

    lightBtn = txt(" " + LIGHTING_LABELS[current.lightingPreset] + " ", 11, 0xffe2e8f0);
    lightBtn.setPadding(dp(6), dp(2), dp(6), dp(2));
    lightBtn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) {
        current.lightingPreset = (current.lightingPreset + 1) % 3;
        lightBtn.setText(" " + LIGHTING_LABELS[current.lightingPreset] + " ");
        mutateLiveOnly(true);
      }
    });
    hudBottom.addView(lightBtn);

    TextView zoomIn = txt(" + ", 15, 0xfff8fafc);
    zoomIn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { zoomDist = Math.max(0.75f, zoomDist - 0.30f); }
    });
    TextView zoomOut = txt(" − ", 15, 0xfff8fafc);
    zoomOut.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { zoomDist = Math.min(5.2f, zoomDist + 0.30f); }
    });
    hudBottom.addView(zoomIn);
    hudBottom.addView(zoomOut);
    vpFrame.addView(hudBottom, new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM));

    root.addView(vpFrame, new LinearLayout.LayoutParams(-1, 0, 0.49f));

    // Native RTL Tab bar
    HorizontalScrollView tabScroll = new HorizontalScrollView(this);
    tabScroll.setBackgroundColor(0xff11192e);
    tabScroll.setPadding(dp(8), dp(6), dp(8), dp(6));
    LinearLayout tabRow = new LinearLayout(this);
    tabRow.setOrientation(LinearLayout.HORIZONTAL);
    final String[][] tabs = {
        {"library", "المكتبة"},
        {"body", "الجسم"},
        {"face", "الوجه والنطق"},
        {"appearance", "المظهر"},
        {"animation", "الحركة"},
    };
    for (final String[] t : tabs) {
      tabRow.addView(chip(t[1], activeTab.equals(t[0]), new View.OnClickListener() {
        @Override public void onClick(View v) {
          activeTab = t[0];
          rebuildTabsAndPanel(tabRow, tabs);
        }
      }));
    }
    tabScroll.addView(tabRow);
    root.addView(tabScroll, new LinearLayout.LayoutParams(-1, -2));

    // Scrollable editor panel (~51%)
    ScrollView panelScroll = new ScrollView(this);
    panelScroll.setBackgroundColor(0xff0f172a);
    panelContent = new LinearLayout(this);
    panelContent.setOrientation(LinearLayout.VERTICAL);
    panelContent.setPadding(dp(14), dp(10), dp(14), dp(18));
    panelScroll.addView(panelContent);
    root.addView(panelScroll, new LinearLayout.LayoutParams(-1, 0, 0.51f));

    setContentView(root);
    refreshStatus();
    renderPanel();
  }

  private void toggleCameraFocus() {
    faceFocus = !faceFocus;
    if (faceFocus) {
      zoomDist = 0.88f;
      targetOffsetY = 1.56f;
      pitchDeg = 4f;
      yawDeg = 8f;
      focusBtn.setText(" كامل ");
    } else {
      zoomDist = 2.85f;
      targetOffsetY = 0.94f;
      pitchDeg = 9f;
      focusBtn.setText(" وجه ");
    }
  }

  private void rebuildTabsAndPanel(LinearLayout tabRow, final String[][] tabs) {
    tabRow.removeAllViews();
    for (final String[] t : tabs) {
      tabRow.addView(chip(t[1], activeTab.equals(t[0]), new View.OnClickListener() {
        @Override public void onClick(View v) {
          activeTab = t[0];
          rebuildTabsAndPanel(tabRow, tabs);
        }
      }));
    }
    renderPanel();
  }

  private void applyModel(CharacterDefinitionModel updated, boolean pushHistory) {
    updated.clamp();
    current = updated.copy();
    renderDef = current.copy();
    dirty = true;
    if (pushHistory) history.push(current);
    lightBtn.setText(" " + LIGHTING_LABELS[current.lightingPreset] + " ");
    refreshStatus();
    renderPanel();
  }

  private void mutateLiveOnly(boolean commitToHistory) {
    current.clamp();
    renderDef = current.copy();
    dirty = true;
    if (commitToHistory) history.push(current);
    refreshStatus();
  }

  private void saveCurrent(boolean showToast) {
    if (store.saveAtomic(current, true)) {
      dirty = false;
      renderDef = current.copy();
      refreshStatus();
      if (showToast) {
        Toast.makeText(this, "تم الحفظ الذري · مراجعة #" + current.revision, Toast.LENGTH_SHORT).show();
      }
    } else if (showToast) {
      Toast.makeText(this, "تعذّر الحفظ", Toast.LENGTH_SHORT).show();
    }
  }

  private void refreshStatus() {
    titleLabel.setText(current.displayName + (dirty ? " *" : ""));
    undoBtn.setAlpha(history.canUndo() ? 1.0f : 0.4f);
    redoBtn.setAlpha(history.canRedo() ? 1.0f : 0.4f);
    saveBtn.setText(dirty ? "حفظ*" : "محفوظ");

    int[] stats = NativeEngineBridge.safeCharacterStats(
        engineHandle, current.heightScale, current.shoulderScale, zoomDist, current.qualityPreset);
    if (stats != null && stats.length == 4) {
      int tris = lastNativeTriCount > 0 ? lastNativeTriCount : stats[1];
      String vis = lipSyncSpeakingUi ? (" · " + lipSyncVisemeUi) : "";
      statusLabel.setText(String.format("JNI %s · %d عظمة · %d مثلث · LOD%d%s",
          nativeVerStr, stats[0], tris, stats[2], vis));
    } else {
      statusLabel.setText("GLES 3.0 · وضع Java · مراجعة #" + current.revision);
    }
  }

  private void addSlider(String label, final float min, final float max, float val,
                         final SliderSetter setter) {
    final TextView lbl = txt(String.format("%s: %.2f", label, val), 13, 0xffe2e8f0);
    lbl.setPadding(0, dp(6), 0, dp(2));
    panelContent.addView(lbl);
    SeekBar sb = new SeekBar(this);
    sb.setMax(100);
    int progress = Math.round(((val - min) / (max - min)) * 100f);
    sb.setProgress(Math.max(0, Math.min(100, progress)));
    sb.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
      @Override public void onProgressChanged(SeekBar seekBar, int p, boolean fromUser) {
        if (!fromUser) return;
        float v = min + (max - min) * (p / 100f);
        lbl.setText(String.format("%s: %.2f", label, v));
        setter.apply(v);
        mutateLiveOnly(false);
      }
      @Override public void onStartTrackingTouch(SeekBar seekBar) {}
      @Override public void onStopTrackingTouch(SeekBar seekBar) {
        history.push(current);
        refreshStatus();
      }
    });
    panelContent.addView(sb);
  }

  private interface SliderSetter { void apply(float v); }

  private void addSwatches(String label, int[] colors, final int activeColor, final ColorSetter setter) {
    TextView lbl = txt(label, 13, 0xffe2e8f0);
    lbl.setPadding(0, dp(8), 0, dp(4));
    panelContent.addView(lbl);
    LinearLayout row = new LinearLayout(this);
    row.setOrientation(LinearLayout.HORIZONTAL);
    for (final int c : colors) {
      View box = new View(this);
      box.setBackgroundColor(c);
      LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(34), dp(28));
      lp.setMarginEnd(dp(8));
      box.setLayoutParams(lp);
      if (c == activeColor) {
        box.setScaleX(1.14f);
        box.setScaleY(1.14f);
      }
      box.setOnClickListener(new View.OnClickListener() {
        @Override public void onClick(View v) {
          setter.apply(c);
          applyModel(current, true);
        }
      });
      row.addView(box);
    }
    panelContent.addView(row);
  }

  private interface ColorSetter { void apply(int c); }

  private void renderPanel() {
    panelContent.removeAllViews();
    visemeBadge = null;
    if ("library".equals(activeTab)) {
      renderLibraryTab();
    } else if ("body".equals(activeTab)) {
      renderBodyTab();
    } else if ("face".equals(activeTab)) {
      renderFaceTab();
    } else if ("appearance".equals(activeTab)) {
      renderAppearanceTab();
    } else {
      renderAnimationTab();
    }
  }

  private void renderLibraryTab() {
    HorizontalScrollView actionScroll = new HorizontalScrollView(this);
    LinearLayout actions = new LinearLayout(this);
    actions.setOrientation(LinearLayout.HORIZONTAL);
    actions.setPadding(0, 0, 0, dp(8));
    actions.addView(chip("+ جديد", true, new View.OnClickListener() {
      @Override public void onClick(View v) {
        promptName("شخصية جديدة", "", new NameCallback() {
          @Override public void onDone(String name) {
            CharacterDefinitionModel n = store.createNew(name);
            current = n.copy();
            renderDef = current.copy();
            history.reset(current);
            dirty = false;
            refreshStatus();
            renderPanel();
          }
        });
      }
    }));
    actions.addView(chip("نسخ", false, new View.OnClickListener() {
      @Override public void onClick(View v) {
        CharacterDefinitionModel d = store.duplicate(current);
        current = d.copy();
        renderDef = current.copy();
        history.reset(current);
        dirty = false;
        refreshStatus();
        renderPanel();
      }
    }));
    actions.addView(chip("تسمية", false, new View.OnClickListener() {
      @Override public void onClick(View v) {
        promptName("إعادة تسمية", current.displayName, new NameCallback() {
          @Override public void onDone(String name) {
            store.rename(current, name);
            dirty = false;
            refreshStatus();
            renderPanel();
          }
        });
      }
    }));
    actions.addView(chip("JSON", false, new View.OnClickListener() {
      @Override public void onClick(View v) { showJsonDialog(); }
    }));
    actionScroll.addView(actions);
    panelContent.addView(actionScroll);

    // Direct GLB 2.0 Pipeline (zero storage permissions: SAF + UpdateFileProvider)
    HorizontalScrollView glbScroll = new HorizontalScrollView(this);
    LinearLayout glbRow = new LinearLayout(this);
    glbRow.setOrientation(LinearLayout.HORIZONTAL);
    glbRow.setPadding(0, 0, 0, dp(10));
    glbRow.addView(chip("تصدير GLB", true, new View.OnClickListener() {
      @Override public void onClick(View v) { startExportGlbSaf(); }
    }));
    glbRow.addView(chip("مشاركة GLB", false, new View.OnClickListener() {
      @Override public void onClick(View v) { shareCurrentGlb(); }
    }));
    glbRow.addView(chip("فحص / استيراد GLB", false, new View.OnClickListener() {
      @Override public void onClick(View v) { startImportGlbSaf(); }
    }));
    glbScroll.addView(glbRow);
    panelContent.addView(glbScroll);

    List<CharacterDefinitionModel> all = store.listAll();
    panelContent.addView(txt(String.format("الشخصيات المحفوظة (%d) · تصدير GLB 2.0 مباشر عبر C++20 بدون أذونات تخزين", all.size()),
        11, 0xff94a3b8));
    for (final CharacterDefinitionModel item : all) {
      final boolean selected = item.id.equals(current.id);
      LinearLayout card = new LinearLayout(this);
      card.setOrientation(LinearLayout.HORIZONTAL);
      card.setGravity(Gravity.CENTER_VERTICAL);
      card.setPadding(dp(10), dp(10), dp(10), dp(10));
      card.setBackgroundColor(selected ? 0xff1e3a5f : 0xff141d33);
      LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
      lp.topMargin = dp(6);
      TextView info = txt(item.displayName + "\nمراجعة #" + item.revision + " · " + item.id,
          13, selected ? 0xfff5c542 : 0xfff8fafc);
      card.addView(info, new LinearLayout.LayoutParams(0, -2, 1));
      card.setOnClickListener(new View.OnClickListener() {
        @Override public void onClick(View v) {
          current = item.copy();
          renderDef = current.copy();
          history.reset(current);
          dirty = false;
          lightBtn.setText(" " + LIGHTING_LABELS[current.lightingPreset] + " ");
          refreshStatus();
          renderPanel();
        }
      });
      if (all.size() > 1) {
        TextView del = txt("حذف", 12, 0xfff87171);
        del.setPadding(dp(8), dp(4), dp(8), dp(4));
        del.setOnClickListener(new View.OnClickListener() {
          @Override public void onClick(View v) {
            store.delete(item.id);
            List<CharacterDefinitionModel> rest = store.listAll();
            current = rest.get(0).copy();
            renderDef = current.copy();
            history.reset(current);
            dirty = false;
            refreshStatus();
            renderPanel();
          }
        });
        card.addView(del);
      }
      panelContent.addView(card, lp);
    }
  }

  private void renderBodyTab() {
    addSlider("الطول الكلي", 0.78f, 1.26f, current.heightScale, new SliderSetter() {
      @Override public void apply(float v) { current.heightScale = v; }
    });
    addSlider("عرض الكتفين", 0.80f, 1.30f, current.shoulderScale, new SliderSetter() {
      @Override public void apply(float v) { current.shoulderScale = v; }
    });
    addSlider("نسبة الجذع", 0.82f, 1.22f, current.torsoScale, new SliderSetter() {
      @Override public void apply(float v) { current.torsoScale = v; }
    });
    addSlider("طول الأطراف", 0.82f, 1.22f, current.limbLengthScale, new SliderSetter() {
      @Override public void apply(float v) { current.limbLengthScale = v; }
    });
    addSlider("الخصر", 0.78f, 1.32f, current.waistScale, new SliderSetter() {
      @Override public void apply(float v) { current.waistScale = v; }
    });
    addSlider("حجم الرأس", 0.86f, 1.18f, current.headScale, new SliderSetter() {
      @Override public void apply(float v) { current.headScale = v; }
    });
    LinearLayout row = new LinearLayout(this);
    row.setPadding(0, dp(10), 0, 0);
    row.addView(chip("إعادة ضبط الجسم", false, new View.OnClickListener() {
      @Override public void onClick(View v) {
        current.heightScale = 1f; current.shoulderScale = 1f; current.torsoScale = 1f;
        current.limbLengthScale = 1f; current.waistScale = 1f; current.headScale = 1f;
        applyModel(current, true);
      }
    }));
    panelContent.addView(row);
  }

  private void renderFaceTab() {
    // Lip Sync Studio Card (MIM-221 VisemeChannel + Arabic/English UTF-8)
    LinearLayout lipCard = new LinearLayout(this);
    lipCard.setOrientation(LinearLayout.VERTICAL);
    lipCard.setPadding(dp(10), dp(10), dp(10), dp(10));
    lipCard.setBackgroundColor(0xff141d33);

    LinearLayout lipHeader = new LinearLayout(this);
    lipHeader.setOrientation(LinearLayout.HORIZONTAL);
    lipHeader.setGravity(Gravity.CENTER_VERTICAL);
    TextView lipTitle = txt("مزامنة الشفاه الحية (VisemeChannel)", 13, 0xfff5c542);
    lipTitle.setTypeface(Typeface.DEFAULT_BOLD);
    lipHeader.addView(lipTitle, new LinearLayout.LayoutParams(0, -2, 1));
    visemeBadge = txt("Viseme: " + lipSyncVisemeUi, 11, 0xff38bdf8);
    lipHeader.addView(visemeBadge);
    lipCard.addView(lipHeader);

    final EditText scriptInput = new EditText(this);
    scriptInput.setText(current.lipSyncText);
    scriptInput.setHint("اكتب جملة بالعربية أو الإنجليزية...");
    scriptInput.setTextColor(0xfff8fafc);
    scriptInput.setHintTextColor(0xff64748b);
    scriptInput.setTextSize(13);
    scriptInput.addTextChangedListener(new TextWatcher() {
      @Override public void beforeTextChanged(CharSequence s, int st, int c, int a) {}
      @Override public void onTextChanged(CharSequence s, int st, int b, int c) {}
      @Override public void afterTextChanged(Editable s) {
        current.lipSyncText = s.toString();
        renderDef = current.copy();
        dirty = true;
      }
    });
    lipCard.addView(scriptInput);

    HorizontalScrollView lipActionsScroll = new HorizontalScrollView(this);
    LinearLayout lipActions = new LinearLayout(this);
    lipActions.setOrientation(LinearLayout.HORIZONTAL);
    lipActions.setPadding(0, dp(6), 0, 0);
    lipActions.addView(chip(current.lipSyncActive ? "■ إيقاف النطق" : "▶ تشغيل النطق",
        current.lipSyncActive, new View.OnClickListener() {
          @Override public void onClick(View v) {
            current.lipSyncActive = !current.lipSyncActive;
            if (current.lipSyncActive && !faceFocus) {
              toggleCameraFocus();
            }
            applyModel(current, false);
          }
        }));
    final String[] phrases = {"مرحبا يا راكان", "أهلاً بكم في الاستوديو", "Hello world!"};
    for (final String ph : phrases) {
      lipActions.addView(chip(ph, false, new View.OnClickListener() {
        @Override public void onClick(View v) {
          current.lipSyncText = ph;
          current.lipSyncActive = true;
          if (!faceFocus) toggleCameraFocus();
          applyModel(current, false);
        }
      }));
    }
    lipActionsScroll.addView(lipActions);
    lipCard.addView(lipActionsScroll);
    panelContent.addView(lipCard);

    // Facial expression presets + Auto-Blink
    LinearLayout exprHeader = new LinearLayout(this);
    exprHeader.setOrientation(LinearLayout.HORIZONTAL);
    exprHeader.setGravity(Gravity.CENTER_VERTICAL);
    exprHeader.setPadding(0, dp(10), 0, dp(6));
    exprHeader.addView(txt("التعبير الوجهي:", 13, 0xffe2e8f0), new LinearLayout.LayoutParams(0, -2, 1));
    exprHeader.addView(chip(current.autoBlink ? "رمش تلقائي ✓" : "رمش تلقائي",
        current.autoBlink, new View.OnClickListener() {
          @Override public void onClick(View v) {
            current.autoBlink = !current.autoBlink;
            applyModel(current, false);
          }
        }));
    panelContent.addView(exprHeader);

    HorizontalScrollView exprScroll = new HorizontalScrollView(this);
    LinearLayout row = new LinearLayout(this);
    row.setOrientation(LinearLayout.HORIZONTAL);
    final String[][] presets = {
        {"neutral", "محايد"}, {"smile", "ابتسامة"}, {"angry", "غضب"},
        {"blink", "رمش"}, {"jaw_open", "نطق"}, {"surprise", "مفاجأة"},
    };
    for (final String[] p : presets) {
      row.addView(chip(p[1], p[0].equals(current.expressionPreset), new View.OnClickListener() {
        @Override public void onClick(View v) {
          current.expressionPreset = p[0];
          applyModel(current, true);
        }
      }));
    }
    exprScroll.addView(row);
    panelContent.addView(exprScroll);

    addSlider("عرض الفك", -1f, 1f, current.jawWidth, new SliderSetter() {
      @Override public void apply(float v) { current.jawWidth = v; }
    });
    addSlider("طول الذقن", -1f, 1f, current.chinLength, new SliderSetter() {
      @Override public void apply(float v) { current.chinLength = v; }
    });
    addSlider("طول الأنف", -1f, 1f, current.noseLength, new SliderSetter() {
      @Override public void apply(float v) { current.noseLength = v; }
    });
    addSlider("عرض الأنف", -1f, 1f, current.noseWidth, new SliderSetter() {
      @Override public void apply(float v) { current.noseWidth = v; }
    });
    addSlider("امتلاء الشفاه", -1f, 1f, current.lipFullness, new SliderSetter() {
      @Override public void apply(float v) { current.lipFullness = v; }
    });
    addSlider("الخدين", -1f, 1f, current.cheekFullness, new SliderSetter() {
      @Override public void apply(float v) { current.cheekFullness = v; }
    });
    addSlider("تباعد العينين", -1f, 1f, current.eyeSpacing, new SliderSetter() {
      @Override public void apply(float v) { current.eyeSpacing = v; }
    });
    addSlider("ارتفاع الحاجب", -1f, 1f, current.browHeight, new SliderSetter() {
      @Override public void apply(float v) { current.browHeight = v; }
    });
    addSlider("اتجاه النظر", -25f, 25f, current.gazeYawDeg, new SliderSetter() {
      @Override public void apply(float v) { current.gazeYawDeg = v; }
    });
  }

  private void renderAppearanceTab() {
    panelContent.addView(txt("إضاءة الاستوديو:", 13, 0xffe2e8f0));
    LinearLayout lightRow = new LinearLayout(this);
    lightRow.setPadding(0, dp(4), 0, dp(4));
    for (int i = 0; i < LIGHTING_LABELS.length; i++) {
      final int idx = i;
      lightRow.addView(chip(LIGHTING_LABELS[i], current.lightingPreset == idx, new View.OnClickListener() {
        @Override public void onClick(View v) {
          current.lightingPreset = idx;
          applyModel(current, true);
        }
      }));
    }
    panelContent.addView(lightRow);

    addSwatches("لون البشرة (PBR Wrap-SSS)", SKIN_SWATCHES, current.skinColor, new ColorSetter() {
      @Override public void apply(int c) { current.skinColor = c; }
    });

    panelContent.addView(txt("الشعر (Hair Cards)", 13, 0xffe2e8f0));
    LinearLayout hairRow = new LinearLayout(this);
    hairRow.setPadding(0, dp(4), 0, 0);
    final String[][] hairs = {{"short", "قصير"}, {"medium", "متوسط"}, {"cap", "غطاء"}};
    for (final String[] h : hairs) {
      hairRow.addView(chip(h[1], h[0].equals(current.hairStyle), new View.OnClickListener() {
        @Override public void onClick(View v) {
          current.hairStyle = h[0];
          applyModel(current, true);
        }
      }));
    }
    panelContent.addView(hairRow);
    addSwatches("لون الشعر", HAIR_SWATCHES, current.hairColor, new ColorSetter() {
      @Override public void apply(int c) { current.hairColor = c; }
    });

    panelContent.addView(txt("الملابس العلوية (معيارية)", 13, 0xffe2e8f0));
    LinearLayout topRow = new LinearLayout(this);
    topRow.setPadding(0, dp(4), 0, 0);
    final String[][] tops = {{"tee", "تيشيرت"}, {"jacket", "جاكيت"}, {"armor", "درع"}};
    for (final String[] t : tops) {
      topRow.addView(chip(t[1], t[0].equals(current.topStyle), new View.OnClickListener() {
        @Override public void onClick(View v) {
          current.topStyle = t[0];
          applyModel(current, true);
        }
      }));
    }
    panelContent.addView(topRow);
    addSwatches("لون الجزء العلوي", CLOTH_SWATCHES, current.topColor, new ColorSetter() {
      @Override public void apply(int c) { current.topColor = c; }
    });
    addSwatches("لون البنطال", CLOTH_SWATCHES, current.bottomColor, new ColorSetter() {
      @Override public void apply(int c) { current.bottomColor = c; }
    });
    addSwatches("لون الحذاء", HAIR_SWATCHES, current.shoesColor, new ColorSetter() {
      @Override public void apply(int c) { current.shoesColor = c; }
    });
  }

  private void renderAnimationTab() {
    panelContent.addView(txt("الحركة الحية (Shared Rig 20 Bones)", 13, 0xffe2e8f0));
    LinearLayout row = new LinearLayout(this);
    row.setPadding(0, dp(6), 0, dp(6));
    final String[][] clips = {{"idle", "سكون"}, {"walk", "مشي"}, {"run", "ركض"}, {"wave", "تلويح"}};
    for (final String[] c : clips) {
      row.addView(chip(c[1], c[0].equals(current.clipName), new View.OnClickListener() {
        @Override public void onClick(View v) {
          current.clipName = c[0];
          applyModel(current, true);
        }
      }));
    }
    panelContent.addView(row);

    addSlider("سرعة الحركة", 0.25f, 2.25f, current.animSpeed, new SliderSetter() {
      @Override public void apply(float v) { current.animSpeed = v; }
    });

    panelContent.addView(txt("مستوى الجودة / LOD:", 13, 0xffe2e8f0));
    LinearLayout qRow = new LinearLayout(this);
    qRow.setPadding(0, dp(6), 0, dp(10));
    final String[] qs = {"Eco", "Balanced", "High", "Ultra"};
    for (int i = 0; i < qs.length; i++) {
      final int idx = i;
      qRow.addView(chip(qs[i], current.qualityPreset == idx, new View.OnClickListener() {
        @Override public void onClick(View v) {
          current.qualityPreset = idx;
          applyModel(current, true);
        }
      }));
    }
    panelContent.addView(qRow);

    String jniDigest = NativeEngineBridge.safeCharacterDigest(engineHandle, current.id, current.displayName);
    String digest = (jniDigest != null && jniDigest.length() >= 12)
        ? jniDigest.substring(0, 12)
        : current.computeIntegritySha256().substring(0, 12);
    panelContent.addView(txt(
        "المحرك: " + nativeVerStr + "\nSHA-256 RKC: " + digest + "...\nمراجعة: #" + current.revision +
        "\nملاحظة: الأداء على الهاتف المادي (FPS/حرارة/RAM) NOT VERIFIED حتى يُقاس على الجهاز.",
        12, 0xff94a3b8));
  }

  // ==================== Zero-Permission GLB 2.0 SAF Export / Validation / Share ====================

  private byte[] buildGlbBytes() {
    float t = ((System.currentTimeMillis() - startMs) * 0.001f) * current.animSpeed;
    float[] p = current.toNativeParams(t, 0f, 0f, 0f, 0f);
    return NativeEngineBridge.safeExportGlb(engineHandle, p);
  }

  private String safeGlbFileName() {
    String base = current.id != null ? current.id.replaceAll("[^a-zA-Z0-9_-]", "_") : "character";
    if (base.isEmpty()) base = "character";
    return base + ".glb";
  }

  private void startExportGlbSaf() {
    byte[] glb = buildGlbBytes();
    if (glb == null || glb.length < 12) {
      Toast.makeText(this, "يتطلب تصدير GLB مكتبة C++20 المدمجة", Toast.LENGTH_SHORT).show();
      return;
    }
    pendingGlbExport = glb;
    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
    intent.addCategory(Intent.CATEGORY_OPENABLE);
    intent.setType("model/gltf-binary");
    intent.putExtra(Intent.EXTRA_TITLE, safeGlbFileName());
    try {
      startActivityForResult(intent, REQ_EXPORT_GLB);
    } catch (Exception e) {
      pendingGlbExport = null;
      Toast.makeText(this, "تعذّر فتح منتقي الملفات", Toast.LENGTH_SHORT).show();
    }
  }

  private void startImportGlbSaf() {
    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
    intent.addCategory(Intent.CATEGORY_OPENABLE);
    intent.setType("*/*");
    try {
      startActivityForResult(intent, REQ_IMPORT_GLB);
    } catch (Exception e) {
      Toast.makeText(this, "تعذّر فتح منتقي الملفات", Toast.LENGTH_SHORT).show();
    }
  }

  private void shareCurrentGlb() {
    byte[] glb = buildGlbBytes();
    if (glb == null || glb.length < 12) {
      Toast.makeText(this, "يتطلب مشاركة GLB مكتبة C++20 المدمجة", Toast.LENGTH_SHORT).show();
      return;
    }
    try {
      File out = new File(getCacheDir(), safeGlbFileName());
      FileOutputStream fos = new FileOutputStream(out);
      try {
        fos.write(glb);
        fos.flush();
      } finally {
        fos.close();
      }
      Uri uri = UpdateFileProvider.getUriForFile(this, out);
      Intent share = new Intent(Intent.ACTION_SEND);
      share.setType("model/gltf-binary");
      share.putExtra(Intent.EXTRA_STREAM, uri);
      share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      startActivity(Intent.createChooser(share, "مشاركة نموذج GLB 2.0 (" + (glb.length / 1024) + " KB)"));
    } catch (Exception e) {
      Toast.makeText(this, "تعذّرت مشاركة GLB", Toast.LENGTH_SHORT).show();
    }
  }

  @Override
  protected void onActivityResult(int requestCode, int resultCode, Intent data) {
    super.onActivityResult(requestCode, resultCode, data);
    if (resultCode != RESULT_OK || data == null || data.getData() == null) {
      if (requestCode == REQ_EXPORT_GLB) pendingGlbExport = null;
      return;
    }
    Uri uri = data.getData();
    if (requestCode == REQ_EXPORT_GLB) {
      byte[] glb = pendingGlbExport;
      pendingGlbExport = null;
      if (glb == null) return;
      try {
        OutputStream os = getContentResolver().openOutputStream(uri);
        if (os == null) throw new IllegalStateException("null_stream");
        try {
          os.write(glb);
          os.flush();
        } finally {
          os.close();
        }
        int[] check = NativeEngineBridge.safeValidateGlb(engineHandle, glb);
        String msg = String.format("تم تصدير GLB 2.0 بنجاح\nالحجم: %d بايت (%.1f KB)\nفحص C++20: %s",
            glb.length, glb.length / 1024f,
            (check != null && check[0] == 1) ? "صالح ✓" : "تحقّق يدوياً");
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
      } catch (Exception e) {
        Toast.makeText(this, "فشل حفظ ملف GLB", Toast.LENGTH_SHORT).show();
      }
    } else if (requestCode == REQ_IMPORT_GLB) {
      try {
        InputStream is = getContentResolver().openInputStream(uri);
        if (is == null) throw new IllegalStateException("null_stream");
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        int total = 0;
        try {
          while ((n = is.read(buf)) >= 0) {
            total += n;
            if (total > MAX_IMPORT_GLB_BYTES) {
              throw new IllegalStateException("file_too_large");
            }
            baos.write(buf, 0, n);
          }
        } finally {
          is.close();
        }
        byte[] bytes = baos.toByteArray();
        int[] info = NativeEngineBridge.safeValidateGlb(engineHandle, bytes);
        String report;
        if (info != null && info.length == 4) {
          report = String.format(
              "الحالة: %s\nإصدار glTF: %d\nحجم JSON: %d بايت\nحجم BIN: %d بايت\nالإجمالي: %d بايت",
              info[0] == 1 ? "صالح ✓" : "غير صالح ✗",
              info[1], info[2], info[3], bytes.length);
        } else {
          boolean magicOk = bytes.length >= 12 &&
              bytes[0] == 'g' && bytes[1] == 'l' && bytes[2] == 'T' && bytes[3] == 'F';
          report = String.format("فحص Java الاحتياطي: %s\nالإجمالي: %d بايت",
              magicOk ? "ترويسة glTF صالحة" : "ترويسة غير صالحة", bytes.length);
        }
        new AlertDialog.Builder(this)
            .setTitle("تقرير فحص GLB 2.0")
            .setMessage(report)
            .setPositiveButton("حسناً", null)
            .show();
      } catch (Exception e) {
        Toast.makeText(this, "تعذّرت قراءة ملف GLB", Toast.LENGTH_SHORT).show();
      }
    }
  }

  private interface NameCallback { void onDone(String name); }

  private void promptName(String title, String initial, final NameCallback cb) {
    final EditText input = new EditText(this);
    input.setText(initial);
    new AlertDialog.Builder(this)
        .setTitle(title)
        .setView(input)
        .setPositiveButton("موافق", new DialogInterface.OnClickListener() {
          @Override public void onClick(DialogInterface d, int w) {
            cb.onDone(input.getText().toString());
          }
        })
        .setNegativeButton("إلغاء", null)
        .show();
  }

  private void showJsonDialog() {
    try {
      String text = current.toJson().toString(2);
      final EditText box = new EditText(this);
      box.setText(text);
      box.setTextSize(10);
      new AlertDialog.Builder(this)
          .setTitle("بيان RKC JSON (تصدير / استيراد)")
          .setView(box)
          .setPositiveButton("استيراد النص", new DialogInterface.OnClickListener() {
            @Override public void onClick(DialogInterface d, int w) {
              CharacterDefinitionModel imp = store.importJson(box.getText().toString());
              if (imp != null) {
                current = imp.copy();
                renderDef = current.copy();
                history.reset(current);
                dirty = false;
                refreshStatus();
                renderPanel();
                Toast.makeText(CharacterEditorActivity.this, "تم الاستيراد بنجاح", Toast.LENGTH_SHORT).show();
              } else {
                Toast.makeText(CharacterEditorActivity.this, "صيغة JSON غير صالحة", Toast.LENGTH_SHORT).show();
              }
            }
          })
          .setNegativeButton("إغلاق", null)
          .show();
    } catch (Exception e) {
      Toast.makeText(this, "تعذّر التصدير", Toast.LENGTH_SHORT).show();
    }
  }

  // ==================== OpenGL ES 3.0 Renderer ====================

  private int compile(int type, String src) {
    int s = GLES30.glCreateShader(type);
    GLES30.glShaderSource(s, src);
    GLES30.glCompileShader(s);
    return s;
  }

  private int linkProgram(String vsSrc, String fsSrc) {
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

  @Override
  public void onSurfaceCreated(GL10 unused, EGLConfig config) {
    GLES30.glEnable(GLES30.GL_DEPTH_TEST);
    GLES30.glEnable(GLES30.GL_BLEND);
    GLES30.glBlendFunc(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA);

    smoothProg = linkProgram(VS_SMOOTH, FS_SMOOTH);
    sModelLoc = GLES30.glGetUniformLocation(smoothProg, "uModel");
    sViewProjLoc = GLES30.glGetUniformLocation(smoothProg, "uViewProj");
    sCamLoc = GLES30.glGetUniformLocation(smoothProg, "uCameraPos");
    sKeyDirLoc = GLES30.glGetUniformLocation(smoothProg, "uKeyDir");
    sKeyColLoc = GLES30.glGetUniformLocation(smoothProg, "uKeyColor");
    sFillDirLoc = GLES30.glGetUniformLocation(smoothProg, "uFillDir");
    sFillColLoc = GLES30.glGetUniformLocation(smoothProg, "uFillColor");
    sRimColLoc = GLES30.glGetUniformLocation(smoothProg, "uRimColor");
    sGroundBounceLoc = GLES30.glGetUniformLocation(smoothProg, "uGroundBounce");
    sTopRoughLoc = GLES30.glGetUniformLocation(smoothProg, "uTopRough");
    sTopMetalLoc = GLES30.glGetUniformLocation(smoothProg, "uTopMetal");
    for (int i = 0; i < 11; i++) {
      sMatColorLoc[i] = GLES30.glGetUniformLocation(smoothProg, "uMatColor" + i);
    }

    simpleProg = linkProgram(VS_SIMPLE, FS_SIMPLE);
    pModelLoc = GLES30.glGetUniformLocation(simpleProg, "uModel");
    pViewProjLoc = GLES30.glGetUniformLocation(simpleProg, "uViewProj");
    pAlbedoLoc = GLES30.glGetUniformLocation(simpleProg, "uAlbedo");
    pRoughLoc = GLES30.glGetUniformLocation(simpleProg, "uRoughness");
    pAlphaLoc = GLES30.glGetUniformLocation(simpleProg, "uAlpha");
    pCamLoc = GLES30.glGetUniformLocation(simpleProg, "uCameraPos");
    pKeyColLoc = GLES30.glGetUniformLocation(simpleProg, "uKeyColor");
    pRimColLoc = GLES30.glGetUniformLocation(simpleProg, "uRimColor");

    int[] bufs = new int[2];
    GLES30.glGenBuffers(2, bufs, 0);
    smoothVbo = bufs[0];
    smoothEbo = bufs[1];
    smoothVboCapFloats = 0;
    smoothEboCapInts = 0;
    cachedTopologyKey = -1;
  }

  @Override
  public void onSurfaceChanged(GL10 unused, int w, int h) {
    GLES30.glViewport(0, 0, w, h);
    float ratio = (float) w / Math.max(1f, (float) h);
    Matrix.perspectiveM(projMat, 0, 38f, ratio, 0.08f, 40f);
  }

  private void setUniformColor(int loc, int argb) {
    GLES30.glUniform3f(loc, Color.red(argb) / 255f, Color.green(argb) / 255f, Color.blue(argb) / 255f);
  }

  private static int darkenColor(int argb, float factor) {
    int r = Math.max(0, Math.min(255, Math.round(Color.red(argb) * factor)));
    int g = Math.max(0, Math.min(255, Math.round(Color.green(argb) * factor)));
    int b = Math.max(0, Math.min(255, Math.round(Color.blue(argb) * factor)));
    return Color.rgb(r, g, b);
  }

  private static int blendColor(int a, int b, float t) {
    float it = 1f - t;
    int r = Math.round(Color.red(a) * it + Color.red(b) * t);
    int g = Math.round(Color.green(a) * it + Color.green(b) * t);
    int bl = Math.round(Color.blue(a) * it + Color.blue(b) * t);
    return Color.rgb(r, g, bl);
  }

  private float computeAutoBlink(float elapsedSec, boolean enabled) {
    if (!enabled) return 0f;
    float phase = elapsedSec % 4.2f;
    if (phase > 3.95f && phase < 4.14f) {
      float u = (phase - 3.95f) / 0.19f;
      return (float) Math.sin(u * Math.PI);
    }
    return 0f;
  }

  @Override
  public void onDrawFrame(GL10 unused) {
    CharacterDefinitionModel d = renderDef;
    if (d == null) return;

    long nowMs = System.currentTimeMillis();
    float elapsedSec = (nowMs - startMs) * 0.001f;
    float animTime = elapsedSec * d.animSpeed;

    // 3 Lighting moods: Studio, Golden, Cyber
    float bgR = 0.055f, bgG = 0.082f, bgB = 0.15f;
    float kDx = 0.48f, kDy = 0.72f, kDz = 0.62f;
    float kCr = 1.15f, kCg = 1.10f, kCb = 1.02f;
    float fDx = -0.65f, fDy = 0.25f, fDz = 0.35f;
    float fCr = 0.34f, fCg = 0.45f, fCb = 0.65f;
    float rCr = 0.55f, rCg = 0.70f, rCb = 0.95f;
    float gBr = 0.14f, gBg = 0.16f, gBb = 0.22f;
    int ringCol = 0xff38bdf8;
    if (d.lightingPreset == 1) { // Golden
      bgR = 0.11f; bgG = 0.085f; bgB = 0.13f;
      kDx = 0.78f; kDy = 0.42f; kDz = 0.50f;
      kCr = 1.38f; kCg = 0.95f; kCb = 0.58f;
      fCr = 0.28f; fCg = 0.38f; fCb = 0.62f;
      rCr = 1.00f; rCg = 0.62f; rCb = 0.25f;
      gBr = 0.22f; gBg = 0.14f; gBb = 0.10f;
      ringCol = 0xfff5c542;
    } else if (d.lightingPreset == 2) { // Cyber
      bgR = 0.03f; bgG = 0.06f; bgB = 0.12f;
      kDx = -0.55f; kDy = 0.62f; kDz = 0.65f;
      kCr = 0.52f; kCg = 1.12f; kCb = 1.38f;
      fDx = 0.70f; fDy = 0.30f; fDz = 0.25f;
      fCr = 0.92f; fCg = 0.22f; fCb = 0.78f;
      rCr = 0.25f; rCg = 0.95f; rCb = 1.00f;
      gBr = 0.06f; gBg = 0.10f; gBb = 0.18f;
      ringCol = 0xff22d3ee;
    }

    GLES30.glClearColor(bgR, bgG, bgB, 1.0f);
    GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT | GLES30.GL_DEPTH_BUFFER_BIT);

    float radYaw = (float) Math.toRadians(yawDeg);
    float radPitch = (float) Math.toRadians(pitchDeg);
    float lookY = targetOffsetY * d.heightScale;
    float camY = lookY + (float) Math.sin(radPitch) * zoomDist;
    float horiz = (float) Math.cos(radPitch) * zoomDist;
    float camX = (float) Math.sin(radYaw) * horiz;
    float camZ = (float) Math.cos(radYaw) * horiz;
    Matrix.setLookAtM(viewMat, 0, camX, camY, camZ, 0f, lookY, 0f, 0f, 1f, 0f);
    Matrix.multiplyMM(vpMat, 0, projMat, 0, viewMat, 0);

    // Draw studio pedestal & contact shadow
    GLES30.glUseProgram(simpleProg);
    GLES30.glUniformMatrix4fv(pViewProjLoc, 1, false, vpMat, 0);
    GLES30.glUniform3f(pCamLoc, camX, camY, camZ);
    GLES30.glUniform3f(pKeyColLoc, kCr, kCg, kCb);
    GLES30.glUniform3f(pRimColLoc, rCr, rCg, rCb);

    GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, 0);
    GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, 0);

    drawDisc(0f, -0.002f, 0f, 1.48f, 0xff162033, 0.72f, 1.0f);
    drawDisc(0f, -0.018f, 0f, 1.56f, ringCol, 0.25f, 0.42f);
    drawDisc(0f, 0.002f, 0f, 0.62f * d.shoulderScale, 0xff050812, 0.98f, 0.48f);

    // Evaluate real-time Lip Sync via C++20 VisemeChannel
    float lipJaw = 0f, lipRound = 0f, lipSpread = 0f;
    boolean speaking = false;
    int visIdx = 0;
    if (d.lipSyncActive && d.lipSyncText != null && !d.lipSyncText.trim().isEmpty()) {
      float[] lip = NativeEngineBridge.safeEvaluateLipSync(engineHandle, d.lipSyncText, elapsedSec, true);
      if (lip != null && lip.length == 5) {
        lipJaw = lip[0];
        lipRound = lip[1];
        lipSpread = lip[2];
        visIdx = Math.max(0, Math.min(VISEME_NAMES.length - 1, Math.round(lip[3])));
        speaking = lip[4] > 0.5f;
      }
    }
    lipSyncSpeakingUi = speaking;
    lipSyncVisemeUi = VISEME_NAMES[visIdx];

    float blinkAmt = computeAutoBlink(elapsedSec, d.autoBlink);
    boolean drewSmooth = false;

    if (engineHandle != 0L && NativeEngineBridge.isLoaded()) {
      try {
        float[] params = d.toNativeParams(animTime, blinkAmt, lipJaw, lipRound, lipSpread);
        int topoKey = (d.hairStyleId() << 4) | d.topStyleId();
        if (topoKey != cachedTopologyKey || smoothIndexCount == 0) {
          int[] idx = NativeEngineBridge.safeGetCharacterIndices(engineHandle, params);
          if (idx != null && idx.length > 0) {
            if (smoothIdxBuf == null || idx.length > smoothEboCapInts) {
              smoothEboCapInts = Math.max(idx.length, 16384);
              ByteBuffer ib = ByteBuffer.allocateDirect(smoothEboCapInts * 4);
              ib.order(ByteOrder.nativeOrder());
              smoothIdxBuf = ib.asIntBuffer();
            }
            smoothIdxBuf.clear();
            smoothIdxBuf.put(idx).position(0);
            GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, smoothEbo);
            GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, idx.length * 4, smoothIdxBuf, GLES30.GL_STATIC_DRAW);
            smoothIndexCount = idx.length;
            lastNativeTriCount = idx.length / 3;
            cachedTopologyKey = topoKey;
          }
        }

        float[] verts = NativeEngineBridge.safeBuildCharacterVertices(engineHandle, params);
        if (verts != null && verts.length > 0 && smoothIndexCount > 0) {
          if (smoothVertBuf == null || verts.length > smoothVboCapFloats) {
            smoothVboCapFloats = Math.max(verts.length, 16384);
            ByteBuffer vb = ByteBuffer.allocateDirect(smoothVboCapFloats * 4);
            vb.order(ByteOrder.nativeOrder());
            smoothVertBuf = vb.asFloatBuffer();
          }
          smoothVertBuf.clear();
          smoothVertBuf.put(verts).position(0);

          GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, smoothVbo);
          GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, verts.length * 4, smoothVertBuf, GLES30.GL_DYNAMIC_DRAW);
          GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, smoothEbo);

          GLES30.glUseProgram(smoothProg);
          GLES30.glUniformMatrix4fv(sModelLoc, 1, false, identMat, 0);
          GLES30.glUniformMatrix4fv(sViewProjLoc, 1, false, vpMat, 0);
          GLES30.glUniform3f(sCamLoc, camX, camY, camZ);
          GLES30.glUniform3f(sKeyDirLoc, kDx, kDy, kDz);
          GLES30.glUniform3f(sKeyColLoc, kCr, kCg, kCb);
          GLES30.glUniform3f(sFillDirLoc, fDx, fDy, fDz);
          GLES30.glUniform3f(sFillColLoc, fCr, fCg, fCb);
          GLES30.glUniform3f(sRimColLoc, rCr, rCg, rCb);
          GLES30.glUniform3f(sGroundBounceLoc, gBr, gBg, gBb);

          boolean isArmor = "armor".equals(d.topStyle);
          GLES30.glUniform1f(sTopRoughLoc, isArmor ? 0.28f : 0.72f);
          GLES30.glUniform1f(sTopMetalLoc, isArmor ? 0.65f : 0.0f);

          setUniformColor(sMatColorLoc[0], d.skinColor);
          setUniformColor(sMatColorLoc[1], d.hairColor);
          setUniformColor(sMatColorLoc[2], d.topColor);
          setUniformColor(sMatColorLoc[3], d.bottomColor);
          setUniformColor(sMatColorLoc[4], d.shoesColor);
          setUniformColor(sMatColorLoc[5], 0xffe2e8f0);
          setUniformColor(sMatColorLoc[6], 0xfff8fafc);
          setUniformColor(sMatColorLoc[7], 0xff1e3a5f);
          setUniformColor(sMatColorLoc[8], blendColor(d.skinColor, 0xff9e3b3a, 0.58f));
          setUniformColor(sMatColorLoc[9], darkenColor(d.hairColor, 0.85f));
          setUniformColor(sMatColorLoc[10], 0xff2b0e12);

          int stride = VERT_FLOATS * 4;
          GLES30.glEnableVertexAttribArray(0);
          GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, stride, 0);
          GLES30.glEnableVertexAttribArray(1);
          GLES30.glVertexAttribPointer(1, 3, GLES30.GL_FLOAT, false, stride, 12);
          GLES30.glEnableVertexAttribArray(2);
          GLES30.glVertexAttribPointer(2, 1, GLES30.GL_FLOAT, false, stride, 24);

          GLES30.glDrawElements(GLES30.GL_TRIANGLES, smoothIndexCount, GLES30.GL_UNSIGNED_INT, 0);

          GLES30.glDisableVertexAttribArray(0);
          GLES30.glDisableVertexAttribArray(1);
          GLES30.glDisableVertexAttribArray(2);
          GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, 0);
          GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, 0);
          drewSmooth = true;
        }
      } catch (Throwable ignored) {
        drewSmooth = false;
      }
    }

    if (!drewSmooth) {
      drawJavaFallbackCharacter(d, animTime, lipJaw);
    }

    // Throttle UI HUD badge update to ~6 Hz (never spam main thread)
    if (nowMs - lastHudPostMs >= 160L) {
      lastHudPostMs = nowMs;
      final String visStr = lipSyncVisemeUi;
      final boolean spk = lipSyncSpeakingUi;
      runOnUiThread(new Runnable() {
        @Override public void run() {
          if (visemeBadge != null) {
            visemeBadge.setText("Viseme: " + visStr);
            visemeBadge.setTextColor(spk ? 0xfff5c542 : 0xff38bdf8);
          }
          refreshStatus();
        }
      });
    }
  }

  private void drawDisc(float px, float py, float pz, float diameter, int argb, float rough, float alpha) {
    Matrix.setIdentityM(modelMat, 0);
    Matrix.translateM(modelMat, 0, px, py, pz);
    Matrix.scaleM(modelMat, 0, diameter, 1f, diameter);
    GLES30.glUniformMatrix4fv(pModelLoc, 1, false, modelMat, 0);
    GLES30.glUniform3f(pAlbedoLoc, Color.red(argb) / 255f, Color.green(argb) / 255f, Color.blue(argb) / 255f);
    GLES30.glUniform1f(pRoughLoc, rough);
    GLES30.glUniform1f(pAlphaLoc, alpha);

    int stride = 6 * 4;
    discBuf.position(0);
    GLES30.glEnableVertexAttribArray(0);
    GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, stride, discBuf);
    discBuf.position(3);
    GLES30.glEnableVertexAttribArray(1);
    GLES30.glVertexAttribPointer(1, 3, GLES30.GL_FLOAT, false, stride, discBuf);
    GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, discVertCount);
    GLES30.glDisableVertexAttribArray(0);
    GLES30.glDisableVertexAttribArray(1);
  }

  private void drawBox(float px, float py, float pz, float sx, float sy, float sz,
                       float rx, float ry, float rz, int argb, float rough) {
    Matrix.setIdentityM(modelMat, 0);
    Matrix.translateM(modelMat, 0, px, py, pz);
    if (rz != 0f) Matrix.rotateM(modelMat, 0, rz, 0f, 0f, 1f);
    if (ry != 0f) Matrix.rotateM(modelMat, 0, ry, 0f, 1f, 0f);
    if (rx != 0f) Matrix.rotateM(modelMat, 0, rx, 1f, 0f, 0f);
    Matrix.scaleM(modelMat, 0, sx, sy, sz);
    drawBoxMat(modelMat, argb, rough);
  }

  private void drawLimb(float pivotX, float pivotY, float pivotZ,
                        float rotX, float rotZ, float len, float thick, int argb, float rough) {
    Matrix.setIdentityM(tmpMat, 0);
    Matrix.translateM(tmpMat, 0, pivotX, pivotY, pivotZ);
    Matrix.rotateM(tmpMat, 0, rotZ, 0f, 0f, 1f);
    Matrix.rotateM(tmpMat, 0, rotX, 1f, 0f, 0f);
    Matrix.translateM(tmpMat, 0, 0f, -len * 0.5f, 0f);
    Matrix.scaleM(tmpMat, 0, thick, len, thick);
    drawBoxMat(tmpMat, argb, rough);
  }

  private void drawBoxMat(float[] mat, int argb, float rough) {
    GLES30.glUniformMatrix4fv(pModelLoc, 1, false, mat, 0);
    GLES30.glUniform3f(pAlbedoLoc, Color.red(argb) / 255f, Color.green(argb) / 255f, Color.blue(argb) / 255f);
    GLES30.glUniform1f(pRoughLoc, rough);
    GLES30.glUniform1f(pAlphaLoc, 1.0f);
    GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 36);
  }

  private void drawJavaFallbackCharacter(CharacterDefinitionModel d, float t, float lipJaw) {
    GLES30.glUseProgram(simpleProg);
    GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, 0);
    GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, 0);
    int stride = 6 * 4;
    boxBuf.position(0);
    GLES30.glEnableVertexAttribArray(0);
    GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, stride, boxBuf);
    boxBuf.position(3);
    GLES30.glEnableVertexAttribArray(1);
    GLES30.glVertexAttribPointer(1, 3, GLES30.GL_FLOAT, false, stride, boxBuf);

    float bobY = (float) Math.sin(t * 2.0f) * 0.012f;
    float lLeg = 0f, rLeg = 0f, lArm = 0f, rArm = 0f, rArmZ = 5f;
    if ("walk".equals(d.clipName)) {
      float s = (float) Math.sin(t * 4.5f);
      lLeg = s * 28f; rLeg = -s * 28f; lArm = -s * 24f; rArm = s * 24f;
    } else if ("run".equals(d.clipName)) {
      float s = (float) Math.sin(t * 8.2f);
      lLeg = s * 48f; rLeg = -s * 48f; lArm = -s * 44f; rArm = s * 44f;
    } else if ("wave".equals(d.clipName)) {
      rArm = -140f; rArmZ = 22f + (float) Math.sin(t * 7.5f) * 18f;
    }

    float h = d.heightScale, sh = d.shoulderScale, ll = d.limbLengthScale, ts = d.torsoScale;
    float legLen = 0.80f * h * ll;
    float hipY = legLen + bobY;
    float torsoH = 0.48f * h * ts;
    float chestY = hipY + torsoH * 0.54f;
    float shoulderY = hipY + torsoH * 0.95f;
    float headY = shoulderY + 0.19f * h * d.headScale;

    drawLimb(-0.10f * sh, hipY, 0f, lLeg, 0f, legLen - 0.06f, 0.12f * d.waistScale, d.bottomColor, 0.82f);
    drawLimb( 0.10f * sh, hipY, 0f, rLeg, 0f, legLen - 0.06f, 0.12f * d.waistScale, d.bottomColor, 0.82f);
    drawBox(-0.10f * sh, 0.045f, 0.045f, 0.11f, 0.09f, 0.21f, 0f, 0f, 0f, d.shoesColor, 0.50f);
    drawBox( 0.10f * sh, 0.045f, 0.045f, 0.11f, 0.09f, 0.21f, 0f, 0f, 0f, d.shoesColor, 0.50f);
    drawBox(0f, chestY, 0f, 0.36f * sh, torsoH, 0.20f, 0f, 0f, 0f, d.topColor, 0.65f);
    drawLimb(-0.24f * sh, shoulderY, 0f, lArm, -5f, 0.46f * h * ll, 0.09f, d.skinColor, 0.48f);
    drawLimb( 0.24f * sh, shoulderY, 0f, rArm, rArmZ, 0.46f * h * ll, 0.09f, d.skinColor, 0.48f);
    drawBox(0f, headY, 0f, 0.21f * d.headScale, 0.24f * d.headScale, 0.20f * d.headScale, 0f, 0f, 0f, d.skinColor, 0.45f);
    drawBox(0f, headY - 0.05f * d.headScale, 0.11f * d.headScale, 0.06f * d.headScale,
        (0.014f + lipJaw * 0.001f) * d.headScale, 0.014f, 0f, 0f, 0f, 0xff9f4e45, 0.4f);

    GLES30.glDisableVertexAttribArray(0);
    GLES30.glDisableVertexAttribArray(1);
  }

  @Override
  public void onBackPressed() {
    if (!dirty) {
      super.onBackPressed();
      return;
    }
    new AlertDialog.Builder(this)
        .setTitle("تغييرات غير محفوظة")
        .setMessage("هل تريد حفظ التعديلات قبل الخروج؟")
        .setPositiveButton("حفظ وخروج", new DialogInterface.OnClickListener() {
          @Override public void onClick(DialogInterface d, int w) {
            saveCurrent(true);
            finish();
          }
        })
        .setNegativeButton("خروج بدون حفظ", new DialogInterface.OnClickListener() {
          @Override public void onClick(DialogInterface d, int w) { finish(); }
        })
        .setNeutralButton("إلغاء", null)
        .show();
  }

  @Override
  protected void onPause() {
    if (dirty && store != null && current != null) {
      saveCurrent(false);
    }
    super.onPause();
    if (glView != null) glView.onPause();
  }

  @Override
  protected void onResume() {
    super.onResume();
    if (glView != null) glView.onResume();
  }

  @Override
  protected void onDestroy() {
    if (engineHandle != 0L) {
      NativeEngineBridge.nativeDestroy(engineHandle);
      engineHandle = 0L;
    }
    super.onDestroy();
  }
}
