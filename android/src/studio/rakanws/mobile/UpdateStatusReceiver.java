package studio.rakanws.mobile;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.widget.Toast;

/** Receives PackageInstaller status and opens Android's confirmation intent when supplied. */
public final class UpdateStatusReceiver extends BroadcastReceiver {

  @Override
  public void onReceive(Context context, Intent intent) {
    int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
    if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
      Intent confirmation = intent.getParcelableExtra(Intent.EXTRA_INTENT);
      if (confirmation != null) {
        confirmation.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
          context.startActivity(confirmation);
        } catch (Exception ignored) {}
      }
    }
    String message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
    Toast.makeText(
        context,
        status == PackageInstaller.STATUS_SUCCESS
          ? "اكتمل تحديث Rakan WS"
          : message == null ? "حالة التثبيت: " + status : message,
        Toast.LENGTH_LONG)
      .show();
  }
}
