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
 * Native Android Character Editor & Studio (v3.1.14 / Engine 20.2.0-hybrid).
 * - Smooth sculpted C++20 procedural humanoid (3.7k-4.1k tris, 5 hair styles, 4 outfits, 4 accessories)
 * - Procedural PBR micro-detail (fabric weave, skin pores/blush, hair strand shimmer, shoe grain)
 * - Real 1024x1024 depth Shadow Map (3x3 PCF soft shadows) + ACES filmic + 3 lighting moods
 * - Live Text UTF-8 & Real Audio WAV/PCM RMS Lip Sync across all 15 VisemeChannel slots
 * - Toggleable on-device FPS / C++ build ms / RAM telemetry overlay
 * - Zero-permission SAF GLB 2.0 export/import/validation + UpdateFileProvider sharing
 */
public final class CharacterEditorActivity extends Activity implements GLSurfaceView.Renderer {
  private static final int REQ_EXPORT_GLB = 4101;
  private static final int REQ_IMPORT_GLB = 4102;
  private static final int REQ_IMPORT_WAV = 4103;
  private static final int VERT_FLOATS = 7; // px, py, pz, nx, ny, nz, matId

  private static final String[] LIGHTING_LABELS = {"استوديو", "ذهبي", "نيون"};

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
  private final WavLipSyncHelper wavHelper = new WavLipSyncHelper();
  private volatile boolean wavLipMode = false;
  private volatile String wavLabel = "";
  private volatile boolean lipSyncSpeakingUi = false;
  private volatile String lipSyncVisemeUi = "Sil";
  private volatile float lipSyncRmsUi = 0f;
  private boolean dirty = false;
  private long engineHandle = 0L;
  private String nativeVerStr = "Java";
  private volatile int lastNativeVertCount = 0;
  private volatile int lastNativeTriCount = 0;
  private volatile int rigViewMode = 0; // 0=mesh, 1=mesh+rig36 X-Ray, 2=rig36 only
  private volatile int boneCount = 36;
  private volatile boolean showPerfOverlay = false;
  private volatile boolean shadowReady = false;
  private final StudioShaderHelper.PerfMonitor perf = new StudioShaderHelper.PerfMonitor();

  private LinearLayout panelContent;
  private TextView titleLabel;
  private TextView statusLabel;
  private TextView perfOverlay;
  private TextView visemeBadge;
  private TextView rmsText;
  private View rmsFill;
  private TextView undoBtn;
  private TextView redoBtn;
  private TextView saveBtn;
  private TextView focusBtn;
  private TextView rigBtn;
  private TextView rigLegendOverlay;
  private TextView lightBtn;
  private TextView perfBtn;
  private String activeTab = "body";

  // GL programs & shadow FBO
  private int shadowProg = 0, shLightVpLoc, shModelLoc;
  private int shadowFbo = 0, shadowTex = 0;
  private int rigProg = 0, rModelLoc, rViewProjLoc, rAlphaLoc;
  private int rigVbo = 0, rigEbo = 0, rigVboCap = 0, rigEboCap = 0, rigIndexCount = 0;
  private FloatBuffer rigVertBuf;
  private IntBuffer rigIdxBuf;

  private int smoothProg = 0;
  private int sModelLoc, sViewProjLoc, sLightVpLoc, sShadowMapLoc, sShadowEnLoc, sCamLoc;
  private int sKeyDirLoc, sKeyColLoc, sFillDirLoc, sFillColLoc, sRimColLoc, sGroundBounceLoc;
  private int sTopRoughLoc, sTopMetalLoc;
  private final int[] sMatColorLoc = new int[11];

  private int simpleProg = 0;
  private int pModelLoc, pViewProjLoc, pLightVpLoc, pShadowMapLoc, pShadowEnLoc, pGridEnLoc;
  private int pAlbedoLoc, pRoughLoc, pAlphaLoc, pCamLoc, pKeyColLoc, pRimColLoc;

  // Dynamic VBO/EBO for C++20 smooth mesh
  private int smoothVbo = 0, smoothEbo = 0;
  private int smoothVboCapFloats = 0, smoothEboCapInts = 0, smoothIndexCount = 0;
  private int cachedTopologyKey = -1;
  private FloatBuffer smoothVertBuf;
  private IntBuffer smoothIdxBuf;

  private FloatBuffer boxBuf, discBuf;
  private int discVertCount = 0;
  private int vpWidth = 1, vpHeight = 1;

  private final float[] projMat = new float[16];
  private final float[] viewMat = new float[16];
  private final float[] vpMat = new float[16];
  private final float[] lightProjMat = new float[16];
  private final float[] lightViewMat = new float[16];
  private final float[] lightVpMat = new float[16];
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
    tv.setPadding(dp(10), dp(7), dp(10), dp(7));
    tv.setBackgroundColor(active ? 0xfff5c542 : 0xff1e293b);
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
    lp.setMarginEnd(dp(6));
    tv.setLayoutParams(lp);
    tv.setOnClickListener(listener);
    return tv;
  }

  private static FloatBuffer buildDiscBuffer(int segs) {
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
      boneCount = NativeEngineBridge.safeGetBoneCount();
    }

    store = new CharacterLibraryStore(this);
    List<CharacterDefinitionModel> all = store.listAll();
    String requestedId = getIntent().getStringExtra("character_id");
    current = all.get(0).copy();
    if (requestedId != null) {
      for (CharacterDefinitionModel item : all) {
        if (requestedId.equals(item.id)) {
          current = item.copy();
          break;
        }
      }
    }
    history.reset(current);
    renderDef = current.copy();

    scaleDetector = new ScaleGestureDetector(this, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
      @Override public boolean onScaleBegin(ScaleGestureDetector d) { scaling = true; return true; }
      @Override public boolean onScale(ScaleGestureDetector d) {
        float next = zoomDist / Math.max(0.5f, Math.min(2.0f, d.getScaleFactor()));
        zoomDist = Math.max(0.75f, Math.min(5.2f, next));
        return true;
      }
      @Override public void onScaleEnd(ScaleGestureDetector d) { scaling = false; }
    });

    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    root.setBackgroundColor(0xff0a0f1e);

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

    // Top bar
    LinearLayout topBar = new LinearLayout(this);
    topBar.setOrientation(LinearLayout.HORIZONTAL);
    topBar.setGravity(Gravity.CENTER_VERTICAL);
    topBar.setPadding(dp(8), dp(6), dp(8), dp(6));
    topBar.setBackgroundColor(0xaa0a0f1e);

    TextView backBtn = txt("→", 18, 0xfff5c542);
    backBtn.setPadding(dp(4), dp(2), dp(8), dp(2));
    backBtn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { onBackPressed(); }
    });
    topBar.addView(backBtn);

    titleLabel = txt(current.displayName, 13, 0xfff8fafc);
    titleLabel.setTypeface(Typeface.DEFAULT_BOLD);
    topBar.addView(titleLabel, new LinearLayout.LayoutParams(0, -2, 1));

    topBar.addView(chip("3D مشهد", false, new View.OnClickListener() {
      @Override public void onClick(View v) {
        if (dirty) saveCurrent(false);
        Intent i = new Intent(CharacterEditorActivity.this, StudioSceneActivity.class);
        i.putExtra("character_id", current.id);
        startActivity(i);
      }
    }));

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

    // Optional toggleable FPS / RAM overlay
    perfOverlay = txt("", 10, 0xff4ade80);
    perfOverlay.setTypeface(Typeface.MONOSPACE);
    perfOverlay.setPadding(dp(8), dp(6), dp(8), dp(6));
    perfOverlay.setBackgroundColor(0xcc050a14);
    perfOverlay.setVisibility(View.GONE);
    FrameLayout.LayoutParams perfLp = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.END);
    perfLp.topMargin = dp(48);
    perfLp.rightMargin = dp(8);
    vpFrame.addView(perfOverlay, perfLp);

    // Toggleable color-coded 36-bone anatomical legend when X-Ray / Bones mode is active
    rigLegendOverlay = txt(
        "● ذهبي: الجذع والعمود الفقري\n● سماوي: الذراعان والأصابع (6)\n● أخضر: الساقان وIK والقدمان\n● بنفسجي: الرأس والفك والعينان\n● برتقالي: فيزياء الشعر والثوب",
        9, 0xffe2e8f0);
    rigLegendOverlay.setPadding(dp(7), dp(5), dp(7), dp(5));
    rigLegendOverlay.setBackgroundColor(0xcc050a14);
    rigLegendOverlay.setVisibility(View.GONE);
    FrameLayout.LayoutParams legLp = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.START);
    legLp.topMargin = dp(48);
    legLp.leftMargin = dp(8);
    vpFrame.addView(rigLegendOverlay, legLp);

    // Bottom viewport HUD
    LinearLayout hudBottom = new LinearLayout(this);
    hudBottom.setOrientation(LinearLayout.HORIZONTAL);
    hudBottom.setGravity(Gravity.CENTER_VERTICAL);
    hudBottom.setPadding(dp(8), dp(5), dp(8), dp(5));
    hudBottom.setBackgroundColor(0xa60a0f1e);

    statusLabel = txt("", 10, 0xff38bdf8);
    hudBottom.addView(statusLabel, new LinearLayout.LayoutParams(0, -2, 1));

    perfBtn = txt(" أداء ", 10, 0xffcbd5e1);
    perfBtn.setPadding(dp(4), dp(2), dp(4), dp(2));
    perfBtn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) {
        showPerfOverlay = !showPerfOverlay;
        perfOverlay.setVisibility(showPerfOverlay ? View.VISIBLE : View.GONE);
        perfBtn.setTextColor(showPerfOverlay ? 0xff4ade80 : 0xffcbd5e1);
      }
    });
    hudBottom.addView(perfBtn);

    rigBtn = txt(" هيكل ", 10, 0xffcbd5e1);
    rigBtn.setPadding(dp(4), dp(2), dp(4), dp(2));
    rigBtn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) {
        rigViewMode = (rigViewMode + 1) % 3;
        rigBtn.setText(rigViewMode == 0 ? " هيكل " : (rigViewMode == 1 ? " X-Ray " : " عظام "));
        rigBtn.setTextColor(rigViewMode == 0 ? 0xffcbd5e1 : 0xfff5c542);
        if (rigLegendOverlay != null) {
          rigLegendOverlay.setVisibility(rigViewMode == 0 ? View.GONE : View.VISIBLE);
        }
      }
    });
    hudBottom.addView(rigBtn);

    focusBtn = txt(" وجه ", 11, 0xfff5c542);
    focusBtn.setPadding(dp(5), dp(2), dp(5), dp(2));
    focusBtn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { toggleCameraFocus(); }
    });
    hudBottom.addView(focusBtn);

    lightBtn = txt(" " + LIGHTING_LABELS[current.lightingPreset] + " ", 11, 0xffe2e8f0);
    lightBtn.setPadding(dp(5), dp(2), dp(5), dp(2));
    lightBtn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) {
        current.lightingPreset = (current.lightingPreset + 1) % 3;
        lightBtn.setText(" " + LIGHTING_LABELS[current.lightingPreset] + " ");
        mutateLiveOnly(true);
      }
    });
    hudBottom.addView(lightBtn);

    TextView zoomIn = txt("+", 15, 0xfff8fafc);
    zoomIn.setPadding(dp(5), 0, dp(3), 0);
    zoomIn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { zoomDist = Math.max(0.75f, zoomDist - 0.30f); }
    });
    TextView zoomOut = txt("−", 15, 0xfff8fafc);
    zoomOut.setPadding(dp(3), 0, dp(5), 0);
    zoomOut.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { zoomDist = Math.min(5.2f, zoomDist + 0.30f); }
    });
    hudBottom.addView(zoomIn);
    hudBottom.addView(zoomOut);
    vpFrame.addView(hudBottom, new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM));

    root.addView(vpFrame, new LinearLayout.LayoutParams(-1, 0, 0.49f));

    // Tabs
    HorizontalScrollView tabScroll = new HorizontalScrollView(this);
    tabScroll.setBackgroundColor(0xff11192e);
    tabScroll.setPadding(dp(8), dp(6), dp(8), dp(6));
    LinearLayout tabRow = new LinearLayout(this);
    tabRow.setOrientation(LinearLayout.HORIZONTAL);
    final String[][] tabs = {
        {"library", "المكتبة"},
        {"body", "الجسم"},
        {"face", "الوجه والنطق"},
        {"appearance", "المظهر والأزياء"},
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
      statusLabel.setText(String.format("JNI %s · %d عظمة · %d مثلث%s",
          nativeVerStr, boneCount, tris, vis));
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
    rmsText = null;
    rmsFill = null;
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
    panelContent.addView(txt(String.format("الشخصيات المحفوظة (%d) · تظهر مباشرة في الاستوديوهات السبعة 3D", all.size()),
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
      TextView info = txt(item.displayName + "\nمراجعة #" + item.revision + " · " + item.topStyle + " · " + item.hairStyle,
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
    // Lip Sync Studio Card: Text UTF-8 + Real Audio WAV/PCM RMS
    LinearLayout lipCard = new LinearLayout(this);
    lipCard.setOrientation(LinearLayout.VERTICAL);
    lipCard.setPadding(dp(10), dp(10), dp(10), dp(10));
    lipCard.setBackgroundColor(0xff141d33);

    LinearLayout lipHeader = new LinearLayout(this);
    lipHeader.setOrientation(LinearLayout.HORIZONTAL);
    lipHeader.setGravity(Gravity.CENTER_VERTICAL);
    TextView lipTitle = txt(wavLipMode ? "مزامنة الشفاه بالصوت (WAV RMS)" : "مزامنة الشفاه الحية (Viseme)", 13, 0xfff5c542);
    lipTitle.setTypeface(Typeface.DEFAULT_BOLD);
    lipHeader.addView(lipTitle, new LinearLayout.LayoutParams(0, -2, 1));
    visemeBadge = txt("Viseme: " + lipSyncVisemeUi, 11, 0xff38bdf8);
    lipHeader.addView(visemeBadge);
    lipCard.addView(lipHeader);

    // Real-time RMS Energy Meter
    rmsText = txt(wavLabel.isEmpty() ? "مستوى الصوت RMS: 0%" : ("المصدر: " + wavLabel), 10, 0xff94a3b8);
    rmsText.setPadding(0, dp(4), 0, dp(2));
    lipCard.addView(rmsText);
    FrameLayout rmsTrack = new FrameLayout(this);
    rmsTrack.setBackgroundColor(0xff0a0f1e);
    rmsFill = new View(this);
    rmsFill.setBackgroundColor(0xff4ade80);
    rmsTrack.addView(rmsFill, new FrameLayout.LayoutParams(dp(4), dp(8)));
    lipCard.addView(rmsTrack, new LinearLayout.LayoutParams(-1, dp(8)));

    // WAV Audio Lip Sync Controls
    HorizontalScrollView wavScroll = new HorizontalScrollView(this);
    LinearLayout wavRow = new LinearLayout(this);
    wavRow.setOrientation(LinearLayout.HORIZONTAL);
    wavRow.setPadding(0, dp(8), 0, dp(4));
    wavRow.addView(chip("🎙 صوت WAV تجريبي", wavLipMode && wavHelper.isPlaying(), new View.OnClickListener() {
      @Override public void onClick(View v) { playDemoWavLipSync(); }
    }));
    wavRow.addView(chip("📂 استيراد WAV", false, new View.OnClickListener() {
      @Override public void onClick(View v) { startImportWavSaf(); }
    }));
    if (wavLipMode) {
      wavRow.addView(chip("■ إيقاف الصوت", false, new View.OnClickListener() {
        @Override public void onClick(View v) {
          wavHelper.stop();
          wavLipMode = false;
          wavLabel = "";
          renderPanel();
        }
      }));
    }
    wavScroll.addView(wavRow);
    lipCard.addView(wavScroll);

    // Text Lip Sync script input
    final EditText scriptInput = new EditText(this);
    scriptInput.setText(current.lipSyncText);
    scriptInput.setHint("أو اكتب جملة بالعربية أو الإنجليزية...");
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
    lipActions.setPadding(0, dp(4), 0, 0);
    lipActions.addView(chip(current.lipSyncActive && !wavLipMode ? "■ إيقاف النص" : "▶ نطق النص",
        current.lipSyncActive && !wavLipMode, new View.OnClickListener() {
          @Override public void onClick(View v) {
            wavHelper.stop();
            wavLipMode = false;
            current.lipSyncActive = !current.lipSyncActive;
            if (current.lipSyncActive && !faceFocus) toggleCameraFocus();
            applyModel(current, false);
          }
        }));
    final String[] phrases = {"مرحبا يا راكان", "أهلاً بكم في الاستوديو", "Hello world!"};
    for (final String ph : phrases) {
      lipActions.addView(chip(ph, false, new View.OnClickListener() {
        @Override public void onClick(View v) {
          wavHelper.stop();
          wavLipMode = false;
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

  private void playDemoWavLipSync() {
    byte[] wav = WavLipSyncHelper.buildDemoSpeechWav();
    activateWavBytes(wav, "صوت تجريبي عربي (3.2 ث)", true);
  }

  private void activateWavBytes(byte[] wav, String label, boolean loop) {
    int[] info = NativeEngineBridge.safeLoadWavLipSync(engineHandle, wav);
    float durSec = 3.2f;
    if (info != null && info.length == 3) {
      if (info[0] != 1) {
        Toast.makeText(this, "ملف WAV غير مدعوم (يلزم PCM 8/16-bit)", Toast.LENGTH_LONG).show();
        return;
      }
      durSec = Math.max(0.1f, info[2] * 0.001f);
      wavLabel = label + " · " + info[1] + " إطار";
    } else {
      wavLabel = label + " (Java)";
    }
    current.lipSyncActive = false;
    wavLipMode = true;
    wavHelper.playWavBytes(this, wav, durSec, loop);
    if (!faceFocus) toggleCameraFocus();
    renderPanel();
  }

  private void startImportWavSaf() {
    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
    intent.addCategory(Intent.CATEGORY_OPENABLE);
    intent.setType("audio/*");
    try {
      startActivityForResult(intent, REQ_IMPORT_WAV);
    } catch (Exception e) {
      Toast.makeText(this, "تعذّر فتح منتقي الصوت", Toast.LENGTH_SHORT).show();
    }
  }

  private void renderAppearanceTab() {
    panelContent.addView(txt("إضاءة الاستوديو (Shadow Map PCF 1024):", 13, 0xffe2e8f0));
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

    addSwatches("لون البشرة (PBR Wrap-SSS + مسام)", SKIN_SWATCHES, current.skinColor, new ColorSetter() {
      @Override public void apply(int c) { current.skinColor = c; }
    });

    panelContent.addView(txt("الشعر والغطاء (5 أنماط):", 13, 0xffe2e8f0));
    HorizontalScrollView hairScroll = new HorizontalScrollView(this);
    LinearLayout hairRow = new LinearLayout(this);
    hairRow.setPadding(0, dp(4), 0, 0);
    final String[][] hairs = {
        {"short", "قصير"}, {"medium", "متوسط"}, {"cap", "قبعة"},
        {"ponytail", "ذيل حصان"}, {"shemagh", "شماغ وعقال"},
    };
    for (final String[] h : hairs) {
      hairRow.addView(chip(h[1], h[0].equals(current.hairStyle), new View.OnClickListener() {
        @Override public void onClick(View v) {
          current.hairStyle = h[0];
          applyModel(current, true);
        }
      }));
    }
    hairScroll.addView(hairRow);
    panelContent.addView(hairScroll);
    addSwatches("لون الشعر", HAIR_SWATCHES, current.hairColor, new ColorSetter() {
      @Override public void apply(int c) { current.hairColor = c; }
    });

    panelContent.addView(txt("الملابس والأزياء (4 أنماط + نسيج PBR):", 13, 0xffe2e8f0));
    HorizontalScrollView topScroll = new HorizontalScrollView(this);
    LinearLayout topRow = new LinearLayout(this);
    topRow.setPadding(0, dp(4), 0, 0);
    final String[][] tops = {{"tee", "تيشيرت"}, {"jacket", "جاكيت"}, {"armor", "درع"}, {"thobe", "ثوب"}};
    for (final String[] t : tops) {
      topRow.addView(chip(t[1], t[0].equals(current.topStyle), new View.OnClickListener() {
        @Override public void onClick(View v) {
          current.topStyle = t[0];
          applyModel(current, true);
        }
      }));
    }
    topScroll.addView(topRow);
    panelContent.addView(topScroll);

    panelContent.addView(txt("الإكسسوارات:", 13, 0xffe2e8f0));
    HorizontalScrollView accScroll = new HorizontalScrollView(this);
    LinearLayout accRow = new LinearLayout(this);
    accRow.setPadding(0, dp(4), 0, 0);
    final String[][] accs = {{"none", "بدون"}, {"glasses", "نظارة"}, {"backpack", "حقيبة"}, {"circlet", "تاج/إكليل"}};
    for (final String[] a : accs) {
      accRow.addView(chip(a[1], a[0].equals(current.accessory), new View.OnClickListener() {
        @Override public void onClick(View v) {
          current.accessory = a[0];
          applyModel(current, true);
        }
      }));
    }
    accScroll.addView(accRow);
    panelContent.addView(accScroll);

    addSwatches("لون الجزء العلوي / الثوب", CLOTH_SWATCHES, current.topColor, new ColorSetter() {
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
    panelContent.addView(txt("الحركة والفيزياء والهيكل (" + boneCount + " عظمة)", 13, 0xffe2e8f0));
    HorizontalScrollView clipScroll = new HorizontalScrollView(this);
    LinearLayout row = new LinearLayout(this);
    row.setPadding(0, dp(6), 0, dp(6));
    final String[][] clips = {
        {"idle", "سكون"}, {"walk", "مشي IK"}, {"run", "ركض IK"},
        {"wave", "تلويح"}, {"combat", "قتال"}, {"talk", "حوار"},
        {"victory", "نصر"}, {"stealth", "تسلل"}
    };
    for (final String[] c : clips) {
      row.addView(chip(c[1], c[0].equals(current.clipName), new View.OnClickListener() {
        @Override public void onClick(View v) {
          current.clipName = c[0];
          applyModel(current, true);
        }
      }));
    }
    clipScroll.addView(row);
    panelContent.addView(clipScroll);

    addSlider("سرعة الحركة", 0.25f, 2.25f, current.animSpeed, new SliderSetter() {
      @Override public void apply(float v) { current.animSpeed = v; }
    });
    addSlider("قوة الرياح (الشماغ/الذيل/الثوب)", 0.0f, 2.0f, current.windStrength, new SliderSetter() {
      @Override public void apply(float v) { current.windStrength = v; }
    });
    addSlider("تخميد الفيزياء (ارتداد ↔ هدوء)", 0.1f, 1.0f, current.physicsDamping, new SliderSetter() {
      @Override public void apply(float v) { current.physicsDamping = v; }
    });
    addSlider("التفات الرأس والعينين (Look-At)", -65f, 65f, current.lookAtYawDeg, new SliderSetter() {
      @Override public void apply(float v) { current.lookAtYawDeg = v; }
    });

    panelContent.addView(txt("محرر الوضعيات اليدوي (Pose Editor — يؤثر على المجسّم وهيكل 36 عظمة):", 12, 0xfff5c542));
    addSlider("ميل الجذع والعمود الفقري", -40f, 40f, current.spinePitchDeg, new SliderSetter() {
      @Override public void apply(float v) { current.spinePitchDeg = v; }
    });
    addSlider("رفع الذراع اليسرى", -110f, 110f, current.leftArmRaiseDeg, new SliderSetter() {
      @Override public void apply(float v) { current.leftArmRaiseDeg = v; }
    });
    addSlider("رفع الذراع اليمنى", -110f, 110f, current.rightArmRaiseDeg, new SliderSetter() {
      @Override public void apply(float v) { current.rightArmRaiseDeg = v; }
    });
    addSlider("فتح الفك اليدوي", 0f, 28f, current.jawOpenOverrideDeg, new SliderSetter() {
      @Override public void apply(float v) { current.jawOpenOverrideDeg = v; }
    });
    addSlider("ثني المرفقين (ذراعي القتال والحوار)", 0f, 110f, current.elbowBendDeg, new SliderSetter() {
      @Override public void apply(float v) { current.elbowBendDeg = v; }
    });
    addSlider("إمالة الرأس التعبيرية", -35f, 35f, current.headTiltDeg, new SliderSetter() {
      @Override public void apply(float v) { current.headTiltDeg = v; }
    });
    addSlider("رفع الكتفين (توتر / فخر)", -18f, 24f, current.shoulderShrugDeg, new SliderSetter() {
      @Override public void apply(float v) { current.shoulderShrugDeg = v; }
    });
    addSlider("نزول الركبتين / وقفة قتالية", 0f, 55f, current.kneeSquatDeg, new SliderSetter() {
      @Override public void apply(float v) { current.kneeSquatDeg = v; }
    });

    panelContent.addView(txt("شرائح تعبيرات الوجه السريعة:", 11, 0xfff5c542));
    HorizontalScrollView qFaceScroll = new HorizontalScrollView(this);
    LinearLayout qFaceRow = new LinearLayout(this);
    qFaceRow.setPadding(0, dp(4), 0, dp(6));
    final String[][] qFaces = {
        {"neutral", "طبيعي"}, {"smile", "سعيد"}, {"angry", "غاضب"}, {"surprise", "مندهش"}
    };
    for (final String[] qf : qFaces) {
      qFaceRow.addView(chip(qf[1], qf[0].equals(current.expressionPreset), new View.OnClickListener() {
        @Override public void onClick(View v) {
          current.expressionPreset = qf[0];
          if ("angry".equals(qf[0])) {
            current.shoulderShrugDeg = 8f;
            current.headTiltDeg = -4f;
          } else if ("smile".equals(qf[0])) {
            current.shoulderShrugDeg = 0f;
            current.headTiltDeg = 6f;
          } else if ("surprise".equals(qf[0])) {
            current.shoulderShrugDeg = 12f;
            current.jawOpenOverrideDeg = 10f;
          } else {
            current.shoulderShrugDeg = 0f;
            current.headTiltDeg = 0f;
            current.jawOpenOverrideDeg = 0f;
          }
          applyModel(current, true);
        }
      }));
    }
    qFaceScroll.addView(qFaceRow);
    panelContent.addView(qFaceScroll);

    panelContent.addView(chip("إعادة ضبط الوضعية اليدوية", false, new View.OnClickListener() {
      @Override public void onClick(View v) {
        current.spinePitchDeg = 0f;
        current.leftArmRaiseDeg = 0f;
        current.rightArmRaiseDeg = 0f;
        current.jawOpenOverrideDeg = 0f;
        current.elbowBendDeg = 0f;
        current.headTiltDeg = 0f;
        current.shoulderShrugDeg = 0f;
        current.kneeSquatDeg = 0f;
        current.lookAtYawDeg = 0f;
        applyModel(current, true);
      }
    }));

    LinearLayout rigRow = new LinearLayout(this);
    rigRow.setPadding(0, dp(4), 0, dp(8));
    final String[] rLabels = {"مجسّم فقط", "مجسّم + هيكل X-Ray", "هيكل 36 عظمة"};
    for (int i = 0; i < rLabels.length; i++) {
      final int idx = i;
      rigRow.addView(chip(rLabels[i], rigViewMode == idx, new View.OnClickListener() {
        @Override public void onClick(View v) {
          rigViewMode = idx;
          if (rigBtn != null) {
            rigBtn.setText(rigViewMode == 0 ? " هيكل " : (rigViewMode == 1 ? " X-Ray " : " عظام "));
            rigBtn.setTextColor(rigViewMode == 0 ? 0xffcbd5e1 : 0xfff5c542);
          }
          renderPanel();
        }
      }));
    }
    panelContent.addView(rigRow);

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
        "\nاضغط زر «أداء» أسفل شاشة العرض لعرض FPS وRAM ووقت بناء C++20 الحقيقي على هاتفك.",
        12, 0xff94a3b8));
  }

  // ==================== Zero-Permission GLB 2.0 SAF Export / Validation / Share ====================

  private byte[] buildGlbBytes() {
    float t = ((System.currentTimeMillis() - startMs) * 0.001f) * current.animSpeed;
    return NativeEngineBridge.safeExportGlbColored(
        engineHandle,
        current.toNativeParams(t, 0f, 0f, 0f, 0f),
        current.toNativeMaterialColors11());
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
    try { startActivityForResult(intent, REQ_EXPORT_GLB); }
    catch (Exception e) { pendingGlbExport = null; Toast.makeText(this, "تعذّر فتح منتقي الملفات", Toast.LENGTH_SHORT).show(); }
  }

  private void startImportGlbSaf() {
    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
    intent.addCategory(Intent.CATEGORY_OPENABLE);
    intent.setType("*/*");
    try { startActivityForResult(intent, REQ_IMPORT_GLB); }
    catch (Exception e) { Toast.makeText(this, "تعذّر فتح منتقي الملفات", Toast.LENGTH_SHORT).show(); }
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
      try { fos.write(glb); fos.flush(); } finally { fos.close(); }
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
        try { os.write(glb); os.flush(); } finally { os.close(); }
        int[] check = NativeEngineBridge.safeValidateGlb(engineHandle, glb);
        Toast.makeText(this, String.format("تم تصدير GLB 2.0 (%.1f KB) · %s",
            glb.length / 1024f, (check != null && check[0] == 1) ? "صالح ✓" : "تحقق"), Toast.LENGTH_LONG).show();
      } catch (Exception e) {
        Toast.makeText(this, "فشل حفظ ملف GLB", Toast.LENGTH_SHORT).show();
      }
    } else if (requestCode == REQ_IMPORT_GLB) {
      try {
        InputStream is = getContentResolver().openInputStream(uri);
        if (is == null) throw new IllegalStateException("null_stream");
        byte[] bytes;
        try { bytes = WavLipSyncHelper.readAllLimited(is); } finally { is.close(); }
        int[] info = NativeEngineBridge.safeValidateGlb(engineHandle, bytes);
        String report = (info != null && info.length == 4)
            ? String.format("الحالة: %s\nإصدار glTF: %d\nJSON: %d B · BIN: %d B\nالإجمالي: %d B",
                info[0] == 1 ? "صالح ✓" : "غير صالح ✗", info[1], info[2], info[3], bytes.length)
            : String.format("فحص Java الاحتياطي · الحجم: %d B", bytes.length);
        new AlertDialog.Builder(this).setTitle("تقرير فحص GLB 2.0").setMessage(report)
            .setPositiveButton("حسناً", null).show();
      } catch (Exception e) {
        Toast.makeText(this, "تعذّرت قراءة ملف GLB", Toast.LENGTH_SHORT).show();
      }
    } else if (requestCode == REQ_IMPORT_WAV) {
      try {
        InputStream is = getContentResolver().openInputStream(uri);
        if (is == null) throw new IllegalStateException("null_stream");
        byte[] wav;
        try { wav = WavLipSyncHelper.readAllLimited(is); } finally { is.close(); }
        activateWavBytes(wav, "ملف WAV مستورد (" + (wav.length / 1024) + " KB)", true);
      } catch (Exception e) {
        Toast.makeText(this, "تعذّرت قراءة ملف الصوت WAV", Toast.LENGTH_SHORT).show();
      }
    }
  }

  private interface NameCallback { void onDone(String name); }

  private void promptName(String title, String initial, final NameCallback cb) {
    final EditText input = new EditText(this);
    input.setText(initial);
    new AlertDialog.Builder(this).setTitle(title).setView(input)
        .setPositiveButton("موافق", new DialogInterface.OnClickListener() {
          @Override public void onClick(DialogInterface d, int w) { cb.onDone(input.getText().toString()); }
        }).setNegativeButton("إلغاء", null).show();
  }

  private void showJsonDialog() {
    try {
      final EditText box = new EditText(this);
      box.setText(current.toJson().toString(2));
      box.setTextSize(10);
      new AlertDialog.Builder(this).setTitle("بيان RKC JSON (تصدير / استيراد)").setView(box)
          .setPositiveButton("استيراد النص", new DialogInterface.OnClickListener() {
            @Override public void onClick(DialogInterface d, int w) {
              CharacterDefinitionModel imp = store.importJson(box.getText().toString());
              if (imp != null) {
                current = imp.copy(); renderDef = current.copy(); history.reset(current);
                dirty = false; refreshStatus(); renderPanel();
                Toast.makeText(CharacterEditorActivity.this, "تم الاستيراد بنجاح", Toast.LENGTH_SHORT).show();
              } else {
                Toast.makeText(CharacterEditorActivity.this, "صيغة JSON غير صالحة", Toast.LENGTH_SHORT).show();
              }
            }
          }).setNegativeButton("إغلاق", null).show();
    } catch (Exception e) {
      Toast.makeText(this, "تعذّر التصدير", Toast.LENGTH_SHORT).show();
    }
  }

  // ==================== OpenGL ES 3.0 Renderer (Shadow Map + Procedural PBR + ACES) ====================

  @Override
  public void onSurfaceCreated(GL10 unused, EGLConfig config) {
    GLES30.glEnable(GLES30.GL_DEPTH_TEST);
    GLES30.glEnable(GLES30.GL_BLEND);
    GLES30.glBlendFunc(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA);

    shadowProg = StudioShaderHelper.linkProgram(StudioShaderHelper.VS_SHADOW, StudioShaderHelper.FS_SHADOW);
    shLightVpLoc = GLES30.glGetUniformLocation(shadowProg, "uLightVp");
    shModelLoc = GLES30.glGetUniformLocation(shadowProg, "uModel");
    int[] sf = StudioShaderHelper.createShadowFbo();
    shadowFbo = sf[0];
    shadowTex = sf[1];
    shadowReady = (shadowFbo != 0 && shadowTex != 0);

    smoothProg = StudioShaderHelper.linkProgram(StudioShaderHelper.VS_SMOOTH, StudioShaderHelper.FS_SMOOTH);
    sModelLoc = GLES30.glGetUniformLocation(smoothProg, "uModel");
    sViewProjLoc = GLES30.glGetUniformLocation(smoothProg, "uViewProj");
    sLightVpLoc = GLES30.glGetUniformLocation(smoothProg, "uLightVp");
    sShadowMapLoc = GLES30.glGetUniformLocation(smoothProg, "uShadowMap");
    sShadowEnLoc = GLES30.glGetUniformLocation(smoothProg, "uShadowEnabled");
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

    simpleProg = StudioShaderHelper.linkProgram(StudioShaderHelper.VS_SIMPLE, StudioShaderHelper.FS_SIMPLE);
    pModelLoc = GLES30.glGetUniformLocation(simpleProg, "uModel");
    pViewProjLoc = GLES30.glGetUniformLocation(simpleProg, "uViewProj");
    pLightVpLoc = GLES30.glGetUniformLocation(simpleProg, "uLightVp");
    pShadowMapLoc = GLES30.glGetUniformLocation(simpleProg, "uShadowMap");
    pShadowEnLoc = GLES30.glGetUniformLocation(simpleProg, "uShadowEnabled");
    pGridEnLoc = GLES30.glGetUniformLocation(simpleProg, "uGridEnabled");
    pAlbedoLoc = GLES30.glGetUniformLocation(simpleProg, "uAlbedo");
    pRoughLoc = GLES30.glGetUniformLocation(simpleProg, "uRoughness");
    pAlphaLoc = GLES30.glGetUniformLocation(simpleProg, "uAlpha");
    pCamLoc = GLES30.glGetUniformLocation(simpleProg, "uCameraPos");
    pKeyColLoc = GLES30.glGetUniformLocation(simpleProg, "uKeyColor");
    pRimColLoc = GLES30.glGetUniformLocation(simpleProg, "uRimColor");

    int[] bufs = new int[4];
    GLES30.glGenBuffers(4, bufs, 0);
    smoothVbo = bufs[0];
    smoothEbo = bufs[1];
    rigVbo = bufs[2];
    rigEbo = bufs[3];
    smoothVboCapFloats = 0;
    smoothEboCapInts = 0;
    rigVboCap = 0;
    rigEboCap = 0;
    rigIndexCount = 0;
    cachedTopologyKey = -1;

    rigProg = StudioShaderHelper.linkProgram(StudioShaderHelper.VS_RIG, StudioShaderHelper.FS_RIG);
    rModelLoc = GLES30.glGetUniformLocation(rigProg, "uModel");
    rViewProjLoc = GLES30.glGetUniformLocation(rigProg, "uViewProj");
    rAlphaLoc = GLES30.glGetUniformLocation(rigProg, "uAlpha");
  }

  @Override
  public void onSurfaceChanged(GL10 unused, int w, int h) {
    vpWidth = Math.max(1, w);
    vpHeight = Math.max(1, h);
    GLES30.glViewport(0, 0, vpWidth, vpHeight);
    float ratio = (float) vpWidth / (float) vpHeight;
    Matrix.perspectiveM(projMat, 0, 38f, ratio, 0.08f, 40f);
  }

  private float computeAutoBlink(float elapsedSec, boolean enabled) {
    if (!enabled) return 0f;
    float phase = elapsedSec % 4.2f;
    if (phase > 3.95f && phase < 4.14f) {
      return (float) Math.sin(((phase - 3.95f) / 0.19f) * Math.PI);
    }
    return 0f;
  }

  @Override
  public void onDrawFrame(GL10 unused) {
    perf.onFrameStart(System.nanoTime());
    CharacterDefinitionModel d = renderDef;
    if (d == null) return;

    long nowMs = System.currentTimeMillis();
    float elapsedSec = (nowMs - startMs) * 0.001f;
    float animTime = elapsedSec * d.animSpeed;

    float bgR = 0.055f, bgG = 0.082f, bgB = 0.15f;
    float kDx = 0.48f, kDy = 0.72f, kDz = 0.62f;
    float kCr = 1.15f, kCg = 1.10f, kCb = 1.02f;
    float fDx = -0.65f, fDy = 0.25f, fDz = 0.35f;
    float fCr = 0.34f, fCg = 0.45f, fCb = 0.65f;
    float rCr = 0.55f, rCg = 0.70f, rCb = 0.95f;
    float gBr = 0.14f, gBg = 0.16f, gBb = 0.22f;
    int ringCol = 0xff38bdf8;
    if (d.lightingPreset == 1) {
      bgR = 0.11f; bgG = 0.085f; bgB = 0.13f;
      kDx = 0.78f; kDy = 0.42f; kDz = 0.50f;
      kCr = 1.38f; kCg = 0.95f; kCb = 0.58f;
      fCr = 0.28f; fCg = 0.38f; fCb = 0.62f;
      rCr = 1.00f; rCg = 0.62f; rCb = 0.25f;
      gBr = 0.22f; gBg = 0.14f; gBb = 0.10f;
      ringCol = 0xfff5c542;
    } else if (d.lightingPreset == 2) {
      bgR = 0.03f; bgG = 0.06f; bgB = 0.12f;
      kDx = -0.55f; kDy = 0.62f; kDz = 0.65f;
      kCr = 0.52f; kCg = 1.12f; kCb = 1.38f;
      fDx = 0.70f; fDy = 0.30f; fDz = 0.25f;
      fCr = 0.92f; fCg = 0.22f; fCb = 0.78f;
      rCr = 0.25f; rCg = 0.95f; rCb = 1.00f;
      gBr = 0.06f; gBg = 0.10f; gBb = 0.18f;
      ringCol = 0xff22d3ee;
    }

    // Evaluate Lip Sync (WAV RMS mode takes priority over Text mode)
    float lipJaw = 0f, lipRound = 0f, lipSpread = 0f, rmsVal = 0f;
    boolean speaking = false;
    int visIdx = 0;
    if (wavLipMode && wavHelper.isPlaying()) {
      float wt = wavHelper.currentTimeSec();
      float[] ws = NativeEngineBridge.safeEvaluateWavLipSync(engineHandle, wt, true);
      if (ws != null && ws.length == 6) {
        lipJaw = ws[0]; lipRound = ws[1]; lipSpread = ws[2];
        visIdx = Math.max(0, Math.min(StudioShaderHelper.VISEME_NAMES.length - 1, Math.round(ws[3])));
        speaking = ws[4] > 0.5f;
        rmsVal = ws[5];
      }
    } else if (d.lipSyncActive && d.lipSyncText != null && !d.lipSyncText.trim().isEmpty()) {
      float[] lip = NativeEngineBridge.safeEvaluateLipSync(engineHandle, d.lipSyncText, elapsedSec, true);
      if (lip != null && lip.length == 5) {
        lipJaw = lip[0]; lipRound = lip[1]; lipSpread = lip[2];
        visIdx = Math.max(0, Math.min(StudioShaderHelper.VISEME_NAMES.length - 1, Math.round(lip[3])));
        speaking = lip[4] > 0.5f;
        rmsVal = speaking ? Math.min(1f, lipJaw / 24f) : 0f;
      }
    }
    lipSyncSpeakingUi = speaking;
    lipSyncVisemeUi = StudioShaderHelper.VISEME_NAMES[visIdx];
    lipSyncRmsUi = rmsVal;

    // Upload latest smooth C++20 character mesh
    boolean hasSmoothMesh = false;
    if (engineHandle != 0L && NativeEngineBridge.isLoaded()) {
      try {
        float blinkAmt = computeAutoBlink(elapsedSec, d.autoBlink);
        float[] params = d.toNativeParams(animTime, blinkAmt, lipJaw, lipRound, lipSpread);
        int topoKey = (d.hairStyleId() << 8) | (d.topStyleId() << 4) | d.accessoryId();
        if (topoKey != cachedTopologyKey || smoothIndexCount == 0) {
          int[] idx = NativeEngineBridge.safeGetCharacterIndices(engineHandle, params);
          if (idx != null && idx.length > 0) {
            if (smoothIdxBuf == null || idx.length > smoothEboCapInts) {
              smoothEboCapInts = Math.max(idx.length, 24576);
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

        long t0 = System.nanoTime();
        float[] verts = NativeEngineBridge.safeBuildCharacterVertices(engineHandle, params);
        perf.cppBuildMs = (System.nanoTime() - t0) / 1_000_000f;
        if (verts != null && verts.length > 0 && smoothIndexCount > 0) {
          lastNativeVertCount = verts.length / VERT_FLOATS;
          if (smoothVertBuf == null || verts.length > smoothVboCapFloats) {
            smoothVboCapFloats = Math.max(verts.length, 24576);
            ByteBuffer vb = ByteBuffer.allocateDirect(smoothVboCapFloats * 4);
            vb.order(ByteOrder.nativeOrder());
            smoothVertBuf = vb.asFloatBuffer();
          }
          smoothVertBuf.clear();
          smoothVertBuf.put(verts).position(0);
          GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, smoothVbo);
          GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, verts.length * 4, smoothVertBuf, GLES30.GL_DYNAMIC_DRAW);
          hasSmoothMesh = true;
        }
      } catch (Throwable ignored) {
        hasSmoothMesh = false;
      }
    }

    // Build light view-projection matrix
    Matrix.orthoM(lightProjMat, 0, -1.75f, 1.75f, -1.6f, 2.5f, 0.5f, 10.0f);
    Matrix.setLookAtM(lightViewMat, 0, kDx * 4.0f, kDy * 4.0f + 0.9f, kDz * 4.0f, 0f, 0.85f, 0f, 0f, 1f, 0f);
    Matrix.multiplyMM(lightVpMat, 0, lightProjMat, 0, lightViewMat, 0);

    // Pass 1: Hardware Shadow Map depth pass (1024x1024)
    if (shadowReady && hasSmoothMesh) {
      GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, shadowFbo);
      GLES30.glViewport(0, 0, StudioShaderHelper.SHADOW_SIZE, StudioShaderHelper.SHADOW_SIZE);
      GLES30.glClear(GLES30.GL_DEPTH_BUFFER_BIT);
      GLES30.glUseProgram(shadowProg);
      GLES30.glUniformMatrix4fv(shLightVpLoc, 1, false, lightVpMat, 0);
      GLES30.glUniformMatrix4fv(shModelLoc, 1, false, identMat, 0);
      GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, smoothVbo);
      GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, smoothEbo);
      GLES30.glEnableVertexAttribArray(0);
      GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, VERT_FLOATS * 4, 0);
      GLES30.glDrawElements(GLES30.GL_TRIANGLES, smoothIndexCount, GLES30.GL_UNSIGNED_INT, 0);
      GLES30.glDisableVertexAttribArray(0);
      GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
      GLES30.glViewport(0, 0, vpWidth, vpHeight);
    }

    // Pass 2: Main color pass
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

    if (shadowReady) {
      GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
      GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, shadowTex);
    }

    // Pedestal with procedural grid + shadow reception
    GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, 0);
    GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, 0);
    GLES30.glUseProgram(simpleProg);
    GLES30.glUniformMatrix4fv(pViewProjLoc, 1, false, vpMat, 0);
    GLES30.glUniformMatrix4fv(pLightVpLoc, 1, false, lightVpMat, 0);
    GLES30.glUniform1i(pShadowMapLoc, 0);
    GLES30.glUniform1f(pShadowEnLoc, shadowReady ? 1f : 0f);
    GLES30.glUniform3f(pCamLoc, camX, camY, camZ);
    GLES30.glUniform3f(pKeyColLoc, kCr, kCg, kCb);
    GLES30.glUniform3f(pRimColLoc, rCr, rCg, rCb);

    drawDisc(0f, -0.002f, 0f, 2.2f, 0xff162033, 0.72f, 1.0f, 1.0f);
    drawDisc(0f, -0.018f, 0f, 2.30f, ringCol, 0.25f, 0.42f, 0.0f);
    if (!shadowReady) {
      drawDisc(0f, 0.002f, 0f, 0.62f * d.shoulderScale, 0xff050812, 0.98f, 0.48f, 0.0f);
    }

    if (hasSmoothMesh && rigViewMode != 2) {
      GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, smoothVbo);
      GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, smoothEbo);
      GLES30.glUseProgram(smoothProg);
      GLES30.glUniformMatrix4fv(sModelLoc, 1, false, identMat, 0);
      GLES30.glUniformMatrix4fv(sViewProjLoc, 1, false, vpMat, 0);
      GLES30.glUniformMatrix4fv(sLightVpLoc, 1, false, lightVpMat, 0);
      GLES30.glUniform1i(sShadowMapLoc, 0);
      GLES30.glUniform1f(sShadowEnLoc, shadowReady ? 1f : 0f);
      GLES30.glUniform3f(sCamLoc, camX, camY, camZ);
      GLES30.glUniform3f(sKeyDirLoc, kDx, kDy, kDz);
      GLES30.glUniform3f(sKeyColLoc, kCr, kCg, kCb);
      GLES30.glUniform3f(sFillDirLoc, fDx, fDy, fDz);
      GLES30.glUniform3f(sFillColLoc, fCr, fCg, fCb);
      GLES30.glUniform3f(sRimColLoc, rCr, rCg, rCb);
      GLES30.glUniform3f(sGroundBounceLoc, gBr, gBg, gBb);

      boolean isArmor = "armor".equals(d.topStyle);
      GLES30.glUniform1f(sTopRoughLoc, isArmor ? 0.26f : 0.72f);
      GLES30.glUniform1f(sTopMetalLoc, isArmor ? 0.68f : 0.0f);

      // EXACT order matching engine/character/smooth_character_mesh.h SmoothMaterialId 0..10
      StudioShaderHelper.setUniformColor(sMatColorLoc[0], d.skinColor);
      StudioShaderHelper.setUniformColor(sMatColorLoc[1], d.hairColor);
      StudioShaderHelper.setUniformColor(sMatColorLoc[2], d.topColor);
      StudioShaderHelper.setUniformColor(sMatColorLoc[3], d.bottomColor);
      StudioShaderHelper.setUniformColor(sMatColorLoc[4], d.shoesColor);
      StudioShaderHelper.setUniformColor(sMatColorLoc[5], 0xfff8fafc); // EyeWhite
      StudioShaderHelper.setUniformColor(sMatColorLoc[6], 0xff1e3a5f); // Iris
      StudioShaderHelper.setUniformColor(sMatColorLoc[7], StudioShaderHelper.darkenColor(d.hairColor, 0.85f)); // Brow
      StudioShaderHelper.setUniformColor(sMatColorLoc[8], 0xff2b0e12); // MouthCavity
      StudioShaderHelper.setUniformColor(sMatColorLoc[9], StudioShaderHelper.blendColor(d.skinColor, 0xff9e3b3a, 0.58f)); // Lips
      StudioShaderHelper.setUniformColor(sMatColorLoc[10], 0xffcbd5e1); // Accent (metallic belt/collar/glasses/sole)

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
    } else if (!hasSmoothMesh) {
      drawJavaFallbackCharacter(d, animTime, lipJaw);
    }

    // Engine 21.0: Live 36-Bone Octahedral Network Mesh (X-Ray overlay or Rig-only view)
    if (rigViewMode > 0 && engineHandle != 0L && NativeEngineBridge.isLoaded()) {
      try {
        float blinkAmt = computeAutoBlink(elapsedSec, d.autoBlink);
        float[] params = d.toNativeParams(animTime, blinkAmt, lipJaw, lipRound, lipSpread);
        if (rigIndexCount == 0) {
          int[] rIdx = NativeEngineBridge.safeGetSkeletonIndices(engineHandle, params);
          if (rIdx != null && rIdx.length > 0) {
            if (rigIdxBuf == null || rIdx.length > rigEboCap) {
              rigEboCap = Math.max(rIdx.length, 4096);
              ByteBuffer ib = ByteBuffer.allocateDirect(rigEboCap * 4);
              ib.order(ByteOrder.nativeOrder());
              rigIdxBuf = ib.asIntBuffer();
            }
            rigIdxBuf.clear();
            rigIdxBuf.put(rIdx).position(0);
            GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, rigEbo);
            GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, rIdx.length * 4, rigIdxBuf, GLES30.GL_STATIC_DRAW);
            rigIndexCount = rIdx.length;
          }
        }
        float[] rVerts = NativeEngineBridge.safeBuildSkeletonVertices(engineHandle, params);
        if (rVerts != null && rVerts.length > 0 && rigIndexCount > 0) {
          if (rigVertBuf == null || rVerts.length > rigVboCap) {
            rigVboCap = Math.max(rVerts.length, 16384);
            ByteBuffer vb = ByteBuffer.allocateDirect(rigVboCap * 4);
            vb.order(ByteOrder.nativeOrder());
            rigVertBuf = vb.asFloatBuffer();
          }
          rigVertBuf.clear();
          rigVertBuf.put(rVerts).position(0);
          GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, rigVbo);
          GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, rVerts.length * 4, rigVertBuf, GLES30.GL_DYNAMIC_DRAW);
          GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, rigEbo);
          if (rigViewMode == 1) GLES30.glDisable(GLES30.GL_DEPTH_TEST);
          GLES30.glUseProgram(rigProg);
          GLES30.glUniformMatrix4fv(rModelLoc, 1, false, identMat, 0);
          GLES30.glUniformMatrix4fv(rViewProjLoc, 1, false, vpMat, 0);
          GLES30.glUniform1f(rAlphaLoc, rigViewMode == 1 ? 0.78f : 1.0f);
          int stride = VERT_FLOATS * 4;
          GLES30.glEnableVertexAttribArray(0);
          GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, stride, 0);
          GLES30.glEnableVertexAttribArray(1);
          GLES30.glVertexAttribPointer(1, 3, GLES30.GL_FLOAT, false, stride, 12);
          GLES30.glEnableVertexAttribArray(2);
          GLES30.glVertexAttribPointer(2, 1, GLES30.GL_FLOAT, false, stride, 24);
          GLES30.glDrawElements(GLES30.GL_TRIANGLES, rigIndexCount, GLES30.GL_UNSIGNED_INT, 0);
          GLES30.glDisableVertexAttribArray(0);
          GLES30.glDisableVertexAttribArray(1);
          GLES30.glDisableVertexAttribArray(2);
          if (rigViewMode == 1) GLES30.glEnable(GLES30.GL_DEPTH_TEST);
          GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, 0);
          GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, 0);
        }
      } catch (Throwable ignored) {}
    }

    if (nowMs - lastHudPostMs >= 160L) {
      lastHudPostMs = nowMs;
      final String visStr = lipSyncVisemeUi;
      final boolean spk = lipSyncSpeakingUi;
      final float rmsCopy = lipSyncRmsUi;
      final String perfStr = showPerfOverlay
          ? perf.formatSummary(this, lastNativeVertCount, lastNativeTriCount, shadowReady)
          : null;
      runOnUiThread(new Runnable() {
        @Override public void run() {
          if (visemeBadge != null) {
            visemeBadge.setText("Viseme: " + visStr);
            visemeBadge.setTextColor(spk ? 0xfff5c542 : 0xff38bdf8);
          }
          if (rmsFill != null && rmsFill.getParent() instanceof View) {
            int maxW = Math.max(dp(120), ((View) rmsFill.getParent()).getWidth());
            rmsFill.getLayoutParams().width = Math.max(dp(3), Math.round(maxW * Math.max(0f, Math.min(1f, rmsCopy))));
            rmsFill.setBackgroundColor(rmsCopy > 0.65f ? 0xfff5c542 : 0xff4ade80);
            rmsFill.requestLayout();
          }
          if (rmsText != null && !wavLipMode) {
            rmsText.setText(String.format("مستوى النطق RMS: %d%%", Math.round(rmsCopy * 100f)));
          }
          if (perfStr != null && perfOverlay != null) {
            perfOverlay.setText(perfStr);
          }
          refreshStatus();
        }
      });
    }
  }

  private void drawDisc(float px, float py, float pz, float diameter, int argb, float rough, float alpha, float grid) {
    Matrix.setIdentityM(modelMat, 0);
    Matrix.translateM(modelMat, 0, px, py, pz);
    Matrix.scaleM(modelMat, 0, diameter, 1f, diameter);
    GLES30.glUniformMatrix4fv(pModelLoc, 1, false, modelMat, 0);
    GLES30.glUniform3f(pAlbedoLoc, Color.red(argb) / 255f, Color.green(argb) / 255f, Color.blue(argb) / 255f);
    GLES30.glUniform1f(pRoughLoc, rough);
    GLES30.glUniform1f(pAlphaLoc, alpha);
    GLES30.glUniform1f(pGridEnLoc, grid);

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

  private void drawBox(float px, float py, float pz, float sx, float sy, float sz, int argb, float rough) {
    Matrix.setIdentityM(modelMat, 0);
    Matrix.translateM(modelMat, 0, px, py, pz);
    Matrix.scaleM(modelMat, 0, sx, sy, sz);
    GLES30.glUniformMatrix4fv(pModelLoc, 1, false, modelMat, 0);
    GLES30.glUniform3f(pAlbedoLoc, Color.red(argb) / 255f, Color.green(argb) / 255f, Color.blue(argb) / 255f);
    GLES30.glUniform1f(pRoughLoc, rough);
    GLES30.glUniform1f(pAlphaLoc, 1.0f);
    GLES30.glUniform1f(pGridEnLoc, 0f);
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
    float h = d.heightScale, sh = d.shoulderScale;
    drawBox(-0.10f * sh, 0.42f * h + bobY, 0f, 0.12f, 0.78f * h, 0.12f, d.bottomColor, 0.82f);
    drawBox( 0.10f * sh, 0.42f * h + bobY, 0f, 0.12f, 0.78f * h, 0.12f, d.bottomColor, 0.82f);
    drawBox(0f, 1.08f * h + bobY, 0f, 0.36f * sh, 0.48f * h, 0.20f, d.topColor, 0.65f);
    drawBox(0f, 1.54f * h + bobY, 0f, 0.21f * d.headScale, 0.24f * d.headScale, 0.20f * d.headScale, d.skinColor, 0.45f);
    drawBox(0f, 1.49f * h + bobY, 0.11f * d.headScale, 0.06f, 0.014f + lipJaw * 0.001f, 0.014f, 0xff9f4e45, 0.4f);
    GLES30.glDisableVertexAttribArray(0);
    GLES30.glDisableVertexAttribArray(1);
  }

  @Override
  public void onBackPressed() {
    if (!dirty) { super.onBackPressed(); return; }
    new AlertDialog.Builder(this).setTitle("تغييرات غير محفوظة").setMessage("هل تريد حفظ التعديلات قبل الخروج؟")
        .setPositiveButton("حفظ وخروج", new DialogInterface.OnClickListener() {
          @Override public void onClick(DialogInterface d, int w) { saveCurrent(true); finish(); }
        }).setNegativeButton("خروج بدون حفظ", new DialogInterface.OnClickListener() {
          @Override public void onClick(DialogInterface d, int w) { finish(); }
        }).setNeutralButton("إلغاء", null).show();
  }

  @Override
  protected void onPause() {
    wavHelper.stop();
    if (dirty && store != null && current != null) saveCurrent(false);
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
    wavHelper.stop();
    if (engineHandle != 0L) {
      NativeEngineBridge.nativeDestroy(engineHandle);
      engineHandle = 0L;
    }
    super.onDestroy();
  }
}
