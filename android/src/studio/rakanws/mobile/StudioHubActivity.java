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
    root.setBackgroundColor(0xff111214);
    int padding = dp(16);
    root.setPadding(padding, padding, padding, padding);

    TextView title = text("RAKAN WS — الاستوديوهات", 22, 0xffff8045);
    title.setTypeface(Typeface.DEFAULT_BOLD);
    root.addView(title);
    root.addView(text("سبعة استوديوهات أصلية · rakan.film", 13, 0xffa6a4ac));

    ScrollView scroll = new ScrollView(this);
    LinearLayout list = new LinearLayout(this);
    list.setOrientation(LinearLayout.VERTICAL);
    scroll.addView(list);
    root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
    TextView updates = text("التحديثات", 15, 0xffff8045);
    updates.setPadding(padding, dp(8), padding, dp(8));
    updates.setOnClickListener(v -> startActivity(new Intent(this, UpdateActivity.class)));
    root.addView(updates);

    try {
      JSONArray studios = StudioCatalog.studios(this);
      for (int i = 0; i < studios.length(); i++) {
        JSONObject studio = studios.getJSONObject(i);
        final String id = studio.getString("id");
        String stage = studio.getString("stage");
        TextView button =
          text(studio.getString("name") + "\n" + FilmModel.stages.get(stage), 17, 0xfff3f1ee);
        button.setPadding(dp(14), dp(14), dp(14), dp(14));
        button.setBackgroundColor(0xff1b1c20);
        button.setOnClickListener(
          v -> {
            Intent intent = new Intent(this, StudioActivity.class);
            intent.putExtra(StudioCatalog.EXTRA_STUDIO_ID, id);
            startActivity(intent);
          }
        );
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.bottomMargin = dp(10);
        list.addView(button, params);
      }
    } catch (Exception error) {
      root.removeAllViews();
      root.addView(text("تعذّر فتح الاستوديوهات: " + error.getMessage(), 16, 0xfff3f1ee));
    }
    setContentView(root);
    checkForUpdates();
  }

  void checkForUpdates() {
    UpdateManager.checkForUpdates(
      this,
      (info, error) -> {
        if (isDestroyed() || isFinishing() || info == null || !info.isNewer(this)) return;
        new AlertDialog.Builder(this)
          .setTitle("تحديث Rakan WS متاح")
          .setMessage("الإصدار " + info.versionName + " متاح. يمكنك مراجعته وتثبيته من شاشة التحديثات.")
          .setPositiveButton(
            "التحديثات",
            (dialog, which) -> startActivity(new Intent(this, UpdateActivity.class)))
          .setNegativeButton("لاحقًا", null)
          .setCancelable(true)
          .show();
      });
  }
}
