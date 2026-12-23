package studio.rakanws.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.opengl.GLES30;
import android.opengl.GLSurfaceView;
import android.opengl.Matrix;
import android.net.Uri;
import android.os.Bundle;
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
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.nio.IntBuffer;
import java.util.ArrayList;
import java.util.List;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Real-time 3D Multi-Character Studio Director (v3.1.17 / Engine 23.0.0-hybrid).
 * - Up to 4 simultaneous 36-bone characters in all 7 studios from android/studios.json
 * - Zero-permission H.264 MP4 viewport recording (MediaCodec YUV420Flexible + MediaMuxer)
 * - Multi-shot Cutscene Timeline / Sequencer (up to 8 key shots, smoothstep easing, per-studio saved)
 * - Wind-driven 3D atmospheric dust/embers/fireflies + layered studio props & horizon sun/moon disc
 */
public final class StudioSceneActivity extends Activity implements GLSurfaceView.Renderer {
  private static final int VERT_FLOATS = 7;
  private static final String PREFS_NAME = "rakan_studio_3d_scenes";
  private static final String[] CAM_LABELS = {
      "واسعة", "كتف أ", "كتف ب", "حوار قريب", "زاوية بطل", "تتبّع"
  };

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

  private static final class ActorSlot {
    int vbo = 0, ebo = 0, vboCap = 0, eboCap = 0, idxCount = 0, topoKey = -1;
    int rVbo = 0, rEbo = 0, rVboCap = 0, rEboCap = 0, rIdxCount = 0;
    FloatBuffer vBuf, rVBuf;
    IntBuffer iBuf, rIBuf;
    volatile int lastVerts = 0, lastTris = 0;
  }

  private GLSurfaceView glView;
  private ScaleGestureDetector scaleDetector;
  private CharacterLibraryStore store;
  private List<CharacterDefinitionModel> library;
  private JSONArray studiosArr;
  private SharedPreferences prefs;

  private volatile String studioId = "battle";
  private volatile String studioName = "استوديو المعارك";
  private volatile int slotAIndex = 0;
  private volatile int slotBIndex = 0;
  private volatile int slotCIndex = 0;
  private volatile int slotDIndex = 0;
  private volatile int castCount = 2; // 2, 3, or 4 actors on stage simultaneously
  private volatile int scenePreset = 1; // 0=faceoff, 1=dialogue, 2=presenter, 3=march
  private volatile int rigViewMode = 0; // 0=mesh, 1=mesh+rig36 X-Ray, 2=rig36 only
  private volatile int camPreset = 0;   // 0..5
  private volatile float studioWind = 0.60f;
  private volatile float studioDamping = 0.48f;
  private volatile int boneCount = 36;
  private volatile boolean showPerfOverlay = false;
  private volatile boolean shadowReady = false;
  private final StudioShaderHelper.PerfMonitor perf = new StudioShaderHelper.PerfMonitor();

  // Native MP4 H.264 + AAC-LC Viewport Recorder (zero extra permissions)
  private static final int REQ_IMPORT_STUDIO_WAV = 4102;
  private StudioVideoRecorder videoRecorder;
  private final WavLipSyncHelper wavHelper = new WavLipSyncHelper();
  private volatile WavLipSyncHelper.DecodedPcm loadedWavPcm = null;
  private volatile boolean wavLipLoaded = false;
  private volatile String audioStatusLabel = "بلا صوت (اضغط «صوت تجريبي» أو «استيراد WAV»)";
  private volatile boolean recordHd720 = true;
  private volatile int speakerMode = 0; // 0=auto turn-taking, 1..4=actor A..D, 5=silent
  private volatile int lightingMood = 0; // 0=studio default, 1=golden sunset, 2=neon night, 3=misty dawn
  private volatile boolean cinematicOverlay = true;
  private volatile String storySourceText = "";
  private volatile int subtitlePreset = 0;
  private volatile String customSubtitleText = "مرحبًا بكم في استوديو راكان السينمائي";
  private volatile String activeSpeakerBadge = "";
  private static final String[] SCRIPT_LABELS = {
      "افتتاحية الاستوديو", "حوار ملحمي", "مناظرة استراتيجية", "احتفال النصر", "تسلل ليلي", "نص مخصّص"
  };
  private static final String[] SCRIPT_LINES = {
      "مرحبًا بكم في استوديو راكان السينمائي",
      "هل أنت مستعد لبدء المعركة الحاسمة؟",
      "الخطة جاهزة… تحرّكوا بالتنسيق الكامل!",
      "انتصرنا بفضل العمل الجماعي والمهارة!",
      "ابقوا في الظل حتى إشارة الانطلاق.",
      ""
  };
  private volatile boolean recordingVideo = false;
  private volatile boolean pendingRecordStart = false;
  private volatile boolean pendingRecordStop = false;

  private long engineHandle = 0L;
  private final ActorSlot slotA = new ActorSlot();
  private final ActorSlot slotB = new ActorSlot();
  private final ActorSlot slotC = new ActorSlot();
  private final ActorSlot slotD = new ActorSlot();
  private FloatBuffer boxBuf;

  private int shadowProg = 0, shLightVpLoc, shModelLoc;
  private int shadowFbo = 0, shadowTex = 0;
  private int rigProg = 0, rModelLoc, rViewProjLoc, rAlphaLoc;
  private int smoothProg = 0;
  private int sModelLoc, sViewProjLoc, sLightVpLoc, sShadowMapLoc, sShadowEnLoc, sCamLoc;
  private int sKeyDirLoc, sKeyColLoc, sFillDirLoc, sFillColLoc, sRimColLoc, sGroundBounceLoc;
  private int sTopRoughLoc, sTopMetalLoc;
  private final int[] sMatColorLoc = new int[11];

  private int simpleProg = 0;
  private int pModelLoc, pViewProjLoc, pLightVpLoc, pShadowMapLoc, pShadowEnLoc, pGridEnLoc;
  private int pAlbedoLoc, pRoughLoc, pAlphaLoc, pCamLoc, pKeyColLoc, pRimColLoc;

  private final float[] projMat = new float[16];
  private final float[] viewMat = new float[16];
  private final float[] vpMat = new float[16];
  private final float[] lightProjMat = new float[16];
  private final float[] lightViewMat = new float[16];
  private final float[] lightVpMat = new float[16];
  private final float[] modelA = new float[16];
  private final float[] modelB = new float[16];
  private final float[] modelC = new float[16];
  private final float[] modelD = new float[16];
  private final float[] propMat = new float[16];

  // Cutscene Timeline / Shot Sequencer (up to 8 Key Shots, saved per studio)
  private static final int MAX_KEY_SHOTS = 8;
  private static final float SHOT_DURATION_SEC = 3.2f;
  private static final class KeyShot {
    float yaw, pitch, zoom, lookX, lookY, wind;
    int preset, rigMode;
  }
  private final List<KeyShot> shots = new ArrayList<KeyShot>();
  private volatile boolean playingTimeline = false;
  private volatile long timelineStartMs = 0L;
  private volatile int activeShotIndex = -1;

  // Smooth spring camera state
  private volatile float yawDeg = 12f, pitchDeg = 12f, zoomDist = 3.9f, lookX = 0f, lookY = 0.88f;
  private volatile float tgtYaw = 12f, tgtPitch = 12f, tgtZoom = 3.9f, tgtLookX = 0f, tgtLookY = 0.88f;
  private float lastX = 0f, lastY = 0f;
  private boolean scaling = false;
  private int vpWidth = 1, vpHeight = 1;
  private long startMs = 0L, lastHudMs = 0L;

  private TextView titleLabel, statusLabel, perfOverlay, perfBtn, rigBtn, recBtn;
  private LinearLayout panelContent;

  private int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }

  private TextView txt(String s, float sizeSp, int color) {
    TextView tv = new TextView(this);
    tv.setText(s); tv.setTextSize(sizeSp); tv.setTextColor(color);
    tv.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
    return tv;
  }

  private TextView chip(String label, boolean active, View.OnClickListener l) {
    TextView tv = txt(label, 12, active ? 0xff0a0f1e : 0xfff8fafc);
    tv.setGravity(Gravity.CENTER);
    tv.setTypeface(active ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
    tv.setPadding(dp(10), dp(7), dp(10), dp(7));
    tv.setBackgroundColor(active ? 0xfff5c542 : 0xff1e293b);
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
    lp.setMarginEnd(dp(6));
    tv.setLayoutParams(lp);
    tv.setOnClickListener(l);
    return tv;
  }

  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    startMs = System.currentTimeMillis();
    prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);

    ByteBuffer bb = ByteBuffer.allocateDirect(UNIT_BOX.length * 4);
    bb.order(ByteOrder.nativeOrder());
    boxBuf = bb.asFloatBuffer();
    boxBuf.put(UNIT_BOX).position(0);

    if (NativeEngineBridge.isLoaded()) {
      engineHandle = NativeEngineBridge.nativeCreate(
          getCacheDir().getAbsolutePath(), getFilesDir().getAbsolutePath());
      boneCount = NativeEngineBridge.safeGetBoneCount();
    }

    store = new CharacterLibraryStore(this);
    library = store.listAll();
    if (library.size() > 1) slotBIndex = 1;

    try {
      studiosArr = StudioCatalog.studios(this);
      String reqStudio = getIntent().getStringExtra(StudioCatalog.EXTRA_STUDIO_ID);
      if (reqStudio != null) studioId = reqStudio;
      syncStudioName();
      loadStudioSceneState(studioId);
    } catch (Exception ignored) {
      studiosArr = new JSONArray();
    }

    String reqChar = getIntent().getStringExtra("character_id");
    if (reqChar != null) {
      for (int i = 0; i < library.size(); i++) {
        if (reqChar.equals(library.get(i).id)) { slotAIndex = i; break; }
      }
    }

    scaleDetector = new ScaleGestureDetector(this, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
      @Override public boolean onScaleBegin(ScaleGestureDetector d) { scaling = true; return true; }
      @Override public boolean onScale(ScaleGestureDetector d) {
        tgtZoom = Math.max(1.5f, Math.min(7.5f, tgtZoom / Math.max(0.5f, Math.min(2.0f, d.getScaleFactor()))));
        zoomDist = tgtZoom;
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
        if (a == MotionEvent.ACTION_DOWN) { lastX = e.getX(); lastY = e.getY(); }
        else if (a == MotionEvent.ACTION_MOVE && !scaling && e.getPointerCount() == 1) {
          float dx = e.getX() - lastX;
          float dy = e.getY() - lastY;
          tgtYaw += dx * 0.42f; yawDeg = tgtYaw;
          tgtPitch = Math.max(-8f, Math.min(48f, tgtPitch + dy * 0.28f)); pitchDeg = tgtPitch;
          lastX = e.getX(); lastY = e.getY();
        } else if (a == MotionEvent.ACTION_POINTER_UP || a == MotionEvent.ACTION_UP) {
          lastX = e.getX(); lastY = e.getY();
        }
        return true;
      }
    });
    vpFrame.addView(glView, new FrameLayout.LayoutParams(-1, -1));

    LinearLayout topBar = new LinearLayout(this);
    topBar.setOrientation(LinearLayout.HORIZONTAL);
    topBar.setGravity(Gravity.CENTER_VERTICAL);
    topBar.setPadding(dp(8), dp(6), dp(8), dp(6));
    topBar.setBackgroundColor(0xaa0a0f1e);
    TextView backBtn = txt("→", 18, 0xfff5c542);
    backBtn.setPadding(dp(4), dp(2), dp(8), dp(2));
    backBtn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { saveStudioSceneState(); finish(); }
    });
    topBar.addView(backBtn);
    titleLabel = txt(studioName + " · 3D", 14, 0xfff8fafc);
    titleLabel.setTypeface(Typeface.DEFAULT_BOLD);
    topBar.addView(titleLabel, new LinearLayout.LayoutParams(0, -2, 1));
    topBar.addView(chip("تحرير شخصية", true, new View.OnClickListener() {
      @Override public void onClick(View v) {
        saveStudioSceneState();
        Intent i = new Intent(StudioSceneActivity.this, CharacterEditorActivity.class);
        if (!library.isEmpty()) i.putExtra("character_id", library.get(slotAIndex % library.size()).id);
        startActivity(i);
      }
    }));
    vpFrame.addView(topBar, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));

    perfOverlay = txt("", 10, 0xff4ade80);
    perfOverlay.setTypeface(Typeface.MONOSPACE);
    perfOverlay.setPadding(dp(8), dp(6), dp(8), dp(6));
    perfOverlay.setBackgroundColor(0xcc050a14);
    perfOverlay.setVisibility(View.GONE);
    FrameLayout.LayoutParams perfLp = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.END);
    perfLp.topMargin = dp(48); perfLp.rightMargin = dp(8);
    vpFrame.addView(perfOverlay, perfLp);

    LinearLayout hudBottom = new LinearLayout(this);
    hudBottom.setOrientation(LinearLayout.HORIZONTAL);
    hudBottom.setGravity(Gravity.CENTER_VERTICAL);
    hudBottom.setPadding(dp(8), dp(5), dp(8), dp(5));
    hudBottom.setBackgroundColor(0xa60a0f1e);
    statusLabel = txt("استوديوهات 3D · " + boneCount + " عظمة", 10, 0xff38bdf8);
    hudBottom.addView(statusLabel, new LinearLayout.LayoutParams(0, -2, 1));

    recBtn = txt(" ● MP4 ", 10, 0xfff87171);
    recBtn.setPadding(dp(5), dp(2), dp(5), dp(2));
    recBtn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { toggleMp4Recording(); }
    });
    hudBottom.addView(recBtn);

    rigBtn = txt(rigBtnLabel(), 10, rigViewMode == 0 ? 0xffcbd5e1 : 0xfff5c542);
    rigBtn.setPadding(dp(5), dp(2), dp(5), dp(2));
    rigBtn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) {
        rigViewMode = (rigViewMode + 1) % 3;
        rigBtn.setText(rigBtnLabel());
        rigBtn.setTextColor(rigViewMode == 0 ? 0xffcbd5e1 : 0xfff5c542);
        saveStudioSceneState();
      }
    });
    hudBottom.addView(rigBtn);

    perfBtn = txt(" أداء ", 10, 0xffcbd5e1);
    perfBtn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) {
        showPerfOverlay = !showPerfOverlay;
        perfOverlay.setVisibility(showPerfOverlay ? View.VISIBLE : View.GONE);
        perfBtn.setTextColor(showPerfOverlay ? 0xff4ade80 : 0xffcbd5e1);
      }
    });
    hudBottom.addView(perfBtn);
    vpFrame.addView(hudBottom, new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM));

    root.addView(vpFrame, new LinearLayout.LayoutParams(-1, 0, 0.54f));

    ScrollView scroll = new ScrollView(this);
    scroll.setBackgroundColor(0xff0f172a);
    panelContent = new LinearLayout(this);
    panelContent.setOrientation(LinearLayout.VERTICAL);
    panelContent.setPadding(dp(12), dp(10), dp(12), dp(16));
    scroll.addView(panelContent);
    root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 0.46f));

    setContentView(root);
    applyCameraPreset(camPreset, true);
    renderControls();
  }

  private String rigBtnLabel() {
    if (rigViewMode == 1) return " X-Ray ";
    if (rigViewMode == 2) return " عظام ";
    return " هيكل ";
  }

  private void saveStudioSceneState() {
    if (prefs == null) return;
    JSONArray shotArr = new JSONArray();
    for (int i = 0; i < shots.size(); i++) {
      KeyShot ks = shots.get(i);
      try {
        JSONObject jo = new JSONObject();
        jo.put("y", ks.yaw); jo.put("p", ks.pitch); jo.put("z", ks.zoom);
        jo.put("lx", ks.lookX); jo.put("ly", ks.lookY);
        jo.put("w", ks.wind); jo.put("pr", ks.preset); jo.put("r", ks.rigMode);
        shotArr.put(jo);
      } catch (Throwable ignored) {}
    }
    prefs.edit()
        .putInt(studioId + "_a", slotAIndex)
        .putInt(studioId + "_b", slotBIndex)
        .putInt(studioId + "_c", slotCIndex)
        .putInt(studioId + "_d", slotDIndex)
        .putInt(studioId + "_cast", castCount)
        .putInt(studioId + "_preset", scenePreset)
        .putInt(studioId + "_cam", camPreset)
        .putInt(studioId + "_rig", rigViewMode)
        .putFloat(studioId + "_wind", studioWind)
        .putFloat(studioId + "_damp", studioDamping)
        .putString(studioId + "_story_source", storySourceText)
        .putString(studioId + "_shots", shotArr.toString())
        .apply();
  }

  private void loadStudioSceneState(String sid) {
    if (prefs == null || library == null || library.isEmpty()) return;
    playingTimeline = false;
    activeShotIndex = -1;
    slotAIndex = Math.max(0, Math.min(library.size() - 1, prefs.getInt(sid + "_a", 0)));
    slotBIndex = Math.max(0, Math.min(library.size() - 1, prefs.getInt(sid + "_b", library.size() > 1 ? 1 : 0)));
    slotCIndex = Math.max(0, Math.min(library.size() - 1, prefs.getInt(sid + "_c", library.size() > 2 ? 2 : 0)));
    slotDIndex = Math.max(0, Math.min(library.size() - 1, prefs.getInt(sid + "_d", library.size() > 3 ? 3 : 0)));
    castCount = Math.max(2, Math.min(4, prefs.getInt(sid + "_cast", 2)));
    scenePreset = prefs.getInt(sid + "_preset", 1);
    camPreset = prefs.getInt(sid + "_cam", 0);
    rigViewMode = prefs.getInt(sid + "_rig", 0);
    studioWind = prefs.getFloat(sid + "_wind", "free".equals(sid) || "battle".equals(sid) ? 0.95f : 0.45f);
    studioDamping = prefs.getFloat(sid + "_damp", 0.48f);
    storySourceText = prefs.getString(sid + "_story_source", "");
    shots.clear();
    String raw = prefs.getString(sid + "_shots", "[]");
    try {
      JSONArray arr = new JSONArray(raw);
      for (int i = 0; i < arr.length() && i < MAX_KEY_SHOTS; i++) {
        JSONObject jo = arr.optJSONObject(i);
        if (jo == null) continue;
        KeyShot ks = new KeyShot();
        ks.yaw = (float) jo.optDouble("y", 10.0);
        ks.pitch = (float) jo.optDouble("p", 12.0);
        ks.zoom = (float) jo.optDouble("z", 3.9);
        ks.lookX = (float) jo.optDouble("lx", 0.0);
        ks.lookY = (float) jo.optDouble("ly", 0.88);
        ks.wind = (float) jo.optDouble("w", 0.5);
        ks.preset = jo.optInt("pr", 1);
        ks.rigMode = jo.optInt("r", 0);
        shots.add(ks);
      }
    } catch (Throwable ignored) {}
  }

  private void captureKeyShot() {
    if (shots.size() >= MAX_KEY_SHOTS) {
      shots.remove(0);
    }
    KeyShot ks = new KeyShot();
    ks.yaw = yawDeg; ks.pitch = pitchDeg; ks.zoom = zoomDist;
    ks.lookX = lookX; ks.lookY = lookY;
    ks.wind = studioWind; ks.preset = scenePreset; ks.rigMode = rigViewMode;
    shots.add(ks);
    saveStudioSceneState();
  }

  private void applyCameraPreset(int preset, boolean snap) {
    camPreset = preset;
    if (preset == 0) { tgtYaw = 10f; tgtPitch = 12f; tgtZoom = 3.9f; tgtLookX = 0f; tgtLookY = 0.88f; }
    else if (preset == 1) { tgtYaw = -46f; tgtPitch = 9f; tgtZoom = 2.4f; tgtLookX = 0.25f; tgtLookY = 1.25f; }
    else if (preset == 2) { tgtYaw = 46f; tgtPitch = 9f; tgtZoom = 2.4f; tgtLookX = -0.25f; tgtLookY = 1.25f; }
    else if (preset == 3) { tgtYaw = 4f; tgtPitch = 6f; tgtZoom = 2.1f; tgtLookX = 0f; tgtLookY = 1.38f; }
    else if (preset == 4) { tgtYaw = -20f; tgtPitch = -4f; tgtZoom = 2.95f; tgtLookX = 0f; tgtLookY = 1.05f; }
    else { tgtYaw = 0f; tgtPitch = 15f; tgtZoom = 3.5f; tgtLookX = 0f; tgtLookY = 0.92f; }
    if (snap) { yawDeg = tgtYaw; pitchDeg = tgtPitch; zoomDist = tgtZoom; lookX = tgtLookX; lookY = tgtLookY; }
  }

  private void syncStudioName() {
    for (int i = 0; i < studiosArr.length(); i++) {
      JSONObject s = studiosArr.optJSONObject(i);
      if (s != null && studioId.equals(s.optString("id"))) {
        studioName = s.optString("name", studioId);
        return;
      }
    }
  }

  private void addPhysicsSlider(String title, final float min, final float max, float val,
                                final boolean isWind) {
    final TextView lbl = txt(String.format("%s: %.2f", title, val), 11, 0xffe2e8f0);
    lbl.setPadding(0, dp(4), 0, 0);
    panelContent.addView(lbl);
    SeekBar sb = new SeekBar(this);
    sb.setMax(100);
    sb.setProgress(Math.max(0, Math.min(100, Math.round(((val - min) / (max - min)) * 100f))));
    sb.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
      @Override public void onProgressChanged(SeekBar s, int p, boolean fromUser) {
        if (!fromUser) return;
        float v = min + (max - min) * (p / 100f);
        lbl.setText(String.format("%s: %.2f", title, v));
        if (isWind) studioWind = v; else studioDamping = v;
      }
      @Override public void onStartTrackingTouch(SeekBar s) {}
      @Override public void onStopTrackingTouch(SeekBar s) { saveStudioSceneState(); }
    });
    panelContent.addView(sb);
  }

  private void openStoryComposer() {
    final EditText input = new EditText(this);
    input.setMinLines(3);
    input.setGravity(Gravity.TOP | Gravity.START);
    input.setHint("اكتب قصة قصيرة... مثال: سفينة أبحاث تعبر المحيط ليلًا وتواجه عاصفة ثم تصل إلى جزيرة آمنة.");
    input.setText(storySourceText);
    final AlertDialog dialog = new AlertDialog.Builder(this)
        .setTitle("تحويل القصة إلى مشهد بحري ثلاثي الأبعاد")
        .setMessage("تحويل محلي حتمي إلى أربع لقطات مترابطة قابلة للمعاينة والتصدير. لا يُرسل النص إلى خدمة خارجية.\n\nالافتراضي: مشهد بحري ليلي مع تصاعد العاصفة.")
        .setView(input)
        .setNegativeButton("إلغاء", null)
        .setPositiveButton("إنشاء المشهد", new DialogInterface.OnClickListener() {
          @Override public void onClick(DialogInterface dialog, int which) {
            String source = input.getText() == null ? "" : input.getText().toString().trim();
            if (source.length() < 12) {
              Toast.makeText(StudioSceneActivity.this, "اكتب قصة من 12 حرفًا على الأقل.", Toast.LENGTH_LONG).show();
              return;
            }
            generateMarineStoryScene(source);
          }
        })
        .setNeutralButton("استخدم القصة البحرية الافتراضية", new DialogInterface.OnClickListener() {
          @Override public void onClick(DialogInterface d, int which) {
            String defaultStory = "سفينة أبحاث تعبر المحيط ليلًا. تتغير حالة الطقس تدريجيًا، تشتد الرياح، تتكون أمواج كبيرة، وتقترب عاصفة. تتحرك السفينة وتتفاعل مع سطح البحر.";
            input.setText(defaultStory);
            generateMarineStoryScene(defaultStory);
          }
        })
        .create();
    dialog.show();
  }

  private void generateMarineStoryScene(String source) {
    saveStudioSceneState();
    studioId = "story";
    studioName = "استوديو القصص";
    loadStudioSceneState(studioId);
    storySourceText = source;
    shots.clear();
    playingTimeline = false;
    activeShotIndex = -1;

    boolean storm = source.contains("عاصفة") || source.contains("مطر") || source.contains("موج") ||
        source.toLowerCase(java.util.Locale.ROOT).contains("storm") ||
        source.toLowerCase(java.util.Locale.ROOT).contains("wave");
    boolean night = source.contains("ليل") || source.contains("ليلًا") || source.contains("ظلام") ||
        source.toLowerCase(java.util.Locale.ROOT).contains("night");
    lightingMood = night ? 2 : (storm ? 3 : 1); // neon night / misty / golden

    float baseWind = storm ? 1.15f : 0.55f;
    int[] cameras = {0, 4, 3, 5, 1}; // wide, hero, close, track, shoulder
    int[] presets = {2, 1, 4, 2, 5};
    for (int i = 0; i < cameras.length && i < MAX_KEY_SHOTS; i++) {
      applyCameraPreset(cameras[i], true);
      scenePreset = presets[i % presets.length];
      studioWind = baseWind * (0.65f + 0.18f * i);
      captureKeyShot();
    }
    applyCameraPreset(0, true);
    camPreset = 0;
    activeShotIndex = 0;
    cinematicOverlay = true;
    saveStudioSceneState();
    renderControls();
    Toast.makeText(StudioSceneActivity.this,
        "تم إنشاء " + shots.size() + " لقطات بحرية مترابطة · اضغط تشغيل الفيلم للمعاينة ثم MP4 للتصدير.",
        Toast.LENGTH_LONG).show();
  }

  private void renderControls() {
    panelContent.removeAllViews();
    titleLabel.setText(studioName + " · 3D");
    if (rigBtn != null) {
      rigBtn.setText(rigBtnLabel());
      rigBtn.setTextColor(rigViewMode == 0 ? 0xffcbd5e1 : 0xfff5c542);
    }

    // 7 Studios Switcher
    panelContent.addView(txt("اختر الاستوديو (يُحفظ توزيع الشخصيات لكل استوديو تلقائياً):", 11, 0xfff5c542));
    HorizontalScrollView sScroll = new HorizontalScrollView(this);
    LinearLayout sRow = new LinearLayout(this);
    sRow.setPadding(0, dp(4), 0, dp(6));
    for (int i = 0; i < studiosArr.length(); i++) {
      final JSONObject s = studiosArr.optJSONObject(i);
      if (s == null) continue;
      final String id = s.optString("id");
      final String name = s.optString("name");
      sRow.addView(chip(name, studioId.equals(id), new View.OnClickListener() {
        @Override public void onClick(View v) {
          saveStudioSceneState();
          studioId = id; studioName = name;
          loadStudioSceneState(id);
          applyCameraPreset(camPreset, false);
          renderControls();
        }
      }));
    }
    sScroll.addView(sRow);
    panelContent.addView(sScroll);

    panelContent.addView(txt("إنتاج القصة إلى فيلم بحري (محلي على الجهاز):", 11, 0xfff5c542));
    panelContent.addView(chip(storySourceText.isEmpty() ? "✦ اكتب قصة وأنشئ مشهدًا 3D" : "✎ تعديل القصة وإعادة إنشاء المشهد",
        false, new View.OnClickListener() {
          @Override public void onClick(View v) { openStoryComposer(); }
        }));
    if (!storySourceText.isEmpty()) {
      panelContent.addView(txt("المصدر: " + storySourceText, 10, 0xff94a3b8));
    }

    // Director Camera Presets
    panelContent.addView(txt("كاميرا المخرج السينمائية (انتقال زنبركي ناعم):", 11, 0xff38bdf8));
    HorizontalScrollView cScroll = new HorizontalScrollView(this);
    LinearLayout cRow = new LinearLayout(this);
    cRow.setPadding(0, dp(4), 0, dp(6));
    for (int i = 0; i < CAM_LABELS.length; i++) {
      final int idx = i;
      cRow.addView(chip(CAM_LABELS[i], camPreset == idx, new View.OnClickListener() {
        @Override public void onClick(View v) {
          applyCameraPreset(idx, false);
          saveStudioSceneState();
          renderControls();
        }
      }));
    }
    cScroll.addView(cRow);
    panelContent.addView(cScroll);

    // Choreography Scene Presets (Engine 25.0: 8 presets incl. Victory & Stealth!)
    panelContent.addView(txt("المشهد الجاهز / الكوريغرافيا (IK + قتال + حوار + نصر + تسلل):", 11, 0xffe2e8f0));
    HorizontalScrollView pScroll = new HorizontalScrollView(this);
    LinearLayout pRow = new LinearLayout(this);
    pRow.setPadding(0, dp(4), 0, dp(6));
    final String[] presets = {
        "مواجهة", "حوار (مع Lip Sync)", "عرض وتقديم", "مسيرة IK ثنائية",
        "مبارزة قتالية", "حوار سينمائي", "احتفال النصر", "تسلل تكتيكي"
    };
    for (int i = 0; i < presets.length; i++) {
      final int idx = i;
      pRow.addView(chip(presets[i], scenePreset == idx, new View.OnClickListener() {
        @Override public void onClick(View v) { scenePreset = idx; saveStudioSceneState(); renderControls(); }
      }));
    }
    pScroll.addView(pRow);
    panelContent.addView(pScroll);

    // 4 Cinematic Lighting Moods (Engine 25.0)
    panelContent.addView(txt("أجواء الإضاءة السينمائية للاستوديو:", 11, 0xff38bdf8));
    HorizontalScrollView mScroll = new HorizontalScrollView(this);
    LinearLayout mRow = new LinearLayout(this);
    mRow.setPadding(0, dp(4), 0, dp(6));
    final String[] moods = {"افتراضي الاستوديو", "غروب ذهبي", "ليل نيون", "فجر ضبابي"};
    for (int i = 0; i < moods.length; i++) {
      final int m = i;
      mRow.addView(chip(moods[m], lightingMood == m, new View.OnClickListener() {
        @Override public void onClick(View v) { lightingMood = m; renderControls(); }
      }));
    }
    mScroll.addView(mRow);
    panelContent.addView(mScroll);

    // Cinematic MP4 Letterbox + RTL Arabic Subtitle Director (Engine 25.0)
    panelContent.addView(txt("الترجمة العربية وأشرطة السينما داخل MP4 (2.39:1):", 11, 0xfff5c542));
    HorizontalScrollView subOptScroll = new HorizontalScrollView(this);
    LinearLayout subOptRow = new LinearLayout(this);
    subOptRow.setPadding(0, dp(4), 0, dp(4));
    subOptRow.addView(chip(cinematicOverlay ? "✔ أشرطة + ترجمة مفعّلة" : "بلا أشرطة/ترجمة", cinematicOverlay,
        new View.OnClickListener() {
          @Override public void onClick(View v) { cinematicOverlay = !cinematicOverlay; renderControls(); }
        }));
    for (int i = 0; i < SCRIPT_LABELS.length; i++) {
      final int si = i;
      subOptRow.addView(chip(SCRIPT_LABELS[si], subtitlePreset == si, new View.OnClickListener() {
        @Override public void onClick(View v) {
          subtitlePreset = si;
          if (si == SCRIPT_LABELS.length - 1) {
            promptCustomSubtitle();
          } else {
            renderControls();
          }
        }
      }));
    }
    subOptScroll.addView(subOptRow);
    panelContent.addView(subOptScroll);
    String curSub = currentSubtitleLine();
    panelContent.addView(txt("النص النشط: " + (curSub.isEmpty() ? "(بلا)" : curSub), 10, 0xffe2e8f0));

    // Live Studio Audio & AAC MP4 Sound Director (Zero Permissions!)
    panelContent.addView(txt("مخرج الصوت والحوار المتزامن مع فيديو MP4 (AAC + WAV Lip Sync):", 11, 0xfff5c542));
    HorizontalScrollView auScroll = new HorizontalScrollView(this);
    LinearLayout auRow = new LinearLayout(this);
    auRow.setPadding(0, dp(4), 0, dp(4));
    auRow.addView(chip("🎙 صوت عربي تجريبي", wavLipLoaded && audioStatusLabel.contains("تجريبي"), new View.OnClickListener() {
      @Override public void onClick(View v) { loadDemoStudioAudio(); }
    }));
    auRow.addView(chip("📂 استيراد WAV", false, new View.OnClickListener() {
      @Override public void onClick(View v) { openStudioWavPicker(); }
    }));
    auRow.addView(chip("🔇 صامت", !wavLipLoaded, new View.OnClickListener() {
      @Override public void onClick(View v) { clearStudioAudio(); }
    }));
    auRow.addView(chip("720p HD", recordHd720, new View.OnClickListener() {
      @Override public void onClick(View v) { recordHd720 = true; renderControls(); }
    }));
    auRow.addView(chip("360p سريع", !recordHd720, new View.OnClickListener() {
      @Override public void onClick(View v) { recordHd720 = false; renderControls(); }
    }));
    auScroll.addView(auRow);
    panelContent.addView(auScroll);
    panelContent.addView(txt("الصوت النشط: " + audioStatusLabel, 10, wavLipLoaded ? 0xff4ade80 : 0xff94a3b8));

    HorizontalScrollView spkScroll = new HorizontalScrollView(this);
    LinearLayout spkRow = new LinearLayout(this);
    spkRow.setPadding(0, dp(4), 0, dp(6));
    final String[] spkLabels = {"تبادل تلقائي", "متحدث أ", "متحدث ب", "متحدث ج", "متحدث د", "بلا حركة شفاه"};
    for (int i = 0; i < spkLabels.length; i++) {
      final int sm = i;
      spkRow.addView(chip(spkLabels[i], speakerMode == sm, new View.OnClickListener() {
        @Override public void onClick(View v) { speakerMode = sm; renderControls(); }
      }));
    }
    spkScroll.addView(spkRow);
    panelContent.addView(spkScroll);

    // Physics Controls
    addPhysicsSlider("رياح الاستوديو (تحرّك الشماغ/الذيل/الثوب)", 0f, 2f, studioWind, true);
    addPhysicsSlider("تخميد فيزياء الحركة (ارتداد ↔ هدوء)", 0.1f, 1f, studioDamping, false);

    // Saved Character Picker A
    panelContent.addView(txt("الشخصية الرئيسية (من مكتبتك):", 11, 0xffe2e8f0));
    HorizontalScrollView aScroll = new HorizontalScrollView(this);
    LinearLayout aRow = new LinearLayout(this);
    aRow.setPadding(0, dp(4), 0, dp(6));
    for (int i = 0; i < library.size(); i++) {
      final int idx = i;
      aRow.addView(chip(library.get(i).displayName, slotAIndex == idx, new View.OnClickListener() {
        @Override public void onClick(View v) { slotAIndex = idx; saveStudioSceneState(); renderControls(); }
      }));
    }
    aScroll.addView(aRow);
    panelContent.addView(aScroll);

    // Saved Character Picker B
    panelContent.addView(txt("الشخصية المرافقة:", 11, 0xffe2e8f0));
    HorizontalScrollView bScroll = new HorizontalScrollView(this);
    LinearLayout bRow = new LinearLayout(this);
    bRow.setPadding(0, dp(4), 0, dp(6));
    for (int i = 0; i < library.size(); i++) {
      final int idx = i;
      bRow.addView(chip(library.get(i).displayName, slotBIndex == idx, new View.OnClickListener() {
        @Override public void onClick(View v) { slotBIndex = idx; saveStudioSceneState(); renderControls(); }
      }));
    }
    bScroll.addView(bRow);
    panelContent.addView(bScroll);

    // Group Cast Count (2 / 3 / 4 simultaneous 36-bone characters!)
    panelContent.addView(txt("عدد الشخصيات على المسرح (عرض سينمائي جماعي):", 11, 0xff38bdf8));
    LinearLayout castRow = new LinearLayout(this);
    castRow.setPadding(0, dp(4), 0, dp(6));
    for (int c = 2; c <= 4; c++) {
      final int cc = c;
      castRow.addView(chip(cc + " شخصيات", castCount == cc, new View.OnClickListener() {
        @Override public void onClick(View v) {
          castCount = cc;
          if (cc >= 3 && tgtZoom < 4.4f) tgtZoom = 4.6f;
          saveStudioSceneState();
          renderControls();
        }
      }));
    }
    panelContent.addView(castRow);

    if (castCount >= 3) {
      panelContent.addView(txt("الشخصية الثالثة (جناح أيسر):", 11, 0xffe2e8f0));
      HorizontalScrollView cScroll2 = new HorizontalScrollView(this);
      LinearLayout cRow2 = new LinearLayout(this);
      cRow2.setPadding(0, dp(4), 0, dp(6));
      for (int i = 0; i < library.size(); i++) {
        final int idx = i;
        cRow2.addView(chip(library.get(i).displayName, slotCIndex == idx, new View.OnClickListener() {
          @Override public void onClick(View v) { slotCIndex = idx; saveStudioSceneState(); renderControls(); }
        }));
      }
      cScroll2.addView(cRow2);
      panelContent.addView(cScroll2);
    }

    if (castCount >= 4) {
      panelContent.addView(txt("الشخصية الرابعة (جناح أيمن):", 11, 0xffe2e8f0));
      HorizontalScrollView dScroll = new HorizontalScrollView(this);
      LinearLayout dRow = new LinearLayout(this);
      dRow.setPadding(0, dp(4), 0, dp(6));
      for (int i = 0; i < library.size(); i++) {
        final int idx = i;
        dRow.addView(chip(library.get(i).displayName, slotDIndex == idx, new View.OnClickListener() {
          @Override public void onClick(View v) { slotDIndex = idx; saveStudioSceneState(); renderControls(); }
        }));
      }
      dScroll.addView(dRow);
      panelContent.addView(dScroll);
    }

    // Cutscene Timeline / Shot Sequencer
    panelContent.addView(txt(
        "مسجّل المشاهد السينمائية وتصدير MP4 (Timeline · " + shots.size() + "/" + MAX_KEY_SHOTS + " لقطات):",
        11, 0xfff5c542));
    HorizontalScrollView tScroll = new HorizontalScrollView(this);
    LinearLayout tRow = new LinearLayout(this);
    tRow.setPadding(0, dp(4), 0, dp(6));
    tRow.addView(chip(recordingVideo ? "⏹ حفظ MP4" : "● تسجيل MP4", recordingVideo, new View.OnClickListener() {
      @Override public void onClick(View v) { toggleMp4Recording(); }
    }));
    tRow.addView(chip("+ حفظ لقطة", false, new View.OnClickListener() {
      @Override public void onClick(View v) { captureKeyShot(); renderControls(); }
    }));
    final String playLabel = playingTimeline ? "⏸ إيقاف الفيلم" : "▶ تشغيل الفيلم";
    tRow.addView(chip(playLabel, playingTimeline, new View.OnClickListener() {
      @Override public void onClick(View v) {
        if (shots.size() < 2) {
          if (shots.isEmpty()) captureKeyShot();
          return;
        }
        playingTimeline = !playingTimeline;
        if (playingTimeline) timelineStartMs = System.currentTimeMillis();
        renderControls();
      }
    }));
    if (!shots.isEmpty()) {
      tRow.addView(chip("مسح اللقطات", false, new View.OnClickListener() {
        @Override public void onClick(View v) {
          playingTimeline = false;
          activeShotIndex = -1;
          shots.clear();
          saveStudioSceneState();
          renderControls();
        }
      }));
    }
    for (int i = 0; i < shots.size(); i++) {
      final int sIdx = i;
      tRow.addView(chip("لقطة " + (i + 1), activeShotIndex == i, new View.OnClickListener() {
        @Override public void onClick(View v) {
          playingTimeline = false;
          activeShotIndex = sIdx;
          KeyShot ks = shots.get(sIdx);
          tgtYaw = ks.yaw; tgtPitch = ks.pitch; tgtZoom = ks.zoom;
          tgtLookX = ks.lookX; tgtLookY = ks.lookY;
          studioWind = ks.wind; scenePreset = ks.preset; rigViewMode = ks.rigMode;
          renderControls();
        }
      }));
    }
    tScroll.addView(tRow);
    panelContent.addView(tScroll);

    panelContent.addView(txt(
        "محرك 25.0 · MP4 720p + AAC + ترجمة عربية وأشرطة 2.39:1 + 7 حركات GLB 2.0 + 4 أجواء إضاءة × " + boneCount + " عظمة.",
        10, 0xff94a3b8));
  }

  @Override
  public void onSurfaceCreated(GL10 unused, EGLConfig config) {
    GLES30.glEnable(GLES30.GL_DEPTH_TEST);
    GLES30.glEnable(GLES30.GL_BLEND);
    GLES30.glBlendFunc(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA);

    shadowProg = StudioShaderHelper.linkProgram(StudioShaderHelper.VS_SHADOW, StudioShaderHelper.FS_SHADOW);
    shLightVpLoc = GLES30.glGetUniformLocation(shadowProg, "uLightVp");
    shModelLoc = GLES30.glGetUniformLocation(shadowProg, "uModel");
    int[] sf = StudioShaderHelper.createShadowFbo();
    shadowFbo = sf[0]; shadowTex = sf[1];
    shadowReady = (shadowFbo != 0 && shadowTex != 0);

    rigProg = StudioShaderHelper.linkProgram(StudioShaderHelper.VS_RIG, StudioShaderHelper.FS_RIG);
    rModelLoc = GLES30.glGetUniformLocation(rigProg, "uModel");
    rViewProjLoc = GLES30.glGetUniformLocation(rigProg, "uViewProj");
    rAlphaLoc = GLES30.glGetUniformLocation(rigProg, "uAlpha");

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
    for (int i = 0; i < 11; i++) sMatColorLoc[i] = GLES30.glGetUniformLocation(smoothProg, "uMatColor" + i);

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

    int[] bufs = new int[16];
    GLES30.glGenBuffers(16, bufs, 0);
    slotA.vbo = bufs[0]; slotA.ebo = bufs[1]; slotA.rVbo = bufs[2]; slotA.rEbo = bufs[3];
    slotB.vbo = bufs[4]; slotB.ebo = bufs[5]; slotB.rVbo = bufs[6]; slotB.rEbo = bufs[7];
    slotC.vbo = bufs[8]; slotC.ebo = bufs[9]; slotC.rVbo = bufs[10]; slotC.rEbo = bufs[11];
    slotD.vbo = bufs[12]; slotD.ebo = bufs[13]; slotD.rVbo = bufs[14]; slotD.rEbo = bufs[15];
    slotA.topoKey = -1; slotB.topoKey = -1; slotC.topoKey = -1; slotD.topoKey = -1;
    slotA.rIdxCount = 0; slotB.rIdxCount = 0; slotC.rIdxCount = 0; slotD.rIdxCount = 0;
  }

  private void loadDemoStudioAudio() {
    byte[] wav = WavLipSyncHelper.buildDemoSpeechWav();
    applyStudioWavBytes(wav, "حوار عربي تجريبي (16kHz PCM → AAC)");
  }

  private void openStudioWavPicker() {
    try {
      Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
      intent.addCategory(Intent.CATEGORY_OPENABLE);
      intent.setType("audio/*");
      startActivityForResult(intent, REQ_IMPORT_STUDIO_WAV);
    } catch (Throwable t) {
      Toast.makeText(this, "تعذّر فتح منتقي الصوت على الجهاز.", Toast.LENGTH_SHORT).show();
    }
  }

  private void applyStudioWavBytes(byte[] wav, String label) {
    if (wav == null || wav.length < 44) {
      Toast.makeText(this, "ملف WAV غير صالح.", Toast.LENGTH_SHORT).show();
      return;
    }
    WavLipSyncHelper.DecodedPcm decoded = WavLipSyncHelper.decodePcm16Mono(wav);
    if (decoded == null) {
      Toast.makeText(this, "يدعم المحرك ملفات RIFF WAV PCM (8/16-bit).", Toast.LENGTH_LONG).show();
      return;
    }
    if (engineHandle != 0L) {
      int[] info = NativeEngineBridge.safeLoadWavLipSync(engineHandle, wav);
      wavLipLoaded = (info != null && info.length >= 3 && info[0] == 1);
    } else {
      wavLipLoaded = true;
    }
    float durSec = (float) decoded.samples.length / decoded.sampleRate;
    loadedWavPcm = decoded;
    audioStatusLabel = label + String.format(" (%.1fs)", durSec);
    wavHelper.playWavBytes(this, wav, durSec, true);
    renderControls();
  }

  private void clearStudioAudio() {
    wavHelper.stop();
    wavLipLoaded = false;
    loadedWavPcm = null;
    audioStatusLabel = "صامت (فيديو فقط)";
    renderControls();
  }

  @Override
  protected void onActivityResult(int requestCode, int resultCode, Intent data) {
    super.onActivityResult(requestCode, resultCode, data);
    if (requestCode == REQ_IMPORT_STUDIO_WAV && resultCode == RESULT_OK && data != null && data.getData() != null) {
      try {
        byte[] wav = WavLipSyncHelper.readAllLimited(getContentResolver().openInputStream(data.getData()));
        applyStudioWavBytes(wav, "ملف WAV مستورد → AAC");
      } catch (Throwable t) {
        Toast.makeText(this, "فشل قراءة ملف الصوت.", Toast.LENGTH_SHORT).show();
      }
    }
  }

  private String currentSubtitleLine() {
    if (subtitlePreset >= 0 && subtitlePreset < SCRIPT_LINES.length - 1) {
      return SCRIPT_LINES[subtitlePreset];
    }
    return (customSubtitleText != null) ? customSubtitleText.trim() : "";
  }

  private void promptCustomSubtitle() {
    final EditText input = new EditText(this);
    input.setText(customSubtitleText);
    input.setHint("اكتب سطر الترجمة العربية للفيديو...");
    input.setSingleLine(false);
    input.setMaxLines(2);
    new AlertDialog.Builder(this)
        .setTitle("نص الترجمة المخصّص داخل MP4")
        .setView(input)
        .setPositiveButton("اعتماد", new DialogInterface.OnClickListener() {
          @Override public void onClick(DialogInterface d, int w) {
            customSubtitleText = input.getText().toString().trim();
            renderControls();
          }
        })
        .setNegativeButton("إلغاء", null)
        .show();
  }

  private void toggleMp4Recording() {
    if (pendingRecordStart || pendingRecordStop) return;
    if (!recordingVideo) {
      if (shots.size() >= 2 && !playingTimeline) {
        playingTimeline = true;
        timelineStartMs = System.currentTimeMillis();
      }
      pendingRecordStart = true;
      if (recBtn != null) recBtn.setText(" ⏳ ... ");
      Toast.makeText(this, "جارٍ تهيئة مسجّل فيديو MP4...", Toast.LENGTH_SHORT).show();
    } else {
      pendingRecordStop = true;
      if (recBtn != null) recBtn.setText(" ⏳ حفظ ");
    }
    renderControls();
  }

  private void shareRecordedMp4(File mp4) {
    if (mp4 == null || !mp4.isFile()) {
      Toast.makeText(this, "تعذّر حفظ الفيديو (المحرّك المرئي غير متاح أو التسجيل قصير جدًا).", Toast.LENGTH_LONG).show();
      return;
    }
    try {
      Uri uri = UpdateFileProvider.getUriForFile(this, mp4);
      Intent share = new Intent(Intent.ACTION_SEND);
      share.setType("video/mp4");
      share.putExtra(Intent.EXTRA_STREAM, uri);
      share.putExtra(Intent.EXTRA_SUBJECT, studioName + " · RakanWS 3D");
      share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      startActivity(Intent.createChooser(share, "حفظ أو مشاركة فيديو MP4 (" + (mp4.length() / 1024L) + " KB)"));
    } catch (Throwable t) {
      Toast.makeText(this, "حُفظ الفيديو مؤقتًا: " + mp4.getName(), Toast.LENGTH_LONG).show();
    }
  }

  @Override
  public void onSurfaceChanged(GL10 unused, int w, int h) {
    vpWidth = Math.max(1, w); vpHeight = Math.max(1, h);
    GLES30.glViewport(0, 0, vpWidth, vpHeight);
    Matrix.perspectiveM(projMat, 0, 40f, (float) vpWidth / (float) vpHeight, 0.1f, 60f);
  }

  private boolean updateSlotMesh(ActorSlot slot, CharacterDefinitionModel d, int clipId, float animTime,
                                 float blink, float lipJaw, float lipRound, float lipSpread, float lookAtYaw) {
    if (engineHandle == 0L || !NativeEngineBridge.isLoaded() || d == null) return false;
    try {
      float[] params = d.toNativeParams(animTime, blink, lipJaw, lipRound, lipSpread);
      params[18] = (float) clipId;
      params[25] = studioWind;
      params[26] = studioDamping;
      params[27] = lookAtYaw;
      int topoKey = (d.hairStyleId() << 8) | (d.topStyleId() << 4) | d.accessoryId();
      if (topoKey != slot.topoKey || slot.idxCount == 0) {
        int[] idx = NativeEngineBridge.safeGetCharacterIndices(engineHandle, params);
        if (idx != null && idx.length > 0) {
          if (slot.iBuf == null || idx.length > slot.eboCap) {
            slot.eboCap = Math.max(idx.length, 24576);
            ByteBuffer ib = ByteBuffer.allocateDirect(slot.eboCap * 4);
            ib.order(ByteOrder.nativeOrder());
            slot.iBuf = ib.asIntBuffer();
          }
          slot.iBuf.clear(); slot.iBuf.put(idx).position(0);
          GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, slot.ebo);
          GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, idx.length * 4, slot.iBuf, GLES30.GL_STATIC_DRAW);
          slot.idxCount = idx.length;
          slot.lastTris = idx.length / 3;
          slot.topoKey = topoKey;
        }
      }
      long t0 = System.nanoTime();
      float[] verts = NativeEngineBridge.safeBuildCharacterVertices(engineHandle, params);
      perf.cppBuildMs += (System.nanoTime() - t0) / 1_000_000f;
      if (verts != null && verts.length > 0 && slot.idxCount > 0) {
        slot.lastVerts = verts.length / VERT_FLOATS;
        if (slot.vBuf == null || verts.length > slot.vboCap) {
          slot.vboCap = Math.max(verts.length, 24576);
          ByteBuffer vb = ByteBuffer.allocateDirect(slot.vboCap * 4);
          vb.order(ByteOrder.nativeOrder());
          slot.vBuf = vb.asFloatBuffer();
        }
        slot.vBuf.clear(); slot.vBuf.put(verts).position(0);
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, slot.vbo);
        GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, verts.length * 4, slot.vBuf, GLES30.GL_DYNAMIC_DRAW);
      }

      if (rigViewMode > 0) {
        if (slot.rIdxCount == 0) {
          int[] rIdx = NativeEngineBridge.safeGetSkeletonIndices(engineHandle, params);
          if (rIdx != null && rIdx.length > 0) {
            if (slot.rIBuf == null || rIdx.length > slot.rEboCap) {
              slot.rEboCap = Math.max(rIdx.length, 4096);
              ByteBuffer ib = ByteBuffer.allocateDirect(slot.rEboCap * 4);
              ib.order(ByteOrder.nativeOrder());
              slot.rIBuf = ib.asIntBuffer();
            }
            slot.rIBuf.clear(); slot.rIBuf.put(rIdx).position(0);
            GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, slot.rEbo);
            GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, rIdx.length * 4, slot.rIBuf, GLES30.GL_STATIC_DRAW);
            slot.rIdxCount = rIdx.length;
          }
        }
        float[] rVerts = NativeEngineBridge.safeBuildSkeletonVertices(engineHandle, params);
        if (rVerts != null && rVerts.length > 0 && slot.rIdxCount > 0) {
          if (slot.rVBuf == null || rVerts.length > slot.rVboCap) {
            slot.rVboCap = Math.max(rVerts.length, 16384);
            ByteBuffer vb = ByteBuffer.allocateDirect(slot.rVboCap * 4);
            vb.order(ByteOrder.nativeOrder());
            slot.rVBuf = vb.asFloatBuffer();
          }
          slot.rVBuf.clear(); slot.rVBuf.put(rVerts).position(0);
          GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, slot.rVbo);
          GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, rVerts.length * 4, slot.rVBuf, GLES30.GL_DYNAMIC_DRAW);
        }
      }
      return slot.idxCount > 0;
    } catch (Throwable ignored) {}
    return false;
  }

  private void drawSlotDepth(ActorSlot slot, float[] model) {
    GLES30.glUniformMatrix4fv(shModelLoc, 1, false, model, 0);
    GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, slot.vbo);
    GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, slot.ebo);
    GLES30.glEnableVertexAttribArray(0);
    GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, VERT_FLOATS * 4, 0);
    GLES30.glDrawElements(GLES30.GL_TRIANGLES, slot.idxCount, GLES30.GL_UNSIGNED_INT, 0);
    GLES30.glDisableVertexAttribArray(0);
  }

  private void drawSlotColor(ActorSlot slot, CharacterDefinitionModel d, float[] model) {
    GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, slot.vbo);
    GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, slot.ebo);
    GLES30.glUniformMatrix4fv(sModelLoc, 1, false, model, 0);
    boolean isArmor = "armor".equals(d.topStyle);
    GLES30.glUniform1f(sTopRoughLoc, isArmor ? 0.26f : 0.72f);
    GLES30.glUniform1f(sTopMetalLoc, isArmor ? 0.68f : 0.0f);
    StudioShaderHelper.setUniformColor(sMatColorLoc[0], d.skinColor);
    StudioShaderHelper.setUniformColor(sMatColorLoc[1], d.hairColor);
    StudioShaderHelper.setUniformColor(sMatColorLoc[2], d.topColor);
    StudioShaderHelper.setUniformColor(sMatColorLoc[3], d.bottomColor);
    StudioShaderHelper.setUniformColor(sMatColorLoc[4], d.shoesColor);
    StudioShaderHelper.setUniformColor(sMatColorLoc[5], 0xfff8fafc);
    StudioShaderHelper.setUniformColor(sMatColorLoc[6], 0xff1e3a5f);
    StudioShaderHelper.setUniformColor(sMatColorLoc[7], StudioShaderHelper.darkenColor(d.hairColor, 0.85f));
    StudioShaderHelper.setUniformColor(sMatColorLoc[8], 0xff2b0e12);
    StudioShaderHelper.setUniformColor(sMatColorLoc[9], StudioShaderHelper.blendColor(d.skinColor, 0xff9e3b3a, 0.58f));
    StudioShaderHelper.setUniformColor(sMatColorLoc[10], 0xffcbd5e1);

    int stride = VERT_FLOATS * 4;
    GLES30.glEnableVertexAttribArray(0);
    GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, stride, 0);
    GLES30.glEnableVertexAttribArray(1);
    GLES30.glVertexAttribPointer(1, 3, GLES30.GL_FLOAT, false, stride, 12);
    GLES30.glEnableVertexAttribArray(2);
    GLES30.glVertexAttribPointer(2, 1, GLES30.GL_FLOAT, false, stride, 24);
    GLES30.glDrawElements(GLES30.GL_TRIANGLES, slot.idxCount, GLES30.GL_UNSIGNED_INT, 0);
    GLES30.glDisableVertexAttribArray(0);
    GLES30.glDisableVertexAttribArray(1);
    GLES30.glDisableVertexAttribArray(2);
  }

  private void drawSlotRig(ActorSlot slot, float[] model) {
    if (slot.rIdxCount <= 0) return;
    GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, slot.rVbo);
    GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, slot.rEbo);
    GLES30.glUniformMatrix4fv(rModelLoc, 1, false, model, 0);
    int stride = VERT_FLOATS * 4;
    GLES30.glEnableVertexAttribArray(0);
    GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, stride, 0);
    GLES30.glEnableVertexAttribArray(1);
    GLES30.glVertexAttribPointer(1, 3, GLES30.GL_FLOAT, false, stride, 12);
    GLES30.glEnableVertexAttribArray(2);
    GLES30.glVertexAttribPointer(2, 1, GLES30.GL_FLOAT, false, stride, 24);
    GLES30.glDrawElements(GLES30.GL_TRIANGLES, slot.rIdxCount, GLES30.GL_UNSIGNED_INT, 0);
    GLES30.glDisableVertexAttribArray(0);
    GLES30.glDisableVertexAttribArray(1);
    GLES30.glDisableVertexAttribArray(2);
  }

  private void drawProp(float x, float y, float z, float sx, float sy, float sz, int argb, float rough, float grid) {
    Matrix.setIdentityM(propMat, 0);
    Matrix.translateM(propMat, 0, x, y, z);
    Matrix.scaleM(propMat, 0, sx, sy, sz);
    GLES30.glUniformMatrix4fv(pModelLoc, 1, false, propMat, 0);
    GLES30.glUniform3f(pAlbedoLoc, Color.red(argb) / 255f, Color.green(argb) / 255f, Color.blue(argb) / 255f);
    GLES30.glUniform1f(pRoughLoc, rough);
    GLES30.glUniform1f(pAlphaLoc, 1.0f);
    GLES30.glUniform1f(pGridEnLoc, grid);
    GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 36);
  }

  @Override
  public void onDrawFrame(GL10 unused) {
    perf.onFrameStart(System.nanoTime());
    perf.cppBuildMs = 0f;
    if (library == null || library.isEmpty()) return;

    CharacterDefinitionModel a = library.get(Math.max(0, slotAIndex % library.size()));
    CharacterDefinitionModel b = library.get(Math.max(0, slotBIndex % library.size()));
    long nowMs = System.currentTimeMillis();
    float t = (nowMs - startMs) * 0.001f;

    // Cutscene Timeline smoothstep playback across saved Key Shots
    if (playingTimeline && shots.size() >= 2 && !scaling) {
      float totalSec = shots.size() * SHOT_DURATION_SEC;
      float elapsed = ((nowMs - timelineStartMs) * 0.001f) % totalSec;
      int seg = (int) (elapsed / SHOT_DURATION_SEC);
      int next = (seg + 1) % shots.size();
      float u = (elapsed - seg * SHOT_DURATION_SEC) / SHOT_DURATION_SEC;
      float e = u * u * (3f - 2f * u);
      KeyShot s0 = shots.get(seg);
      KeyShot s1 = shots.get(next);
      tgtYaw = s0.yaw + (s1.yaw - s0.yaw) * e;
      tgtPitch = s0.pitch + (s1.pitch - s0.pitch) * e;
      tgtZoom = s0.zoom + (s1.zoom - s0.zoom) * e;
      tgtLookX = s0.lookX + (s1.lookX - s0.lookX) * e;
      tgtLookY = s0.lookY + (s1.lookY - s0.lookY) * e;
      studioWind = s0.wind + (s1.wind - s0.wind) * e;
      scenePreset = s0.preset;
      rigViewMode = s0.rigMode;
      activeShotIndex = seg;
    } else if (camPreset == 5 && !scaling) {
      // Tracking orbit mode smoothly rotates camera around scene
      tgtYaw += 0.25f;
    }
    float sm = 0.14f;
    yawDeg += (tgtYaw - yawDeg) * sm;
    pitchDeg += (tgtPitch - pitchDeg) * sm;
    zoomDist += (tgtZoom - zoomDist) * sm;
    lookX += (tgtLookX - lookX) * sm;
    lookY += (tgtLookY - lookY) * sm;

    // Studio-specific sky, key/fill/rim lighting & floor palette
    float bgR = 0.07f, bgG = 0.09f, bgB = 0.14f;
    float kDx = 0.55f, kDy = 0.72f, kDz = 0.58f;
    float kCr = 1.2f, kCg = 1.08f, kCb = 0.96f;
    float fCr = 0.34f, fCg = 0.44f, fCb = 0.62f;
    float rCr = 0.60f, rCg = 0.72f, rCb = 0.95f;
    int floorCol = 0xff2b2622, propCol = 0xff6b5b4a;
    if ("battle".equals(studioId)) {
      bgR = 0.18f; bgG = 0.10f; bgB = 0.08f; kCr = 1.40f; kCg = 0.88f; kCb = 0.54f;
      floorCol = 0xff463225; propCol = 0xff755842; rCr = 1.0f; rCg = 0.55f; rCb = 0.25f;
    } else if ("action".equals(studioId)) {
      bgR = 0.14f; bgG = 0.08f; bgB = 0.16f; kCr = 1.32f; kCg = 0.78f; kCb = 0.62f;
      floorCol = 0xff242632; propCol = 0xff3b4254; rCr = 0.95f; rCg = 0.42f; rCb = 0.70f;
    } else if ("story".equals(studioId)) {
      bgR = 0.07f; bgG = 0.14f; bgB = 0.20f; kCr = 1.15f; kCg = 1.10f; kCb = 0.95f;
      floorCol = 0xff2b3e3a; propCol = 0xff2d6b7c; rCr = 0.45f; rCg = 0.88f; rCb = 0.95f;
    } else if ("strategy".equals(studioId)) {
      bgR = 0.08f; bgG = 0.12f; bgB = 0.18f; kCr = 1.05f; kCg = 1.12f; kCb = 1.25f;
      floorCol = 0xff273242; propCol = 0xff4c5c70; rCr = 0.55f; rCg = 0.78f; rCb = 1.0f;
    } else if ("explainer".equals(studioId)) {
      bgR = 0.06f; bgG = 0.10f; bgB = 0.17f; kCr = 1.22f; kCg = 1.22f; kCb = 1.22f;
      floorCol = 0xff1e293b; propCol = 0xff334155; rCr = 0.42f; rCg = 0.82f; rCb = 1.0f;
    } else if ("history".equals(studioId)) {
      bgR = 0.15f; bgG = 0.11f; bgB = 0.07f; kCr = 1.28f; kCg = 0.98f; kCb = 0.62f;
      floorCol = 0xff3c3022; propCol = 0xff70593d; rCr = 0.95f; rCg = 0.72f; rCb = 0.35f;
    } else {
      bgR = 0.10f; bgG = 0.16f; bgB = 0.24f; kCr = 1.25f; kCg = 1.12f; kCb = 0.90f;
      floorCol = 0xff5e4933; propCol = 0xff8a6b48;
    }

    // Engine 25.0 Cinematic Lighting Mood overrides
    if (lightingMood == 1) { // Golden Sunset
      bgR = 0.24f; bgG = 0.11f; bgB = 0.06f;
      kDx = 0.85f; kDy = 0.36f; kDz = 0.38f;
      kCr = 1.55f; kCg = 0.88f; kCb = 0.45f;
      fCr = 0.36f; fCg = 0.24f; fCb = 0.46f;
      rCr = 1.10f; rCg = 0.56f; rCb = 0.22f;
    } else if (lightingMood == 2) { // Neon Night
      bgR = 0.04f; bgG = 0.04f; bgB = 0.12f;
      kDx = -0.45f; kDy = 0.68f; kDz = 0.58f;
      kCr = 0.68f; kCg = 0.96f; kCb = 1.48f;
      fCr = 0.56f; fCg = 0.18f; fCb = 0.62f;
      rCr = 1.18f; rCg = 0.28f; rCb = 0.78f;
    } else if (lightingMood == 3) { // Misty Dawn
      bgR = 0.16f; bgG = 0.20f; bgB = 0.26f;
      kDx = 0.35f; kDy = 0.52f; kDz = 0.78f;
      kCr = 1.12f; kCg = 1.18f; kCb = 1.28f;
      fCr = 0.48f; fCg = 0.54f; fCb = 0.64f;
      rCr = 0.82f; rCg = 0.90f; rCb = 1.05f;
    }

    // Choreography clips, transforms & automatic multi-bone Look-At targeting
    int clipA = 0, clipB = 0;
    float ax = -0.68f, az = 0f, ayaw = 35f, bx = 0.68f, bz = 0f, byaw = -35f;
    float lookA = 0f, lookB = 0f;
    boolean talkA = false;
    if (scenePreset == 0) { // faceoff
      clipA = 2; clipB = 2; ax = -0.78f; ayaw = 82f; bx = 0.78f; byaw = -82f;
      lookA = 6f; lookB = -6f;
    } else if (scenePreset == 1) { // dialogue: auto Look-At at each other!
      clipA = 5; clipB = 0; ax = -0.62f; ayaw = 42f; bx = 0.62f; byaw = -42f;
      lookA = 32f; lookB = -32f; talkA = true;
    } else if (scenePreset == 2) { // presenter looks toward camera
      clipA = 5; clipB = 0; ax = 0f; az = 0.28f; ayaw = 0f; bx = -0.95f; bz = -0.45f; byaw = 24f;
      lookA = Math.max(-35f, Math.min(35f, yawDeg * 0.4f)); lookB = 30f; talkA = true;
    } else if (scenePreset == 3) { // synchronized IK march
      clipA = 1; clipB = 1; ax = -0.58f; ayaw = 0f; bx = 0.58f; byaw = 0f;
      lookA = (float) Math.sin(t * 0.8f) * 14f; lookB = -lookA;
    } else if (scenePreset == 4) { // Heroic Combat Duel (Engine 24.0 Combat clip!)
      clipA = 4; clipB = 4; ax = -0.82f; ayaw = 78f; bx = 0.82f; byaw = -78f;
      lookA = 8f; lookB = -8f;
    } else if (scenePreset == 5) { // Expressive Cinematic Dialogue (Talk clip on both!)
      clipA = 5; clipB = 5; ax = -0.60f; ayaw = 38f; bx = 0.60f; byaw = -38f;
      lookA = 30f; lookB = -30f; talkA = true;
    } else if (scenePreset == 6) { // Triumphant Victory Celebration (Engine 25.0!)
      clipA = 6; clipB = 6; ax = -0.62f; ayaw = 14f; bx = 0.62f; byaw = -14f;
      lookA = 12f; lookB = -12f;
    } else { // Tactical Night Stealth (Engine 25.0!)
      clipA = 7; clipB = 7; ax = -0.70f; az = 0.12f; ayaw = 22f; bx = 0.70f; bz = -0.18f; byaw = -22f;
      lookA = 18f; lookB = -18f;
    }

    // Turn-taking or explicit active speaker resolution (0=A, 1=B, 2=C, 3=D, -1=none)
    int activeSpeaker = -1;
    if (speakerMode == 0) {
      if (talkA || wavLipLoaded) activeSpeaker = ((int) (t / 3.2f)) % Math.max(2, castCount);
    } else if (speakerMode >= 1 && speakerMode <= 4) {
      activeSpeaker = Math.min(castCount - 1, speakerMode - 1);
    }
    if (activeSpeaker == 0) { lookA = 24f; lookB = -34f; activeSpeakerBadge = a.displayName; }
    else if (activeSpeaker == 1) { lookA = 34f; lookB = -24f; activeSpeakerBadge = b.displayName; }
    else if (activeSpeaker == 2) { activeSpeakerBadge = library.get(Math.max(0, slotCIndex % library.size())).displayName; }
    else if (activeSpeaker == 3) { activeSpeakerBadge = library.get(Math.max(0, slotDIndex % library.size())).displayName; }
    else { activeSpeakerBadge = ""; }

    Matrix.setIdentityM(modelA, 0);
    Matrix.translateM(modelA, 0, ax, 0f, az);
    Matrix.rotateM(modelA, 0, ayaw, 0f, 1f, 0f);
    Matrix.setIdentityM(modelB, 0);
    Matrix.translateM(modelB, 0, bx, 0f, bz);
    Matrix.rotateM(modelB, 0, byaw, 0f, 1f, 0f);

    float lipJaw = 0f, lipRound = 0f, lipSpread = 0f;
    if (activeSpeaker >= 0) {
      if (wavLipLoaded && engineHandle != 0L) {
        float wt = wavHelper.isPlaying() ? wavHelper.currentTimeSec() : t;
        float[] wlip = NativeEngineBridge.safeEvaluateWavLipSync(engineHandle, wt, true);
        if (wlip != null && wlip.length >= 5) {
          lipJaw = wlip[0]; lipRound = wlip[1]; lipSpread = wlip[2];
        }
      } else {
        float[] lip = NativeEngineBridge.safeEvaluateLipSync(
            engineHandle, a.lipSyncText != null && !a.lipSyncText.isEmpty() ? a.lipSyncText : "مرحبا بكم في الاستوديو",
            t, true);
        if (lip != null && lip.length == 5) {
          lipJaw = lip[0]; lipRound = lip[1]; lipSpread = lip[2];
        }
      }
    }
    float blink = ((t % 4.0f) > 3.82f) ? 1.0f : 0.0f;
    boolean hasA = updateSlotMesh(slotA, a, activeSpeaker == 0 ? 5 : clipA, t * a.animSpeed, blink,
        activeSpeaker == 0 ? lipJaw : 0f, activeSpeaker == 0 ? lipRound : 0f, activeSpeaker == 0 ? lipSpread : 0f, lookA);
    boolean hasB = updateSlotMesh(slotB, b, activeSpeaker == 1 ? 5 : clipB, t * b.animSpeed + 0.6f, 0f,
        activeSpeaker == 1 ? lipJaw : 0f, activeSpeaker == 1 ? lipRound : 0f, activeSpeaker == 1 ? lipSpread : 0f, lookB);

    CharacterDefinitionModel cDef = null, dDef = null;
    boolean hasC = false, hasD = false;
    if (castCount >= 3) {
      cDef = library.get(Math.max(0, slotCIndex % library.size()));
      Matrix.setIdentityM(modelC, 0);
      Matrix.translateM(modelC, 0, -1.55f, 0f, -0.78f);
      Matrix.rotateM(modelC, 0, 28f, 0f, 1f, 0f);
      int clipC = (activeSpeaker == 2) ? 5
          : (scenePreset == 7 ? 7 : (scenePreset == 6 ? 6 : (scenePreset == 4 ? 4 : (scenePreset == 3 ? 1 : 0))));
      hasC = updateSlotMesh(slotC, cDef, clipC, t * cDef.animSpeed + 1.1f, 0f,
          activeSpeaker == 2 ? lipJaw : 0f, activeSpeaker == 2 ? lipRound : 0f, activeSpeaker == 2 ? lipSpread : 0f, 18f);
    }
    if (castCount >= 4) {
      dDef = library.get(Math.max(0, slotDIndex % library.size()));
      Matrix.setIdentityM(modelD, 0);
      Matrix.translateM(modelD, 0, 1.55f, 0f, -0.78f);
      Matrix.rotateM(modelD, 0, -28f, 0f, 1f, 0f);
      int clipD = (activeSpeaker == 3) ? 5
          : (scenePreset == 7 ? 7 : (scenePreset == 6 ? 6 : (scenePreset == 4 ? 4 : (scenePreset == 3 ? 1 : 0))));
      hasD = updateSlotMesh(slotD, dDef, clipD, t * dDef.animSpeed + 1.7f, 0f,
          activeSpeaker == 3 ? lipJaw : 0f, activeSpeaker == 3 ? lipRound : 0f, activeSpeaker == 3 ? lipSpread : 0f, -18f);
    }

    Matrix.orthoM(lightProjMat, 0, -3.2f, 3.2f, -1.8f, 2.8f, 0.5f, 12.0f);
    Matrix.setLookAtM(lightViewMat, 0, kDx * 4.5f, kDy * 4.5f + 1.0f, kDz * 4.5f, 0f, 0.8f, 0f, 0f, 1f, 0f);
    Matrix.multiplyMM(lightVpMat, 0, lightProjMat, 0, lightViewMat, 0);

    if (shadowReady && (hasA || hasB || hasC || hasD) && rigViewMode != 2) {
      GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, shadowFbo);
      GLES30.glViewport(0, 0, StudioShaderHelper.SHADOW_SIZE, StudioShaderHelper.SHADOW_SIZE);
      GLES30.glClear(GLES30.GL_DEPTH_BUFFER_BIT);
      GLES30.glUseProgram(shadowProg);
      GLES30.glUniformMatrix4fv(shLightVpLoc, 1, false, lightVpMat, 0);
      if (hasA) drawSlotDepth(slotA, modelA);
      if (hasB) drawSlotDepth(slotB, modelB);
      if (hasC) drawSlotDepth(slotC, modelC);
      if (hasD) drawSlotDepth(slotD, modelD);
      GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
      GLES30.glViewport(0, 0, vpWidth, vpHeight);
    }

    GLES30.glClearColor(bgR, bgG, bgB, 1.0f);
    GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT | GLES30.GL_DEPTH_BUFFER_BIT);

    float radYaw = (float) Math.toRadians(yawDeg);
    float radPitch = (float) Math.toRadians(pitchDeg);
    float camX = lookX + (float) (Math.sin(radYaw) * Math.cos(radPitch) * zoomDist);
    float camY = lookY + (float) Math.sin(radPitch) * zoomDist;
    float camZ = (float) (Math.cos(radYaw) * Math.cos(radPitch) * zoomDist);
    Matrix.setLookAtM(viewMat, 0, camX, camY, camZ, lookX, lookY, 0f, 0f, 1f, 0f);
    Matrix.multiplyMM(vpMat, 0, projMat, 0, viewMat, 0);

    if (shadowReady) {
      GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
      GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, shadowTex);
    }

    // Ground & Studio Props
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

    int stride = 6 * 4;
    boxBuf.position(0);
    GLES30.glEnableVertexAttribArray(0);
    GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, stride, boxBuf);
    boxBuf.position(3);
    GLES30.glEnableVertexAttribArray(1);
    GLES30.glVertexAttribPointer(1, 3, GLES30.GL_FLOAT, false, stride, boxBuf);

    drawProp(0f, -0.05f, 0f, 9.0f, 0.10f, 9.0f, floorCol, 0.85f, 1.0f);
    int discCol = 0xfff5c542;
    int moteCol = 0xfffde68a;
    if ("battle".equals(studioId) || "history".equals(studioId)) {
      drawProp(-2.2f, 1.15f, -1.8f, 0.42f, 2.3f, 0.42f, propCol, 0.88f, 0f);
      drawProp( 2.2f, 0.90f, -1.8f, 0.42f, 1.8f, 0.42f, propCol, 0.88f, 0f);
      drawProp(-2.2f, 2.38f, -1.8f, 0.56f, 0.18f, 0.56f, 0xff8b6f4e, 0.82f, 0f);
      drawProp( 2.2f, 1.88f, -1.8f, 0.56f, 0.18f, 0.56f, 0xff8b6f4e, 0.82f, 0f);
      drawProp(-1.1f, 0.45f, -2.4f, 0.65f, 0.9f, 0.50f, propCol, 0.90f, 0f);
      drawProp( 1.2f, 0.30f, -2.5f, 0.95f, 0.6f, 0.55f, propCol, 0.92f, 0f);
      // Warm flanking braziers / embers
      float flicker = 0.10f + 0.04f * (float) Math.sin(t * 9.0f);
      drawProp(-1.55f, 0.38f, -0.85f, 0.18f, 0.76f, 0.18f, 0xff3b2f26, 0.78f, 0f);
      drawProp(-1.55f, 0.82f, -0.85f, 0.16f + flicker, 0.22f, 0.16f + flicker, 0xffff8c32, 0.15f, 0f);
      drawProp( 1.55f, 0.38f, -0.85f, 0.18f, 0.76f, 0.18f, 0xff3b2f26, 0.78f, 0f);
      drawProp( 1.55f, 0.82f, -0.85f, 0.16f + flicker, 0.22f, 0.16f + flicker, 0xffff8c32, 0.15f, 0f);
      discCol = "battle".equals(studioId) ? 0xffe87d3a : 0xfff0c46c;
      moteCol = "battle".equals(studioId) ? 0xffff9e44 : 0xfff5d796;
    } else if ("action".equals(studioId)) {
      drawProp(-2.0f, 1.4f, -2.8f, 1.2f, 2.8f, 1.0f, propCol, 0.65f, 0f);
      drawProp( 0.2f, 1.9f, -3.2f, 1.5f, 3.8f, 1.0f, propCol, 0.65f, 0f);
      drawProp( 2.3f, 1.1f, -2.6f, 1.1f, 2.2f, 1.0f, propCol, 0.65f, 0f);
      // Neon rooftop beacons
      drawProp(-2.0f, 2.85f, -2.4f, 0.9f, 0.10f, 0.12f, 0xffff4081, 0.18f, 0f);
      drawProp( 0.2f, 3.60f, -2.75f, 1.1f, 0.10f, 0.12f, 0xff38bdf8, 0.18f, 0f);
      discCol = 0xfff472b6;
      moteCol = 0xff7dd3fc;
    } else if ("story".equals(studioId)) {
      // Extended ocean surface with multi-layer procedural waves (box-based but denser and taller for visibility)
      float oceanBaseY = 0.02f;
      for (int layer = 0; layer < 3; layer++) {
        float layerZ = -1.2f - layer * 0.55f;
        float layerScale = 1.0f - layer * 0.18f;
        int waveCount = 6 + layer * 2;
        for (int wave = 0; wave < waveCount; wave++) {
          float wx = -2.4f + (wave * 4.8f / waveCount) + (float) Math.sin(t * 0.4f + layer) * 0.08f;
          float phase = t * (1.8f + studioWind * 0.6f) + wave * 1.1f + layer * 0.7f;
          float wy = oceanBaseY + (float) Math.sin(phase) * (0.045f + studioWind * 0.06f) * layerScale;
          float waveH = 0.04f + (float) Math.abs(Math.sin(phase * 0.7f)) * 0.06f * studioWind;
          int col = (layer == 0) ? 0xff1a6b82 : (layer == 1 ? 0xff2a8ca8 : 0xff3aa8c4);
          drawProp(wx, wy, layerZ, 0.48f * layerScale, waveH, 0.12f, col, 0.15f + layer * 0.05f, 0f);
        }
      }
      // Distant horizon ocean band
      drawProp(0f, 0.01f, -3.8f, 6.5f, 0.03f, 1.2f, 0xff0e3d4a, 0.12f, 0f);

      float seaDrift = (float) Math.sin(t * 0.28f) * 0.22f;
      float seaBob = (float) Math.sin(t * (1.1f + studioWind * 0.4f)) * (0.04f + studioWind * 0.045f);
      float roll = (float) Math.sin(t * 0.9f) * 0.08f * studioWind;
      // More detailed research ship silhouette (hull, cabin, masts, funnel, lights) that bobs, drifts and rolls
      float shipX = seaDrift;
      float shipY = 1.15f + seaBob;
      float shipZ = -2.05f;
      // Hull
      drawProp(shipX, shipY, shipZ, 5.2f, 0.55f, 0.85f, 0xff5a3e28, 0.92f, roll);
      // Cabin / superstructure
      drawProp(shipX + 0.4f, shipY + 0.55f, shipZ, 1.6f, 0.55f, 0.65f, 0xff6b5038, 0.88f, roll);
      // Funnel
      drawProp(shipX + 0.9f, shipY + 1.05f, shipZ, 0.28f, 0.55f, 0.28f, 0xff4a3424, 0.9f, roll);
      // Forward and aft masts
      drawProp(shipX - 1.6f, shipY + 1.3f, shipZ, 0.16f, 1.8f, 0.16f, 0xff5c4030, 0.95f, roll);
      drawProp(shipX + 1.7f, shipY + 1.1f, shipZ, 0.16f, 1.5f, 0.16f, 0xff5c4030, 0.95f, roll);
      // Cross spars / lights
      drawProp(shipX - 1.6f, shipY + 2.0f, shipZ, 0.7f, 0.08f, 0.08f, 0xfffef08a, 0.25f, roll);
      drawProp(shipX + 1.7f, shipY + 1.75f, shipZ, 0.55f, 0.08f, 0.08f, 0xfffef08a, 0.25f, roll);
      // Deck lights
      drawProp(shipX - 0.6f, shipY + 0.35f, shipZ - 0.35f, 0.12f, 0.12f, 0.12f, 0xffffe082, 0.18f, 0f);
      drawProp(shipX + 0.8f, shipY + 0.35f, shipZ + 0.35f, 0.12f, 0.12f, 0.12f, 0xffffe082, 0.18f, 0f);

      // Storm rain-like motes when wind is high
      if (studioWind > 0.9f) {
        for (int r = 0; r < 12; r++) {
          float rx = ((r * 1.7f + t * 3.2f) % 5.0f) - 2.5f;
          float ry = 1.8f - ((r * 0.4f + t * 2.1f) % 1.6f);
          float rz = -1.8f + (r % 4) * 0.3f;
          drawProp(rx, ry, rz, 0.015f, 0.08f, 0.015f, 0xffa0c4d8, 0.12f, 0f);
        }
      }
      discCol = lightingMood == 2 ? 0xff7dd3fc : 0xffbae6fd;
      moteCol = studioWind > 0.8f ? 0xff94a3b8 : 0xff6ee7b7;
    } else {
      drawProp(-1.9f, 0.95f, -2.1f, 0.5f, 1.9f, 0.5f, propCol, 0.8f, 0f);
      drawProp( 1.9f, 0.95f, -2.1f, 0.5f, 1.9f, 0.5f, propCol, 0.8f, 0f);
      drawProp( 0.0f, 1.95f, -2.1f, 4.3f, 0.35f, 0.5f, propCol, 0.8f, 0f);
      discCol = "explainer".equals(studioId) ? 0xff7dd3fc : 0xfffde047;
      moteCol = "explainer".equals(studioId) ? 0xffbae6fd : 0xfffef3c7;
    }
    // Layered cinematic horizon sun/moon disc & drifting wind-driven particles (28 motes)
    drawProp(0.0f, 2.85f, -6.5f, 1.65f, 1.65f, 0.12f, discCol, 0.10f, 0f);
    float windSpeed = 0.28f + studioWind * 0.95f;
    for (int p = 0; p < 28; p++) {
      float fp = (float) p;
      float px = ((fp * 1.37f + t * windSpeed * (0.45f + (p % 5) * 0.12f)) % 5.6f) - 2.8f;
      float py = 0.25f + (fp * 0.41f) % 2.1f + (float) Math.sin(t * 1.8f + fp) * 0.14f;
      float pz = -2.2f + ((fp * 0.89f) % 3.6f);
      float sz = 0.022f + (p % 3) * 0.010f;
      drawProp(px, py, pz, sz, sz, sz, moteCol, 0.08f, 0f);
    }
    GLES30.glDisableVertexAttribArray(0);
    GLES30.glDisableVertexAttribArray(1);

    // Draw Character Meshes (up to 4 simultaneous characters!)
    if ((hasA || hasB || hasC || hasD) && rigViewMode != 2) {
      GLES30.glUseProgram(smoothProg);
      GLES30.glUniformMatrix4fv(sViewProjLoc, 1, false, vpMat, 0);
      GLES30.glUniformMatrix4fv(sLightVpLoc, 1, false, lightVpMat, 0);
      GLES30.glUniform1i(sShadowMapLoc, 0);
      GLES30.glUniform1f(sShadowEnLoc, shadowReady ? 1f : 0f);
      GLES30.glUniform3f(sCamLoc, camX, camY, camZ);
      GLES30.glUniform3f(sKeyDirLoc, kDx, kDy, kDz);
      GLES30.glUniform3f(sKeyColLoc, kCr, kCg, kCb);
      GLES30.glUniform3f(sFillDirLoc, -0.6f, 0.25f, 0.35f);
      GLES30.glUniform3f(sFillColLoc, fCr, fCg, fCb);
      GLES30.glUniform3f(sRimColLoc, rCr, rCg, rCb);
      GLES30.glUniform3f(sGroundBounceLoc, 0.14f, 0.15f, 0.20f);
      if (hasA) drawSlotColor(slotA, a, modelA);
      if (hasB) drawSlotColor(slotB, b, modelB);
      if (hasC && cDef != null) drawSlotColor(slotC, cDef, modelC);
      if (hasD && dDef != null) drawSlotColor(slotD, dDef, modelD);
    }

    // Engine 23.0: Draw Live 36-Bone Hierarchical Diamond Network for ALL active characters (2..4)
    if (rigViewMode > 0 && (hasA || hasB || hasC || hasD)) {
      if (rigViewMode == 1) GLES30.glDisable(GLES30.GL_DEPTH_TEST);
      GLES30.glUseProgram(rigProg);
      GLES30.glUniformMatrix4fv(rViewProjLoc, 1, false, vpMat, 0);
      GLES30.glUniform1f(rAlphaLoc, rigViewMode == 1 ? 0.80f : 1.0f);
      if (hasA) drawSlotRig(slotA, modelA);
      if (hasB) drawSlotRig(slotB, modelB);
      if (hasC) drawSlotRig(slotC, modelC);
      if (hasD) drawSlotRig(slotD, modelD);
      if (rigViewMode == 1) GLES30.glEnable(GLES30.GL_DEPTH_TEST);
    }

    GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, 0);
    GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, 0);

    // Handle zero-permission H.264 MP4 + AAC-LC Audio + Cinematic Letterbox/RTL Subtitle Recording
    if (pendingRecordStart) {
      pendingRecordStart = false;
      if (videoRecorder == null) videoRecorder = new StudioVideoRecorder(this);
      final boolean started = videoRecorder.start(
          recordHd720, loadedWavPcm, cinematicOverlay, activeSpeakerBadge, currentSubtitleLine());
      final boolean withAud = videoRecorder.hasAudioTrack();
      recordingVideo = started;
      runOnUiThread(new Runnable() {
        @Override public void run() {
          if (recBtn != null) recBtn.setText(started ? (withAud ? " ⏹ MP4+♪ " : " ⏹ MP4 ") : " ● MP4 ");
          if (!started) {
            Toast.makeText(StudioSceneActivity.this, "تعذّر تهيئة مسجّل MP4 على هذا الجهاز.", Toast.LENGTH_SHORT).show();
          }
          renderControls();
        }
      });
    }
    if (recordingVideo && videoRecorder != null && videoRecorder.isActive()) {
      videoRecorder.captureGlFrame(vpWidth, vpHeight, System.nanoTime());
    }
    if (pendingRecordStop) {
      pendingRecordStop = false;
      recordingVideo = false;
      final File mp4Out = (videoRecorder != null) ? videoRecorder.stopAndFinish() : null;
      runOnUiThread(new Runnable() {
        @Override public void run() {
          if (recBtn != null) recBtn.setText(" ● MP4 ");
          renderControls();
          shareRecordedMp4(mp4Out);
        }
      });
    }

    if (nowMs - lastHudMs >= 200L) {
      lastHudMs = nowMs;
      final int totVerts = slotA.lastVerts + slotB.lastVerts
          + (hasC ? slotC.lastVerts : 0) + (hasD ? slotD.lastVerts : 0);
      final int totTris = slotA.lastTris + slotB.lastTris
          + (hasC ? slotC.lastTris : 0) + (hasD ? slotD.lastTris : 0);
      final int activeActors = castCount;
      final int recFrames = (recordingVideo && videoRecorder != null) ? videoRecorder.getFramesEncoded() : -1;
      final String perfStr = showPerfOverlay
          ? perf.formatSummary(this, totVerts, totTris, shadowReady)
          : null;
      runOnUiThread(new Runnable() {
        @Override public void run() {
          String shotBadge = playingTimeline
              ? String.format(" · 🎬 %d/%d", activeShotIndex + 1, shots.size())
              : "";
          String recBadge = recFrames >= 0 ? String.format(" · 🔴 %df", recFrames) : "";
          statusLabel.setText(String.format("%s%s%s · %d×%d عظمة · %d مثلث",
              studioName, shotBadge, recBadge, boneCount, activeActors, totTris));
          if (perfStr != null && perfOverlay != null) perfOverlay.setText(perfStr);
        }
      });
    }
  }

  @Override
  protected void onResume() {
    super.onResume();
    if (store != null) {
      library = store.listAll();
      if (panelContent != null) renderControls();
    }
    if (glView != null) glView.onResume();
  }

  @Override
  protected void onPause() {
    wavHelper.stop();
    if (videoRecorder != null && recordingVideo) {
      recordingVideo = false;
      pendingRecordStart = false;
      pendingRecordStop = false;
      videoRecorder.abortQuietly();
    }
    saveStudioSceneState();
    super.onPause();
    if (glView != null) glView.onPause();
  }

  @Override
  protected void onDestroy() {
    wavHelper.stop();
    if (videoRecorder != null) {
      videoRecorder.abortQuietly();
      videoRecorder = null;
    }
    if (engineHandle != 0L) {
      NativeEngineBridge.nativeDestroy(engineHandle);
      engineHandle = 0L;
    }
    super.onDestroy();
  }
}
