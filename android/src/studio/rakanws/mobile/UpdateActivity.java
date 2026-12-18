package studio.rakanws.mobile;

import android.app.Activity;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Manual update screen; automatic checks only offer this screen, never install silently. */
public final class UpdateActivity extends Activity {

  private UpdateManager.UpdateInfo info;
  private TextView status;
  private Button checkButton;
  private Button installButton;
  private boolean installing;

  private int dp(float value) {
    return Math.round(value * getResources().getDisplayMetrics().density);
  }

  private TextView text(String value, int size, int color) {
    TextView view = new TextView(this);
    view.setText(value);
    view.setTextSize(size);
    view.setTextColor(color);
    view.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
    return view;
  }

  private Button button(String label, boolean accent, Runnable action) {
    Button button = new Button(this);
    button.setText(label);
    button.setOnClickListener(v -> action.run());
    button.setMinHeight(dp(44));
    button.setBackgroundColor(accent ? StudioActivity.ORANGE : StudioActivity.PANEL);
    button.setTextColor(accent ? StudioActivity.BG : StudioActivity.WHITE);
    return button;
  }

  private void add(LinearLayout layout, View view) {
    LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
    params.bottomMargin = dp(10);
    layout.addView(view, params);
  }

  @Override
  public void onCreate(Bundle saved) {
    super.onCreate(saved);
    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    root.setBackgroundColor(StudioActivity.BG);
    root.setPadding(dp(18), dp(18), dp(18), dp(18));
    TextView title = text("التحديثات", 26, StudioActivity.ORANGE);
    title.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
    add(root, title);
    String current = "الإصدار الحالي: ";
    try {
      PackageInfo packageInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
      long versionCode =
        Build.VERSION.SDK_INT >= 28
          ? packageInfo.getLongVersionCode()
          : packageInfo.versionCode;
      current += packageInfo.versionName + " (" + versionCode + ")";
    } catch (Exception ignored) {}
    add(root, text(current, 14, StudioActivity.MUTED));
    status = text("جارٍ فحص التحديثات…", 16, StudioActivity.WHITE);
    add(root, status);
    checkButton = button("فحص التحديثات", false, this::check);
    add(root, checkButton);
    installButton = button("تنزيل وتثبيت", true, this::install);
    installButton.setEnabled(false);
    add(root, installButton);
    add(
      root,
      text(
        "يُتحقق من الحجم والبصمة وشهادة التوقيع قبل التثبيت. إذا تعذر Patch تُحمّل النسخة الكاملة.",
        13,
        StudioActivity.MUTED));
    setContentView(root);
    check();
  }

  private void check() {
    if (installing) return;
    checkButton.setEnabled(false);
    installButton.setEnabled(false);
    status.setText("جارٍ فحص التحديثات…");
    UpdateManager.checkForUpdates(
      this,
      (result, error) -> {
        if (isDestroyed()) return;
        checkButton.setEnabled(true);
        if (error != null) {
          status.setText(error);
          return;
        }
        info = result;
        if (info.isNewer(this)) {
          status.setText("متاح الإصدار " + info.versionName + " (" + info.versionCode + ")");
          installButton.setEnabled(true);
        } else {
          status.setText("التطبيق على أحدث إصدار");
        }
      });
  }

  private void install() {
    if (info == null || installing || !info.isNewer(this)) return;
    installing = true;
    checkButton.setEnabled(false);
    installButton.setEnabled(false);
    status.setText("جارٍ تجهيز التحديث…");
    UpdateManager.installUpdate(
      this,
      info,
      new UpdateManager.InstallCallback() {
        @Override
        public void onStatus(String value) {
          if (!isDestroyed()) status.setText(value);
        }

        @Override
        public void onHandoff(String value) {
          if (isDestroyed()) return;
          installing = false;
          checkButton.setEnabled(true);
          installButton.setEnabled(info != null && info.isNewer(UpdateActivity.this));
          status.setText(value);
        }

        @Override
        public void onError(String error) {
          if (isDestroyed()) return;
          installing = false;
          checkButton.setEnabled(true);
          installButton.setEnabled(true);
          status.setText(error);
        }
      });
  }
}
