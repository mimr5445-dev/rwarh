package studio.rakanws.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;

/** Launcher for the seven native studio presets. */
public final class StudioHubActivity extends Activity {
  private TextView updateStatus;
  private boolean updateCheckRunning;

  int dp(float n) {
    return Math.round(n * getResources().getDisplayMetrics().density);
  }

  TextView text(String value, float size, int color) {
    TextView view = new TextView(this);
    view.setText(value);
    view.setTextSize(size);
    view.setTextColor(color);
    view.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
    return view;
  }

  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    root.setBackgroundColor(0xff0a0f1e);
    int padding = dp(16);
    root.setPadding(padding, padding, padding, padding);

    TextView title = text("RAKAN WS · Native 3D Engine", 22, 0xfff5c542);
    title.setTypeface(Typeface.DEFAULT_BOLD);
    root.addView(title);
    root.addView(text("واجهة جديدة · محرك 3D أصلي · سبعة استوديوهات", 13, 0xff38bdf8));
    try {
      String version = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
      root.addView(text("الإصدار المثبّت: v" + version + " (Native UI)", 13, 0xffcbd5e1));
    } catch (android.content.pm.PackageManager.NameNotFoundException ignored) {
      root.addView(text("تعذّرت قراءة رقم الإصدار", 13, 0xffcbd5e1));
    }

    ScrollView scroll = new ScrollView(this);
    LinearLayout list = new LinearLayout(this);
    list.setOrientation(LinearLayout.VERTICAL);
    scroll.addView(list);
    LinearLayout.LayoutParams scrollParams = new LinearLayout.LayoutParams(-1, 0, 1);
    scrollParams.topMargin = dp(12);
    root.addView(scroll, scrollParams);

    try {
      // Prominent 3D Engine launch button
      TextView engineBtn = text("▶  افتح محرك 3D الأصلي (OpenGL ES 3.0)", 16, 0xff0a0f1e);
      engineBtn.setTypeface(Typeface.DEFAULT_BOLD);
      engineBtn.setGravity(Gravity.CENTER);
      engineBtn.setPadding(dp(16), dp(16), dp(16), dp(16));
      engineBtn.setBackgroundColor(0xfff5c542);
      engineBtn.setOnClickListener(v -> startActivity(new Intent(this, NativeViewportActivity.class)));
      LinearLayout.LayoutParams engParams = new LinearLayout.LayoutParams(-1, -2);
      engParams.bottomMargin = dp(10);
      list.addView(engineBtn, engParams);

      // Character Engine 20 Editor & Library launch button
      TextView charBtn = text("👤  محرر الشخصيات 3D ومكتبتها (Hybrid Realistic)", 15, 0xfff8fafc);
      charBtn.setTypeface(Typeface.DEFAULT_BOLD);
      charBtn.setGravity(Gravity.CENTER);
      charBtn.setPadding(dp(14), dp(14), dp(14), dp(14));
      charBtn.setBackgroundColor(0xff1d4ed8);
      charBtn.setOnClickListener(v -> startActivity(new Intent(this, CharacterEditorActivity.class)));
      LinearLayout.LayoutParams charParams = new LinearLayout.LayoutParams(-1, -2);
      charParams.bottomMargin = dp(8);
      list.addView(charBtn, charParams);

      // Multi-Character 3D Studio Scene linking saved characters into all 7 studios
      TextView sceneBtn = text("🎬  مشهد الاستوديوهات السبعة 3D (بشخصياتك المحفوظة)", 14, 0xfff8fafc);
      sceneBtn.setTypeface(Typeface.DEFAULT_BOLD);
      sceneBtn.setGravity(Gravity.CENTER);
      sceneBtn.setPadding(dp(14), dp(13), dp(14), dp(13));
      sceneBtn.setBackgroundColor(0xff0f766e);
      sceneBtn.setOnClickListener(v -> startActivity(new Intent(this, StudioSceneActivity.class)));
      LinearLayout.LayoutParams sceneParams = new LinearLayout.LayoutParams(-1, -2);
      sceneParams.bottomMargin = dp(12);
      list.addView(sceneBtn, sceneParams);

      addUpdatesSection(list);
      JSONArray studios = StudioCatalog.studios(this);
      for (int i = 0; i < studios.length(); i++) {
        JSONObject studio = studios.getJSONObject(i);
        final String id = studio.getString("id");
        String stage = studio.getString("stage");
        String badge = String.format("0%d  ·  ", i + 1);
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.HORIZONTAL);
        card.setGravity(Gravity.CENTER_VERTICAL);
        card.setBackgroundColor(0xff141d33);
        TextView button =
          text(badge + studio.getString("name") + "\n" + FilmModel.stages.get(stage), 15, 0xfff8fafc);
        button.setPadding(dp(14), dp(12), dp(10), dp(12));
        button.setOnClickListener(
          v -> {
            Intent intent = new Intent(this, StudioActivity.class);
            intent.putExtra(StudioCatalog.EXTRA_STUDIO_ID, id);
            startActivity(intent);
          }
        );
        card.addView(button, new LinearLayout.LayoutParams(0, -2, 1));
        TextView btn3d = text("3D", 13, 0xff0a0f1e);
        btn3d.setTypeface(Typeface.DEFAULT_BOLD);
        btn3d.setGravity(Gravity.CENTER);
        btn3d.setBackgroundColor(0xfff5c542);
        btn3d.setPadding(dp(12), dp(12), dp(12), dp(12));
        btn3d.setOnClickListener(
          v -> {
            Intent intent = new Intent(this, StudioSceneActivity.class);
            intent.putExtra(StudioCatalog.EXTRA_STUDIO_ID, id);
            startActivity(intent);
          }
        );
        LinearLayout.LayoutParams b3dLp = new LinearLayout.LayoutParams(-2, -2);
        b3dLp.setMarginEnd(dp(8));
        card.addView(btn3d, b3dLp);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.bottomMargin = dp(10);
        list.addView(card, params);
      }
    } catch (Exception error) {
      root.removeAllViews();
      root.addView(text("تعذّر فتح الاستوديوهات: " + error.getMessage(), 16, 0xfff3f1ee));
    }
    setContentView(root);
    checkForUpdates(true);
  }

  void addUpdatesSection(LinearLayout parent) {
    LinearLayout section = new LinearLayout(this);
    section.setOrientation(LinearLayout.VERTICAL);
    section.setBackgroundColor(0xff162447);
    int padding = dp(12);
    section.setPadding(padding, padding, padding, padding);
    LinearLayout.LayoutParams sectionParams = new LinearLayout.LayoutParams(-1, -2);
    sectionParams.bottomMargin = dp(12);
    parent.addView(section, sectionParams);

    section.addView(text("مركز التحديثات (محدّث)", 18, 0xff38bdf8));
    updateStatus = text("جارٍ فحص التحديثات…", 14, 0xfff8fafc);
    LinearLayout.LayoutParams statusParams = new LinearLayout.LayoutParams(-1, -2);
    statusParams.bottomMargin = dp(8);
    section.addView(updateStatus, statusParams);

    TextView check = text("↻  التحقق من التحديثات الآن", 15, 0xfff5c542);
    check.setPadding(0, dp(6), 0, dp(6));
    check.setOnClickListener(v -> checkForUpdates(false));
    section.addView(check);

    TextView install = text("⬇  فتح تنزيل وتثبيت التحديث", 15, 0xfff8fafc);
    install.setPadding(0, dp(6), 0, dp(6));
    install.setOnClickListener(v -> startActivity(new Intent(this, UpdateActivity.class)));
    section.addView(install);
  }

  void checkForUpdates(boolean showDialog) {
    if (updateCheckRunning) return;
    updateCheckRunning = true;
    if (updateStatus != null) updateStatus.setText("جارٍ فحص التحديثات…");
    UpdateManager.checkForUpdates(
      this,
      (info, error) -> {
        updateCheckRunning = false;
        if (isDestroyed() || isFinishing()) return;
        if (error != null) {
          if (updateStatus != null) updateStatus.setText(error);
          return;
        }
        if (info == null) {
          if (updateStatus != null) updateStatus.setText("لم ترد بيانات تحديث");
          return;
        }
        boolean newer = info.isNewer(this);
        if (updateStatus != null) {
          updateStatus.setText(
            newer
              ? "متاح الإصدار " + info.versionName + " (" + info.versionCode + ")"
              : "التطبيق على أحدث إصدار");
        }
        if (showDialog && newer) {
          new AlertDialog.Builder(this)
            .setTitle("تحديث Rakan WS متاح")
            .setMessage("الإصدار " + info.versionName + " متاح. يمكنك مراجعته وتثبيته من شاشة التحديثات.")
            .setPositiveButton(
              "التحديثات",
              (dialog, which) -> startActivity(new Intent(this, UpdateActivity.class)))
            .setNegativeButton("لاحقًا", null)
            .setCancelable(true)
            .show();
        }
      });
  }
}
