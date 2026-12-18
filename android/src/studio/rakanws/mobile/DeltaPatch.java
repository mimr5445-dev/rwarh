package studio.rakanws.mobile;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.zip.InflaterInputStream;

/** Dependency-free ABKDIFF1 decoder. All header and operation integers are big-endian. */
final class DeltaPatch {

  static final int HEADER_SIZE = 52;
  static final long MAX_APK_SIZE = 128L * 1024L * 1024L;
  private static final byte[] MAGIC = new byte[] {65, 66, 75, 68, 73, 70, 70, 49};

  private DeltaPatch() {}

  static byte[] apply(byte[] oldApk, byte[] patch) throws Exception {
    if (oldApk == null || patch == null || patch.length < HEADER_SIZE)
      throw new Exception("Patch ABKDIFF1 غير مكتمل");
    for (int i = 0; i < MAGIC.length; i++)
      if (patch[i] != MAGIC[i]) throw new Exception("ترويسة Patch غير صالحة");
    long newSize = u64(patch, 8);
    if (newSize < 0 || newSize > MAX_APK_SIZE || newSize > Integer.MAX_VALUE)
      throw new Exception("حجم APK المستهدف غير صالح");
    byte[] expectedHash = Arrays.copyOfRange(patch, 16, 48);
    long opCount = u32(patch, 48);
    if (opCount > 1000000) throw new Exception("عدد عمليات Patch كبير جدًا");
    ByteArrayOutputStream out = new ByteArrayOutputStream((int) newSize);
    DataInputStream in =
        new DataInputStream(
            new InflaterInputStream(
                new ByteArrayInputStream(
                    patch, HEADER_SIZE, patch.length - HEADER_SIZE)));
    try {
      for (long i = 0; i < opCount; i++) {
        int type = in.readUnsignedByte();
        if (type == 0) {
          long len = readU32(in);
          if (len > Integer.MAX_VALUE || len > newSize - out.size())
            throw new Exception("INSERT خارج حدود APK");
          byte[] data = new byte[(int) len];
          in.readFully(data);
          out.write(data);
        } else if (type == 1) {
          long oldOffset = readU64(in);
          long len = readU32(in);
          if (
            oldOffset < 0 ||
              len > Integer.MAX_VALUE ||
              oldOffset > oldApk.length ||
              len > oldApk.length - oldOffset ||
              len > newSize - out.size()
          ) throw new Exception("COPY خارج حدود APK القديم");
          out.write(oldApk, (int) oldOffset, (int) len);
        } else throw new Exception("عملية Patch غير معروفة");
      }
      if (in.read() != -1) throw new Exception("بيانات Patch زائدة");
    } finally {
      in.close();
    }
    byte[] result = out.toByteArray();
    if (
      result.length != newSize ||
        !MessageDigest.isEqual(
          expectedHash, MessageDigest.getInstance("SHA-256").digest(result))
    ) throw new Exception("بصمة APK الناتج غير مطابقة");
    return result;
  }

  static String sha256(byte[] data) throws Exception {
    byte[] digest = MessageDigest.getInstance("SHA-256").digest(data);
    StringBuilder out = new StringBuilder(64);
    for (byte b : digest) out.append(String.format("%02x", b & 255));
    return out.toString();
  }

  private static long readU32(DataInputStream in) throws Exception {
    return in.readInt() & 0xffffffffL;
  }

  private static long readU64(DataInputStream in) throws Exception {
    return in.readLong();
  }

  private static long u32(byte[] data, int offset) {
    long value = 0;
    for (int i = 0; i < 4; i++) value = (value << 8) | (data[offset + i] & 255L);
    return value;
  }

  private static long u64(byte[] data, int offset) {
    long value = 0;
    for (int i = 0; i < 8; i++) value = (value << 8) | (data[offset + i] & 255L);
    return value;
  }
}
