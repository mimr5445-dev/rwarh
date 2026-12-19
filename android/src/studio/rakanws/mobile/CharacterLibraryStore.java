package studio.rakanws.mobile;

import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.json.JSONObject;

/**
 * Persistent local Shared Character Library using atomic write (tmp -> fsync -> bak -> rename)
 * and corruption rollback. Zero data loss across app restarts or APK upgrades.
 */
public final class CharacterLibraryStore {
  private final File dir;

  public CharacterLibraryStore(Context context) {
    this.dir = new File(context.getFilesDir(), "characters");
    if (!dir.exists()) {
      //noinspection ResultOfMethodCallIgnored
      dir.mkdirs();
    }
  }

  private File fileFor(String id) {
    String safe = id.replaceAll("[^a-zA-Z0-9_-]", "_");
    return new File(dir, safe + ".rkc.json");
  }

  private File backupFor(String id) {
    String safe = id.replaceAll("[^a-zA-Z0-9_-]", "_");
    return new File(dir, safe + ".rkc.json.bak");
  }

  public List<CharacterDefinitionModel> listAll() {
    List<CharacterDefinitionModel> list = new ArrayList<>();
    File[] files = dir.listFiles();
    if (files != null) {
      for (File f : files) {
        if (!f.isFile() || !f.getName().endsWith(".rkc.json")) continue;
        CharacterDefinitionModel m = readFileSafe(f);
        if (m == null) {
          File bak = new File(f.getParentFile(), f.getName() + ".bak");
          m = readFileSafe(bak);
        }
        if (m != null) list.add(m);
      }
    }
    if (list.isEmpty()) {
      CharacterDefinitionModel starter = createStarter();
      saveAtomic(starter, false);
      list.add(starter);
    }
    Collections.sort(list, new Comparator<CharacterDefinitionModel>() {
      @Override
      public int compare(CharacterDefinitionModel a, CharacterDefinitionModel b) {
        return Long.compare(b.updatedAtMs, a.updatedAtMs);
      }
    });
    return list;
  }

  public CharacterDefinitionModel createStarter() {
    CharacterDefinitionModel d = new CharacterDefinitionModel();
    d.id = "char_rakan_default";
    d.displayName = "بطل راكان";
    d.heightScale = 1.02f;
    d.shoulderScale = 1.06f;
    d.topStyle = "jacket";
    d.topColor = 0xff28466e;
    d.hairStyle = "short";
    d.clipName = "idle";
    return d;
  }

  public CharacterDefinitionModel createNew(String name) {
    CharacterDefinitionModel d = new CharacterDefinitionModel();
    d.id = "char_" + UUID.randomUUID().toString().substring(0, 8);
    d.displayName = (name == null || name.trim().isEmpty()) ? "شخصية جديدة" : name.trim();
    d.revision = 1;
    d.updatedAtMs = System.currentTimeMillis();
    saveAtomic(d, false);
    return d;
  }

  public CharacterDefinitionModel duplicate(CharacterDefinitionModel src) {
    CharacterDefinitionModel c = src.copy();
    c.id = "char_" + UUID.randomUUID().toString().substring(0, 8);
    c.displayName = src.displayName + " (نسخة)";
    c.revision = 1;
    c.updatedAtMs = System.currentTimeMillis();
    saveAtomic(c, false);
    return c;
  }

  public boolean rename(CharacterDefinitionModel def, String newName) {
    if (newName == null || newName.trim().isEmpty()) return false;
    def.displayName = newName.trim();
    return saveAtomic(def, true);
  }

  public boolean delete(String id) {
    boolean ok = fileFor(id).delete();
    //noinspection ResultOfMethodCallIgnored
    backupFor(id).delete();
    return ok;
  }

  public CharacterDefinitionModel importJson(String jsonText) {
    try {
      JSONObject o = new JSONObject(jsonText);
      CharacterDefinitionModel d = CharacterDefinitionModel.fromJson(o);
      d.id = "char_" + UUID.randomUUID().toString().substring(0, 8);
      d.revision = 1;
      d.updatedAtMs = System.currentTimeMillis();
      if (saveAtomic(d, false)) return d;
      return null;
    } catch (Exception e) {
      return null;
    }
  }

  public boolean saveAtomic(CharacterDefinitionModel def, boolean bumpRevision) {
    if (def == null) return false;
    def.clamp();
    if (bumpRevision) def.revision += 1;
    def.updatedAtMs = System.currentTimeMillis();
    File target = fileFor(def.id);
    File tmp = new File(target.getParentFile(), target.getName() + ".tmp");
    File bak = backupFor(def.id);
    try {
      byte[] bytes = def.toJson().toString(2).getBytes(StandardCharsets.UTF_8);
      FileOutputStream fos = new FileOutputStream(tmp);
      try {
        fos.write(bytes);
        fos.flush();
        fos.getFD().sync();
      } finally {
        fos.close();
      }
      if (target.exists()) {
        copyFile(target, bak);
      }
      if (!tmp.renameTo(target)) {
        copyFile(tmp, target);
        //noinspection ResultOfMethodCallIgnored
        tmp.delete();
      }
      return true;
    } catch (Exception e) {
      //noinspection ResultOfMethodCallIgnored
      tmp.delete();
      return false;
    }
  }

  private static CharacterDefinitionModel readFileSafe(File file) {
    if (file == null || !file.exists() || !file.isFile()) return null;
    try {
      FileInputStream fis = new FileInputStream(file);
      ByteArrayOutputStream bos = new ByteArrayOutputStream();
      try {
        byte[] buf = new byte[4096];
        int n;
        while ((n = fis.read(buf)) != -1) {
          bos.write(buf, 0, n);
        }
      } finally {
        fis.close();
      }
      String text = new String(bos.toByteArray(), StandardCharsets.UTF_8);
      return CharacterDefinitionModel.fromJson(new JSONObject(text));
    } catch (Exception e) {
      return null;
    }
  }

  private static void copyFile(File src, File dst) throws Exception {
    FileInputStream in = new FileInputStream(src);
    try {
      FileOutputStream out = new FileOutputStream(dst);
      try {
        byte[] buf = new byte[4096];
        int n;
        while ((n = in.read(buf)) != -1) {
          out.write(buf, 0, n);
        }
        out.flush();
        out.getFD().sync();
      } finally {
        out.close();
      }
    } finally {
      in.close();
    }
  }
}
