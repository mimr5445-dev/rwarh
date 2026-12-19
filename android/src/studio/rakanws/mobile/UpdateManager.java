package studio.rakanws.mobile;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Properties;
import org.json.JSONObject;

/** HTTPS update manifest, verified delta/full APK download, and PackageInstaller handoff. */
final class UpdateManager {

  interface CheckCallback {
    void onResult(UpdateInfo info, String error);
  }

  interface InstallCallback {
    void onStatus(String status);

    void onError(String error);

    // Handoff is not installation success; allow another attempt if the user cancels.
    void onHandoff(String status);
  }

  static final class UpdateInfo {
    final JSONObject manifest;
    final long versionCode;
    final String versionName;
    final String tag;
    final JSONObject apk;
    final JSONObject patch;

    UpdateInfo(JSONObject manifest) throws Exception {
      if (manifest.getInt("schema") != 1) throw new Exception("Schema update غير مدعوم");
      versionCode = manifest.getLong("versionCode");
      versionName = manifest.getString("versionName");
      tag = manifest.getString("tag");
      if (versionCode <= 0 || versionName.isEmpty() || tag.isEmpty())
        throw new Exception("بيانات الإصدار غير مكتملة");
      apk = manifest.getJSONObject("apk");
      validateAsset(apk, false);
      patch = manifest.optJSONObject("patch");
      if (patch != null) {
        validateAsset(patch, true);
        if (
          !isSha256(patch.getString("baseSha256")) ||
            patch.getLong("fromVersionCode") <= 0 ||
            patch.getString("fromVersionName").isEmpty()
        ) throw new Exception("بيانات Patch غير صالحة");
      }
      this.manifest = manifest;
    }

    boolean isNewer(Context context) {
      return versionCode > currentVersionCode(context);
    }
  }

  private static final long MAX_MANIFEST = 1024L * 1024L;
  private static final long MAX_PATCH = 32L * 1024L * 1024L;
  private static final String DEFAULT_MANIFEST =
    "https://github.com/mimr5445-dev/rws2/releases/latest/download/update.json";
  private static final String APK_MIME = "application/vnd.android.package-archive";

  private UpdateManager() {}

  static void checkForUpdates(Context context, CheckCallback callback) {
    Context app = context.getApplicationContext();
    new Thread(
        () -> {
          try {
            File file = File.createTempFile("rakan-manifest-", ".json", app.getCacheDir());
            try {
              download(updateUrl(app), file, null, -1, MAX_MANIFEST);
              UpdateInfo info =
                new UpdateInfo(
                  new JSONObject(new String(read(file, MAX_MANIFEST), "UTF-8")));
              post(() -> callback.onResult(info, null));
            } finally {
              file.delete();
            }
          } catch (Exception e) {
            post(() -> callback.onResult(null, message(e)));
          }
        },
        "rakan-update-check")
      .start();
  }

  static void installUpdate(Context context, UpdateInfo info, InstallCallback callback) {
    Context app = context.getApplicationContext();
    new Thread(
        () -> {
          try {
            if (!info.isNewer(app)) throw new Exception("التطبيق محدث بالفعل");
            byte[] installedBytes = null;
            String installedHash = null;
            File installedFile = installedApk(app);
            if (installedFile != null) {
              try {
                installedBytes = read(installedFile, DeltaPatch.MAX_APK_SIZE);
                installedHash = DeltaPatch.sha256(installedBytes);
              } catch (Exception ignored) {}
            }
            if (
              info.patch != null &&
                installedBytes != null &&
                installedHash.equalsIgnoreCase(info.patch.getString("baseSha256"))
            ) {
              File patched = null;
              try {
                postStatus(callback, "جارٍ تنزيل Patch والتحقق منه…");
                File patchFile =
                  downloadToCache(
                    app,
                    info.patch.getString("url"),
                    info.patch.getString("sha256"),
                    info.patch.getLong("size"),
                    MAX_PATCH);
                try {
                  byte[] patchBytes = read(patchFile, MAX_PATCH);
                  byte[] updated = DeltaPatch.apply(installedBytes, patchBytes);
                  verifyBytes(updated, info.apk);
                  patched = writeCache(app, updated, "rakan-patched-");
                  verifyApk(app, patched, info);
                  installApk(app, patched, callback);
                  return;
                } finally {
                  patchFile.delete();
                }
              } catch (Exception patchError) {
                if (patched != null) patched.delete();
                postStatus(callback, "تعذّر Patch؛ جارٍ تنزيل النسخة الكاملة…");
              }
            }
            postStatus(callback, "جارٍ تنزيل النسخة الكاملة والتحقق منها…");
            File full =
              downloadToCache(
                app,
                info.apk.getString("url"),
                info.apk.getString("sha256"),
                info.apk.getLong("size"),
                DeltaPatch.MAX_APK_SIZE);
            try {
              verifyApk(app, full, info);
              installApk(app, full, callback);
            } catch (Exception e) {
              full.delete();
              throw e;
            }
            // Keep the verified APK in cache for the external installer fallback.
          } catch (Exception e) {
            postError(callback, message(e));
          }
        },
        "rakan-update-install")
      .start();
  }

  private static String updateUrl(Context context) throws Exception {
    Properties properties = new Properties();
    try (InputStream in = context.getAssets().open("update.properties")) {
      properties.load(in);
    } catch (Exception ignored) {}
    String url = properties.getProperty("UPDATE_JSON_URL", DEFAULT_MANIFEST);
    if (!url.startsWith("https://")) throw new Exception("رابط التحديث يجب أن يكون HTTPS");
    return url;
  }

  private static void validateAsset(JSONObject asset, boolean patch) throws Exception {
    String name = asset.getString("name");
    String url = asset.getString("url");
    if (
      name.isEmpty() || name.contains("/") || name.contains("\\") ||
        !url.startsWith("https://") || !isSha256(asset.getString("sha256"))
    ) throw new Exception("بيانات ملف التحديث غير صالحة");
    long size = asset.getLong("size");
    if (size <= 0 || size > DeltaPatch.MAX_APK_SIZE)
      throw new Exception("حجم ملف التحديث غير صالح");
    if (patch && asset.getLong("fromVersionCode") <= 0)
      throw new Exception("إصدار Patch القديم غير صالح");
  }

  private static boolean isSha256(String value) {
    return value != null && value.matches("[0-9a-fA-F]{64}");
  }

  private static long currentVersionCode(Context context) {
    try {
      PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
      return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    } catch (Exception e) {
      return 0;
    }
  }

  private static File installedApk(Context context) {
    try {
      ApplicationInfo info =
        context.getPackageManager().getApplicationInfo(context.getPackageName(), 0);
      File file = new File(info.sourceDir);
      return file.isFile() && file.canRead() ? file : null;
    } catch (Exception e) {
      return null;
    }
  }

  private static File downloadToCache(
    Context context, String url, String expectedSha, long expectedSize, long maxBytes)
    throws Exception {
    File file = File.createTempFile("rakan-download-", ".apk", context.getCacheDir());
    try {
      download(url, file, expectedSha, expectedSize, maxBytes);
      return file;
    } catch (Exception e) {
      file.delete();
      throw e;
    }
  }

  /** Follows only HTTPS redirects and verifies size and SHA-256 while streaming. */
  private static void download(
    String url, File destination, String expectedSha, long expectedSize, long maxBytes)
    throws Exception {
    URL current = new URL(url);
    for (int redirects = 0; redirects <= 5; redirects++) {
      if (!"https".equalsIgnoreCase(current.getProtocol()))
        throw new Exception("تم رفض رابط غير آمن");
      HttpURLConnection connection = (HttpURLConnection) current.openConnection();
      try {
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setInstanceFollowRedirects(false);
        connection.setRequestProperty("User-Agent", "RakanWS-Updater/1");
        int status = connection.getResponseCode();
        if (status >= 300 && status < 400) {
          String location = connection.getHeaderField("Location");
          if (location == null) throw new Exception("Redirect بلا destination");
          current = new URL(current, location);
          continue;
        }
        if (status != 200) throw new Exception("فشل تنزيل التحديث: HTTP " + status);
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        long count = 0;
        try (
          InputStream in = connection.getInputStream();
          OutputStream out = new FileOutputStream(destination)
        ) {
          byte[] buffer = new byte[16384];
          for (int n; (n = in.read(buffer)) != -1; ) {
            count += n;
            if (count > maxBytes || (expectedSize > 0 && count > expectedSize))
              throw new Exception("الملف المحمّل أكبر من المتوقع");
            out.write(buffer, 0, n);
            digest.update(buffer, 0, n);
          }
        }
        if (expectedSize > 0 && count != expectedSize)
          throw new Exception("حجم الملف المحمّل غير مطابق");
        String actual = hex(digest.digest());
        if (expectedSha != null && !expectedSha.equalsIgnoreCase(actual))
          throw new Exception("بصمة الملف المحمّل غير مطابقة");
        return;
      } finally {
        connection.disconnect();
      }
    }
    throw new Exception("عدد Redirects كبير جدًا");
  }

  private static void verifyBytes(byte[] data, JSONObject asset) throws Exception {
    if (data.length != asset.getLong("size") ||
      !DeltaPatch.sha256(data).equalsIgnoreCase(asset.getString("sha256")))
      throw new Exception("APK الناتج لا يطابق manifest");
  }

  /** Checks archive package/version and compares its signer with the installed app signer. */
  private static void verifyApk(Context context, File apk, UpdateInfo info) throws Exception {
    if (apk.length() != info.apk.getLong("size") ||
      !sha256(apk).equalsIgnoreCase(info.apk.getString("sha256")))
      throw new Exception("بصمة APK غير مطابقة");
    PackageManager pm = context.getPackageManager();
    int flags =
      Build.VERSION.SDK_INT >= 28
        ? PackageManager.GET_SIGNING_CERTIFICATES
        : PackageManager.GET_SIGNATURES;
    PackageInfo archive = pm.getPackageArchiveInfo(apk.getAbsolutePath(), flags);
    if (archive == null) throw new Exception("Android rejected the APK archive");
    if (!context.getPackageName().equals(archive.packageName))
      throw new Exception("اسم الحزمة غير مطابق");
    long archiveVersion = Build.VERSION.SDK_INT >= 28 ? archive.getLongVersionCode() : archive.versionCode;
    if (archiveVersion != info.versionCode) throw new Exception("versionCode غير مطابق");
    PackageInfo installed = pm.getPackageInfo(context.getPackageName(), flags);
    if (!signerDigests(archive).equals(signerDigests(installed)))
      throw new Exception("شهادة توقيع APK مختلفة عن التطبيق المثبت");
  }

  private static List<String> signerDigests(PackageInfo info) throws Exception {
    Signature[] signatures = null;
    if (Build.VERSION.SDK_INT >= 28 && info.signingInfo != null)
      signatures = info.signingInfo.getApkContentsSigners();
    if (signatures == null) signatures = info.signatures;
    if (signatures == null || signatures.length == 0)
      throw new Exception("شهادة التوقيع غير موجودة");
    List<String> result = new ArrayList<>();
    for (Signature signature : signatures)
      result.add(hex(MessageDigest.getInstance("SHA-256").digest(signature.toByteArray())));
    Collections.sort(result);
    return result;
  }

  private static void installApk(Context context, File apk, InstallCallback callback)
    throws Exception {
    try {
      PackageInstaller.Session session = null;
      boolean committed = false;
      try {
        PackageInstaller.SessionParams params =
          new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(context.getPackageName());
        if (Build.VERSION.SDK_INT >= 31)
          params.setRequireUserAction(
            PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
        int sessionId =
          context.getPackageManager().getPackageInstaller().createSession(params);
        session = context.getPackageManager().getPackageInstaller().openSession(sessionId);
        try (
          InputStream in = new FileInputStream(apk);
          OutputStream out = session.openWrite("rakan-update.apk", 0, apk.length())
        ) {
          byte[] buffer = new byte[16384];
          for (int n; (n = in.read(buffer)) != -1; ) out.write(buffer, 0, n);
          session.fsync(out);
        }
        Intent status = new Intent(context, UpdateStatusReceiver.class);
        // PackageInstaller delivers status and confirmation through the fill-in intent.
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE;
        PendingIntent pending =
          PendingIntent.getBroadcast(context, 0, status, flags);
        session.commit(pending.getIntentSender());
        committed = true;
      } finally {
        if (!committed && session != null) {
          try {
            session.abandon();
          } catch (Exception ignored) {}
        }
        if (session != null) session.close();
      }
      postHandoff(callback, "تم إرسال طلب التثبيت؛ أكّد التثبيت. إذا ألغيت، يمكنك المحاولة مجددًا.");
    } catch (Exception installerError) {
      try {
        Uri uri = UpdateFileProvider.getUriForFile(context, apk);
        Intent intent =
          new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, APK_MIME)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        if (intent.resolveActivity(context.getPackageManager()) == null)
          throw new Exception("لا يوجد مثبت ملفات متاح");
        context.startActivity(intent);
        postHandoff(callback, "أكّد التثبيت في نافذة Android. إذا ألغيت، يمكنك المحاولة مجددًا.");
      } catch (Exception fallbackError) {
        throw new Exception(message(installerError) + "؛ " + message(fallbackError));
      }
    }
  }

  private static File writeCache(Context context, byte[] data, String prefix) throws Exception {
    File file = File.createTempFile(prefix, ".apk", context.getCacheDir());
    try (OutputStream out = new FileOutputStream(file)) {
      out.write(data);
    } catch (Exception e) {
      file.delete();
      throw e;
    }
    return file;
  }

  private static byte[] read(File file, long maxBytes) throws Exception {
    if (file.length() > maxBytes) throw new Exception("الملف أكبر من الحد المسموح");
    try (InputStream in = new FileInputStream(file);
      ByteArrayOutputStream out = new ByteArrayOutputStream()) {
      byte[] buffer = new byte[16384];
      long count = 0;
      for (int n; (n = in.read(buffer)) != -1; ) {
        count += n;
        if (count > maxBytes) throw new Exception("الملف أكبر من الحد المسموح");
        out.write(buffer, 0, n);
      }
      return out.toByteArray();
    }
  }

  private static String sha256(File file) throws Exception {
    MessageDigest digest = MessageDigest.getInstance("SHA-256");
    try (InputStream in = new FileInputStream(file)) {
      byte[] buffer = new byte[16384];
      for (int n; (n = in.read(buffer)) != -1; ) digest.update(buffer, 0, n);
    }
    return hex(digest.digest());
  }

  private static String hex(byte[] bytes) {
    StringBuilder out = new StringBuilder(bytes.length * 2);
    for (byte b : bytes) out.append(String.format("%02x", b & 255));
    return out.toString();
  }

  private static String message(Exception error) {
    String message = error.getMessage();
    return message == null || message.isEmpty() ? error.getClass().getSimpleName() : message;
  }

  private static void postStatus(InstallCallback callback, String status) {
    post(() -> callback.onStatus(status));
  }

  private static void postHandoff(InstallCallback callback, String status) {
    post(() -> callback.onHandoff(status));
  }

  private static void postError(InstallCallback callback, String error) {
    post(() -> callback.onError(error));
  }

  private static void post(Runnable runnable) {
    new Handler(Looper.getMainLooper()).post(runnable);
  }
}
