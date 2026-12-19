package studio.rakanws.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.graphics.Color;
import android.graphics.Typeface;
import android.opengl.GLES30;
import android.opengl.GLSurfaceView;
import android.opengl.Matrix;
import android.os.Bundle;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.List;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/**
 * Native Android Character Editor & Library (MIM-227).
 * Continuous OpenGL ES 3.0 viewport rendering an articulated parametric 3D humanoid
 * with PBR wrap-SSS skin shading, facial morph controls, modular outfit & hair cards,
 * live animation clips, Undo/Redo, atomic saves, and RTL tabbed controls.
 */
public final class CharacterEditorActivity extends Activity implements GLSurfaceView.Renderer {
  private static final String VS_PBR =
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

  private static final String FS_PBR =
      "#version 300 es\n" +
      "precision mediump float;\n" +
      "in vec3 vWorldPos;\n" +
      "in vec3 vWorldNorm;\n" +
      "uniform vec3 uAlbedo;\n" +
      "uniform float uRoughness;\n" +
      "uniform float uSubsurface;\n" +
      "uniform vec3 uCameraPos;\n" +
      "out vec4 fragColor;\n" +
      "void main() {\n" +
      "  vec3 N = normalize(vWorldNorm);\n" +
      "  vec3 L = normalize(vec3(0.45, 0.78, 0.65));\n" +
      "  vec3 V = normalize(uCameraPos - vWorldPos);\n" +
      "  vec3 H = normalize(L + V);\n" +
      "  float ndotl = dot(N, L);\n" +
      "  float lambert = max(ndotl, 0.0);\n" +
      "  float wrapped = clamp((ndotl + 0.42) / 1.42, 0.0, 1.0);\n" +
      "  float sss = max(0.0, wrapped - lambert) * uSubsurface;\n" +
      "  float specPow = mix(96.0, 12.0, clamp(uRoughness, 0.0, 1.0));\n" +
      "  float spec = pow(max(dot(N, H), 0.0), specPow) * mix(0.45, 0.06, uRoughness);\n" +
      "  float hemi = 0.22 + 0.14 * (0.5 + 0.5 * N.y);\n" +
      "  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.22;\n" +
      "  vec3 col = uAlbedo * (lambert + hemi + rim) + vec3(0.88, 0.26, 0.16) * sss + vec3(spec);\n" +
      "  col = col / (vec3(1.0) + col * 0.22);\n" +
      "  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);\n" +
      "}\n";

  // Unit cube: 36 vertices x (px, py, pz, nx, ny, nz)
  private static final float[] UNIT_BOX = {
      // +Z
      -0.5f,-0.5f, 0.5f,  0, 0, 1,   0.5f,-0.5f, 0.5f,  0, 0, 1,   0.5f, 0.5f, 0.5f,  0, 0, 1,
      -0.5f,-0.5f, 0.5f,  0, 0, 1,   0.5f, 0.5f, 0.5f,  0, 0, 1,  -0.5f, 0.5f, 0.5f,  0, 0, 1,
      // -Z
       0.5f,-0.5f,-0.5f,  0, 0,-1,  -0.5f,-0.5f,-0.5f,  0, 0,-1,  -0.5f, 0.5f,-0.5f,  0, 0,-1,
       0.5f,-0.5f,-0.5f,  0, 0,-1,  -0.5f, 0.5f,-0.5f,  0, 0,-1,   0.5f, 0.5f,-0.5f,  0, 0,-1,
      // -X
      -0.5f,-0.5f,-0.5f, -1, 0, 0,  -0.5f,-0.5f, 0.5f, -1, 0, 0,  -0.5f, 0.5f, 0.5f, -1, 0, 0,
      -0.5f,-0.5f,-0.5f, -1, 0, 0,  -0.5f, 0.5f, 0.5f, -1, 0, 0,  -0.5f, 0.5f,-0.5f, -1, 0, 0,
      // +X
       0.5f,-0.5f, 0.5f,  1, 0, 0,   0.5f,-0.5f,-0.5f,  1, 0, 0,   0.5f, 0.5f,-0.5f,  1, 0, 0,
       0.5f,-0.5f, 0.5f,  1, 0, 0,   0.5f, 0.5f,-0.5f,  1, 0, 0,   0.5f, 0.5f, 0.5f,  1, 0, 0,
      // +Y
      -0.5f, 0.5f, 0.5f,  0, 1, 0,   0.5f, 0.5f, 0.5f,  0, 1, 0,   0.5f, 0.5f,-0.5f,  0, 1, 0,
      -0.5f, 0.5f, 0.5f,  0, 1, 0,   0.5f, 0.5f,-0.5f,  0, 1, 0,  -0.5f, 0.5f,-0.5f,  0, 1, 0,
      // -Y
      -0.5f,-0.5f,-0.5f,  0,-1, 0,   0.5f,-0.5f,-0.5f,  0,-1, 0,   0.5f,-0.5f, 0.5f,  0,-1, 0,
      -0.5f,-0.5f,-0.5f,  0,-1, 0,   0.5f,-0.5f, 0.5f,  0,-1, 0,  -0.5f,-0.5f, 0.5f,  0,-1, 0,
  };

  private static final int[] SKIN_SWATCHES = {0xffe4be9e, 0xffd1a17b, 0xffc69470, 0xff9d6a49, 0xff6b442b};
  private static final int[] HAIR_SWATCHES = {0xff181412, 0xff3b281c, 0xff6d4c32, 0xffa67c52, 0xffcbd5e1};
  private static final int[] CLOTH_SWATCHES = {0xff28466e, 0xff1f2937, 0xff7f1d1d, 0xff14532d, 0xffd97706, 0xffe2e8f0};

  private GLSurfaceView glView;
  private CharacterLibraryStore store;
  private CharacterDefinitionModel current;
  private final CharacterDefinitionModel.History history = new CharacterDefinitionModel.History();
  private volatile CharacterDefinitionModel renderDef;
  private boolean dirty = false;
  private long engineHandle = 0L;

  private LinearLayout panelContent;
  private TextView titleLabel;
  private TextView statusLabel;
  private TextView undoBtn;
  private TextView redoBtn;
  private TextView saveBtn;
  private String activeTab = "body";

  // GL state
  private int program = 0;
  private int uModelLoc, uViewProjLoc, uAlbedoLoc, uRoughLoc, uSssLoc, uCamLoc;
  private FloatBuffer boxBuf;
  private final float[] projMat = new float[16];
  private final float[] viewMat = new float[16];
  private final float[] vpMat = new float[16];
  private final float[] tmpMat = new float[16];
  private final float[] modelMat = new float[16];

  private volatile float yawDeg = 20f;
  private volatile float pitchDeg = 10f;
  private volatile float zoomDist = 3.1f;
  private float lastX = 0f, lastY = 0f;
  private long startMs = 0L;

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
    tv.setPadding(dp(12), dp(8), dp(12), dp(8));
    tv.setBackgroundColor(active ? 0xfff5c542 : 0xff1e293b);
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
    lp.setMarginEnd(dp(6));
    tv.setLayoutParams(lp);
    tv.setOnClickListener(listener);
    return tv;
  }

  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    startMs = System.currentTimeMillis();

    ByteBuffer bb = ByteBuffer.allocateDirect(UNIT_BOX.length * 4);
    bb.order(ByteOrder.nativeOrder());
    boxBuf = bb.asFloatBuffer();
    boxBuf.put(UNIT_BOX).position(0);

    if (NativeEngineBridge.isLoaded()) {
      engineHandle = NativeEngineBridge.nativeCreate(
          getCacheDir().getAbsolutePath(), getFilesDir().getAbsolutePath());
    }

    store = new CharacterLibraryStore(this);
    List<CharacterDefinitionModel> all = store.listAll();
    current = all.get(0).copy();
    history.reset(current);
    renderDef = current.copy();

    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    root.setBackgroundColor(0xff0a0f1e);

    // Top live GLES 3.0 viewport (~47% height)
    FrameLayout vpFrame = new FrameLayout(this);
    glView = new GLSurfaceView(this);
    glView.setEGLContextClientVersion(3);
    glView.setRenderer(this);
    glView.setRenderMode(GLSurfaceView.RENDERMODE_CONTINUOUSLY);
    glView.setOnTouchListener(new View.OnTouchListener() {
      @Override
      public boolean onTouch(View v, MotionEvent e) {
        int a = e.getActionMasked();
        if (a == MotionEvent.ACTION_DOWN) {
          lastX = e.getX();
          lastY = e.getY();
        } else if (a == MotionEvent.ACTION_MOVE) {
          float dx = e.getX() - lastX;
          float dy = e.getY() - lastY;
          lastX = e.getX();
          lastY = e.getY();
          yawDeg += dx * 0.45f;
          pitchDeg = Math.max(-25f, Math.min(45f, pitchDeg + dy * 0.30f));
        }
        return true;
      }
    });
    vpFrame.addView(glView, new FrameLayout.LayoutParams(-1, -1));

    // Compact translucent top action bar inside viewport
    LinearLayout topBar = new LinearLayout(this);
    topBar.setOrientation(LinearLayout.HORIZONTAL);
    topBar.setGravity(Gravity.CENTER_VERTICAL);
    topBar.setPadding(dp(10), dp(8), dp(10), dp(8));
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
        if (p != null) { applyModel(p, false); }
      }
    });
    topBar.addView(undoBtn);

    redoBtn = chip("↷", false, new View.OnClickListener() {
      @Override public void onClick(View v) {
        CharacterDefinitionModel n = history.redo();
        if (n != null) { applyModel(n, false); }
      }
    });
    topBar.addView(redoBtn);

    saveBtn = chip("حفظ", true, new View.OnClickListener() {
      @Override public void onClick(View v) { saveCurrent(true); }
    });
    topBar.addView(saveBtn);

    vpFrame.addView(topBar, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));

    // Bottom status bar inside viewport
    LinearLayout hudBottom = new LinearLayout(this);
    hudBottom.setOrientation(LinearLayout.HORIZONTAL);
    hudBottom.setGravity(Gravity.CENTER_VERTICAL);
    hudBottom.setPadding(dp(10), dp(4), dp(10), dp(4));
    hudBottom.setBackgroundColor(0x990a0f1e);
    statusLabel = txt("", 11, 0xff38bdf8);
    hudBottom.addView(statusLabel, new LinearLayout.LayoutParams(0, -2, 1));
    TextView zoomOut = txt(" − ", 16, 0xfff8fafc);
    zoomOut.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { zoomDist = Math.min(5.2f, zoomDist + 0.35f); }
    });
    TextView zoomIn = txt(" + ", 16, 0xfff8fafc);
    zoomIn.setOnClickListener(new View.OnClickListener() {
      @Override public void onClick(View v) { zoomDist = Math.max(1.8f, zoomDist - 0.35f); }
    });
    hudBottom.addView(zoomIn);
    hudBottom.addView(zoomOut);
    vpFrame.addView(hudBottom, new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM));

    root.addView(vpFrame, new LinearLayout.LayoutParams(-1, 0, 0.47f));

    // Native RTL Tab bar
    HorizontalScrollView tabScroll = new HorizontalScrollView(this);
    tabScroll.setBackgroundColor(0xff11192e);
    tabScroll.setPadding(dp(8), dp(6), dp(8), dp(6));
    LinearLayout tabRow = new LinearLayout(this);
    tabRow.setOrientation(LinearLayout.HORIZONTAL);
    final String[][] tabs = {
        {"library", "المكتبة"},
        {"body", "الجسم"},
        {"face", "الوجه"},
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

    // Scrollable editor panel (~53%)
    ScrollView panelScroll = new ScrollView(this);
    panelScroll.setBackgroundColor(0xff0f172a);
    panelContent = new LinearLayout(this);
    panelContent.setOrientation(LinearLayout.VERTICAL);
    panelContent.setPadding(dp(14), dp(10), dp(14), dp(18));
    panelScroll.addView(panelContent);
    root.addView(panelScroll, new LinearLayout.LayoutParams(-1, 0, 0.53f));

    setContentView(root);
    refreshStatus();
    renderPanel();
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
      statusLabel.setText(String.format("JNI v%s · عظام:%d · مثلثات:%d · LOD%d · %s",
          NativeEngineBridge.isLoaded() ? "20" : "Java",
          stats[0], stats[1], stats[2], stats[3] == 1 ? "Rig OK" : "Rig Err"));
    } else {
      statusLabel.setText("OpenGL ES 3.0 · وضع Java · مراجعة #" + current.revision + " · اسحب للتدوير");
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
        box.setScaleX(1.12f);
        box.setScaleY(1.12f);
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
    LinearLayout actions = new LinearLayout(this);
    actions.setOrientation(LinearLayout.HORIZONTAL);
    actions.setPadding(0, 0, 0, dp(10));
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
    panelContent.addView(actions);

    List<CharacterDefinitionModel> all = store.listAll();
    panelContent.addView(txt(String.format("الشخصيات المحفوظة (%d) · قاعدة الهندسة والهيكل مشتركة (بدون تكرار)", all.size()),
        12, 0xff94a3b8));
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
    addSlider("عرض الفك", -1f, 1f, current.jawWidth, new SliderSetter() {
      @Override public void apply(float v) { current.jawWidth = v; }
    });
    addSlider("طول الأنف", -1f, 1f, current.noseLength, new SliderSetter() {
      @Override public void apply(float v) { current.noseLength = v; }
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
    TextView lbl = txt("التعبير الوجهي:", 13, 0xffe2e8f0);
    lbl.setPadding(0, dp(10), 0, dp(6));
    panelContent.addView(lbl);
    LinearLayout row = new LinearLayout(this);
    row.setOrientation(LinearLayout.HORIZONTAL);
    final String[][] presets = {
        {"neutral", "محايد"}, {"smile", "ابتسامة"}, {"angry", "غضب"}, {"blink", "رمش"}, {"jaw_open", "نطق"},
    };
    for (final String[] p : presets) {
      row.addView(chip(p[1], p[0].equals(current.expressionPreset), new View.OnClickListener() {
        @Override public void onClick(View v) {
          current.expressionPreset = p[0];
          applyModel(current, true);
        }
      }));
    }
    panelContent.addView(row);
  }

  private void renderAppearanceTab() {
    addSwatches("لون البشرة (PBR SSS)", SKIN_SWATCHES, current.skinColor, new ColorSetter() {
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
        "SHA-256 RKC: " + digest + "...\nمراجعة: #" + current.revision +
        "\nملاحظة: الأداء على الهاتف المادي (FPS/حرارة) NOT VERIFIED حتى يُؤكَّد على الجهاز.",
        12, 0xff94a3b8));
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

  @Override
  public void onSurfaceCreated(GL10 unused, EGLConfig config) {
    GLES30.glEnable(GLES30.GL_DEPTH_TEST);
    int vs = compile(GLES30.GL_VERTEX_SHADER, VS_PBR);
    int fs = compile(GLES30.GL_FRAGMENT_SHADER, FS_PBR);
    program = GLES30.glCreateProgram();
    GLES30.glAttachShader(program, vs);
    GLES30.glAttachShader(program, fs);
    GLES30.glLinkProgram(program);
    GLES30.glDeleteShader(vs);
    GLES30.glDeleteShader(fs);
    uModelLoc = GLES30.glGetUniformLocation(program, "uModel");
    uViewProjLoc = GLES30.glGetUniformLocation(program, "uViewProj");
    uAlbedoLoc = GLES30.glGetUniformLocation(program, "uAlbedo");
    uRoughLoc = GLES30.glGetUniformLocation(program, "uRoughness");
    uSssLoc = GLES30.glGetUniformLocation(program, "uSubsurface");
    uCamLoc = GLES30.glGetUniformLocation(program, "uCameraPos");
  }

  @Override
  public void onSurfaceChanged(GL10 unused, int w, int h) {
    GLES30.glViewport(0, 0, w, h);
    float ratio = (float) w / Math.max(1f, (float) h);
    Matrix.perspectiveM(projMat, 0, 40f, ratio, 0.1f, 50f);
  }

  private void drawBox(float px, float py, float pz, float sx, float sy, float sz,
                       float rx, float ry, float rz, int argb, float rough, float sss) {
    Matrix.setIdentityM(modelMat, 0);
    Matrix.translateM(modelMat, 0, px, py, pz);
    if (rz != 0f) Matrix.rotateM(modelMat, 0, rz, 0f, 0f, 1f);
    if (ry != 0f) Matrix.rotateM(modelMat, 0, ry, 0f, 1f, 0f);
    if (rx != 0f) Matrix.rotateM(modelMat, 0, rx, 1f, 0f, 0f);
    Matrix.scaleM(modelMat, 0, sx, sy, sz);
    drawMat(modelMat, argb, rough, sss);
  }

  private void drawLimb(float pivotX, float pivotY, float pivotZ,
                        float rotX, float rotZ, float len, float thick, int argb, float rough, float sss) {
    Matrix.setIdentityM(tmpMat, 0);
    Matrix.translateM(tmpMat, 0, pivotX, pivotY, pivotZ);
    Matrix.rotateM(tmpMat, 0, rotZ, 0f, 0f, 1f);
    Matrix.rotateM(tmpMat, 0, rotX, 1f, 0f, 0f);
    Matrix.translateM(tmpMat, 0, 0f, -len * 0.5f, 0f);
    Matrix.scaleM(tmpMat, 0, thick, len, thick);
    drawMat(tmpMat, argb, rough, sss);
  }

  private void drawMat(float[] mat, int argb, float rough, float sss) {
    GLES30.glUniformMatrix4fv(uModelLoc, 1, false, mat, 0);
    GLES30.glUniform3f(uAlbedoLoc, Color.red(argb) / 255f, Color.green(argb) / 255f, Color.blue(argb) / 255f);
    GLES30.glUniform1f(uRoughLoc, rough);
    GLES30.glUniform1f(uSssLoc, sss);
    GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 36);
  }

  @Override
  public void onDrawFrame(GL10 unused) {
    CharacterDefinitionModel d = renderDef;
    if (d == null) return;
    GLES30.glClearColor(0.05f, 0.08f, 0.16f, 1.0f);
    GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT | GLES30.GL_DEPTH_BUFFER_BIT);

    float radYaw = (float) Math.toRadians(yawDeg);
    float radPitch = (float) Math.toRadians(pitchDeg);
    float camY = 0.96f * d.heightScale + (float) Math.sin(radPitch) * zoomDist;
    float horiz = (float) Math.cos(radPitch) * zoomDist;
    float camX = (float) Math.sin(radYaw) * horiz;
    float camZ = (float) Math.cos(radYaw) * horiz;
    Matrix.setLookAtM(viewMat, 0, camX, camY, camZ, 0f, 0.92f * d.heightScale, 0f, 0f, 1f, 0f);
    Matrix.multiplyMM(vpMat, 0, projMat, 0, viewMat, 0);

    GLES30.glUseProgram(program);
    GLES30.glUniformMatrix4fv(uViewProjLoc, 1, false, vpMat, 0);
    GLES30.glUniform3f(uCamLoc, camX, camY, camZ);

    int stride = 6 * 4;
    boxBuf.position(0);
    GLES30.glEnableVertexAttribArray(0);
    GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, stride, boxBuf);
    boxBuf.position(3);
    GLES30.glEnableVertexAttribArray(1);
    GLES30.glVertexAttribPointer(1, 3, GLES30.GL_FLOAT, false, stride, boxBuf);

    // Ground platform & subtle cross lines
    drawBox(0f, -0.025f, 0f, 2.2f, 0.05f, 2.2f, 0f, 0f, 0f, 0xff162033, 0.85f, 0f);
    drawBox(0f, 0.002f, 0f, 2.0f, 0.004f, 0.02f, 0f, 0f, 0f, 0xff294263, 0.9f, 0f);
    drawBox(0f, 0.002f, 0f, 0.02f, 0.004f, 2.0f, 0f, 0f, 0f, 0xff294263, 0.9f, 0f);

    float t = ((System.currentTimeMillis() - startMs) * 0.001f) * d.animSpeed;
    float bobY = 0f, lLeg = 0f, rLeg = 0f, lArm = 0f, rArm = 0f, rArmZ = 5f, headYaw = 0f;
    if ("walk".equals(d.clipName)) {
      float s = (float) Math.sin(t * 4.5f);
      bobY = Math.abs(s) * 0.025f;
      lLeg = s * 28f; rLeg = -s * 28f;
      lArm = -s * 24f; rArm = s * 24f;
    } else if ("run".equals(d.clipName)) {
      float s = (float) Math.sin(t * 8.2f);
      bobY = Math.abs(s) * 0.055f;
      lLeg = s * 48f; rLeg = -s * 48f;
      lArm = -s * 44f; rArm = s * 44f;
    } else if ("wave".equals(d.clipName)) {
      bobY = (float) Math.sin(t * 2.2f) * 0.012f;
      rArm = -140f;
      rArmZ = 22f + (float) Math.sin(t * 7.5f) * 18f;
      headYaw = 10f;
    } else {
      bobY = (float) Math.sin(t * 2.0f) * 0.012f;
      lArm = (float) Math.sin(t * 1.5f) * 2.5f;
      rArm = -(float) Math.sin(t * 1.5f) * 2.5f;
    }

    float h = d.heightScale;
    float sh = d.shoulderScale;
    float ll = d.limbLengthScale;
    float ts = d.torsoScale;
    float legLen = 0.80f * h * ll;
    float hipY = legLen + bobY;
    float torsoH = 0.48f * h * ts;
    float chestY = hipY + torsoH * 0.54f;
    float shoulderY = hipY + torsoH * 0.95f;
    float headCenterY = shoulderY + 0.19f * h * d.headScale;

    // Legs & Shoes (grounded)
    drawLimb(-0.10f * sh, hipY, 0f, lLeg, 0f, legLen - 0.06f, 0.12f * d.waistScale, d.bottomColor, 0.82f, 0f);
    drawLimb( 0.10f * sh, hipY, 0f, rLeg, 0f, legLen - 0.06f, 0.12f * d.waistScale, d.bottomColor, 0.82f, 0f);
    drawBox(-0.10f * sh, 0.045f + bobY * 0.3f, 0.045f, 0.11f, 0.09f, 0.21f, 0f, 0f, 0f, d.shoesColor, 0.50f, 0f);
    drawBox( 0.10f * sh, 0.045f + bobY * 0.3f, 0.045f, 0.11f, 0.09f, 0.21f, 0f, 0f, 0f, d.shoesColor, 0.50f, 0f);

    // Pelvis & Modular Torso Top
    float topPad = "armor".equals(d.topStyle) ? 0.055f : ("jacket".equals(d.topStyle) ? 0.030f : 0.008f);
    drawBox(0f, hipY + 0.03f, 0f, 0.30f * d.waistScale, 0.15f * h, 0.18f * d.waistScale, 0f, 0f, 0f, d.bottomColor, 0.82f, 0f);
    drawBox(0f, chestY, 0f, 0.36f * sh + topPad, torsoH, 0.20f + topPad, 0f, 0f, 0f, d.topColor,
        "armor".equals(d.topStyle) ? 0.35f : 0.72f, 0f);
    if ("jacket".equals(d.topStyle) || "armor".equals(d.topStyle)) {
      drawBox(0f, chestY + 0.03f, 0.10f + topPad * 0.5f, 0.08f, torsoH * 0.82f, 0.02f, 0f, 0f, 0f, 0xffe2e8f0, 0.6f, 0f);
    }

    // Arms & Hands
    float armLen = 0.52f * h * ll;
    float armX = 0.24f * sh + topPad * 0.5f;
    boolean longSleeve = !"tee".equals(d.topStyle);
    drawLimb(-armX, shoulderY, 0f, lArm, -5f, armLen * 0.55f, 0.095f + topPad * 0.3f,
        longSleeve ? d.topColor : d.skinColor, longSleeve ? 0.72f : 0.48f, longSleeve ? 0f : 0.55f);
    drawLimb( armX, shoulderY, 0f, rArm, rArmZ, armLen * 0.55f, 0.095f + topPad * 0.3f,
        longSleeve ? d.topColor : d.skinColor, longSleeve ? 0.72f : 0.48f, longSleeve ? 0f : 0.55f);
    drawLimb(-armX, shoulderY - armLen * 0.46f, 0f, lArm * 0.65f, -5f, armLen * 0.42f, 0.075f,
        d.skinColor, 0.48f, 0.60f);
    drawLimb( armX, shoulderY - armLen * 0.46f, 0f, rArm * 0.65f, rArmZ, armLen * 0.42f, 0.075f,
        d.skinColor, 0.48f, 0.60f);

    // Neck & Parametric Head (with facial morphs + expression)
    float hs = d.headScale;
    drawBox(0f, shoulderY + 0.05f * h, 0f, 0.10f * hs, 0.10f * h, 0.10f * hs, 0f, 0f, 0f, d.skinColor, 0.48f, 0.65f);
    float jawW = 0.19f * hs * (1f + d.jawWidth * 0.18f);
    float cheekW = 0.21f * hs * (1f + d.cheekFullness * 0.16f);
    drawBox(0f, headCenterY, 0f, cheekW, 0.24f * hs, 0.20f * hs, 0f, headYaw, 0f, d.skinColor, 0.46f, 0.72f);
    drawBox(0f, headCenterY - 0.07f * hs, 0.01f, jawW, 0.09f * hs, 0.18f * hs, 0f, headYaw, 0f, d.skinColor, 0.46f, 0.72f);

    // Facial features
    float faceZ = 0.105f * hs;
    float eyeX = 0.044f * hs * (1f + d.eyeSpacing * 0.22f);
    float eyeH = "blink".equals(d.expressionPreset) ? 0.006f : 0.022f * hs;
    drawBox(-eyeX, headCenterY + 0.028f * hs, faceZ, 0.030f * hs, eyeH, 0.015f, 0f, headYaw, 0f, 0xff1e293b, 0.10f, 0.1f);
    drawBox( eyeX, headCenterY + 0.028f * hs, faceZ, 0.030f * hs, eyeH, 0.015f, 0f, headYaw, 0f, 0xff1e293b, 0.10f, 0.1f);
    float browTilt = "angry".equals(d.expressionPreset) ? 18f : ("smile".equals(d.expressionPreset) ? -6f : 0f);
    drawBox(-eyeX, headCenterY + 0.056f * hs, faceZ, 0.038f * hs, 0.011f, 0.015f, 0f, headYaw, -browTilt, d.hairColor, 0.45f, 0f);
    drawBox( eyeX, headCenterY + 0.056f * hs, faceZ, 0.038f * hs, 0.011f, 0.015f, 0f, headYaw,  browTilt, d.hairColor, 0.45f, 0f);

    // Nose
    drawBox(0f, headCenterY - 0.005f * hs, faceZ + (0.016f + d.noseLength * 0.012f) * hs,
        0.024f * hs, 0.048f * hs, (0.032f + d.noseLength * 0.016f) * hs, 0f, headYaw, 0f, d.skinColor, 0.45f, 0.72f);

    // Mouth / expression
    float mouthW = "smile".equals(d.expressionPreset) ? 0.078f * hs : 0.055f * hs;
    float mouthH = ("jaw_open".equals(d.expressionPreset) ? 0.042f : 0.014f + Math.max(0f, d.lipFullness) * 0.012f) * hs;
    int mouthCol = "jaw_open".equals(d.expressionPreset) ? 0xff451a1a : 0xff9f4e45;
    drawBox(0f, headCenterY - 0.055f * hs, faceZ + 0.004f, mouthW, mouthH, 0.015f, 0f, headYaw, 0f, mouthCol, 0.40f, 0.35f);

    // Hair Cards styles
    drawBox(0f, headCenterY + 0.118f * hs, -0.010f, 0.228f * hs, 0.068f * hs, 0.225f * hs, 0f, headYaw, 0f, d.hairColor, 0.38f, 0.12f);
    if ("medium".equals(d.hairStyle)) {
      drawBox(0f, headCenterY + 0.02f * hs, -0.095f * hs, 0.235f * hs, 0.20f * hs, 0.065f * hs, 0f, headYaw, 0f, d.hairColor, 0.38f, 0.12f);
    } else if ("cap".equals(d.hairStyle)) {
      drawBox(0f, headCenterY + 0.125f * hs, 0.09f * hs, 0.22f * hs, 0.025f * hs, 0.12f * hs, 0f, headYaw, 0f, d.topColor, 0.65f, 0f);
    }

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
      saveCurrent(false); // Safe auto-save on background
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
