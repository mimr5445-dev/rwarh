package studio.rakanws.mobile;

import android.content.ContentProvider;
import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.File;
import java.io.FileNotFoundException;
import java.util.List;

/** Small dependency-free FileProvider equivalent for the install fallback. */
public final class UpdateFileProvider extends ContentProvider {

  static final String AUTHORITY = "studio.rakanws.mobile.update.fileprovider";

  static Uri getUriForFile(Context context, File file) {
    return new Uri.Builder()
      .scheme(ContentResolver.SCHEME_CONTENT)
      .authority(AUTHORITY)
      .appendPath("update")
      .appendPath(file.getName())
      .build();
  }

  @Override
  public boolean onCreate() {
    return true;
  }

  @Override
  public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
    if (!"r".equals(mode)) throw new FileNotFoundException("Read-only update files");
    List<String> parts = uri.getPathSegments();
    if (parts.size() != 2 || !"update".equals(parts.get(0)) || getContext() == null)
      throw new FileNotFoundException("Invalid update URI");
    try {
      File root = getContext().getCacheDir().getCanonicalFile();
      File file = new File(root, parts.get(1)).getCanonicalFile();
      if (!root.equals(file.getParentFile()) || !file.isFile())
        throw new FileNotFoundException("Update file not found");
      return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    } catch (java.io.IOException e) {
      throw new FileNotFoundException(e.getMessage());
    }
  }

  @Override
  public String getType(Uri uri) {
    String last = uri.getLastPathSegment();
    if (last != null && last.endsWith(".apk")) {
      return "application/vnd.android.package-archive";
    }
    if (last != null && last.endsWith(".glb")) {
      return "model/gltf-binary";
    }
    if (last != null && last.endsWith(".mp4")) {
      return "video/mp4";
    }
    return "application/octet-stream";
  }

  @Override
  public Cursor query(Uri uri, String[] projection, String selection, String[] args, String order) {
    return null;
  }

  @Override
  public Uri insert(Uri uri, android.content.ContentValues values) {
    return null;
  }

  @Override
  public int delete(Uri uri, String selection, String[] args) {
    return 0;
  }

  @Override
  public int update(Uri uri, android.content.ContentValues values, String selection, String[] args) {
    return 0;
  }
}
