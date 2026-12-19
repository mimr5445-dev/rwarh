package studio.rakanws.mobile;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Native Android CharacterDefinition model mirroring engine/character/character_contracts.h.
 * Supports schema migration (v0 -> v1), safe clamping, SHA-256 integrity hash, and Undo/Redo.
 */
public final class CharacterDefinitionModel {
  public static final int SCHEMA_VERSION = 1;

  public String id;
  public String displayName;
  public int revision;
  public long updatedAtMs;

  // Body parameters
  public float heightScale = 1.00f;
  public float shoulderScale = 1.00f;
  public float torsoScale = 1.00f;
  public float limbLengthScale = 1.00f;
  public float waistScale = 1.00f;
  public float headScale = 1.00f;

  // Face parameters
  public float jawWidth = 0.0f;
  public float noseLength = 0.0f;
  public float lipFullness = 0.0f;
  public float cheekFullness = 0.0f;
  public float eyeSpacing = 0.0f;
  public String expressionPreset = "neutral"; // neutral | smile | angry | blink | jaw_open

  // Appearance parameters
  public int skinColor = 0xffc69470;
  public String hairStyle = "short"; // short | medium | cap
  public int hairColor = 0xff1f1916;
  public String topStyle = "jacket"; // tee | jacket | armor
  public int topColor = 0xff28466e;
  public int bottomColor = 0xff1f2735;
  public int shoesColor = 0xff1a1715;

  // Animation & quality
  public String clipName = "idle"; // idle | walk | run | wave
  public float animSpeed = 1.0f;
  public boolean ikEnabled = true;
  public int qualityPreset = 1; // 0=Eco, 1=Balanced, 2=High, 3=Ultra

  public CharacterDefinitionModel() {
    this.id = "char_" + UUID.randomUUID().toString().substring(0, 8);
    this.displayName = "شخصية جديدة";
    this.revision = 1;
    this.updatedAtMs = System.currentTimeMillis();
  }

  private static float clamp(float v, float lo, float hi) {
    if (Float.isNaN(v) || Float.isInfinite(v)) return (lo + hi) * 0.5f;
    return Math.max(lo, Math.min(hi, v));
  }

  public void clamp() {
    heightScale = clamp(heightScale, 0.78f, 1.26f);
    shoulderScale = clamp(shoulderScale, 0.80f, 1.30f);
    torsoScale = clamp(torsoScale, 0.82f, 1.22f);
    limbLengthScale = clamp(limbLengthScale, 0.82f, 1.22f);
    waistScale = clamp(waistScale, 0.78f, 1.32f);
    headScale = clamp(headScale, 0.86f, 1.18f);

    jawWidth = clamp(jawWidth, -1.0f, 1.0f);
    noseLength = clamp(noseLength, -1.0f, 1.0f);
    lipFullness = clamp(lipFullness, -1.0f, 1.0f);
    cheekFullness = clamp(cheekFullness, -1.0f, 1.0f);
    eyeSpacing = clamp(eyeSpacing, -1.0f, 1.0f);

    animSpeed = clamp(animSpeed, 0.25f, 2.25f);
    if (qualityPreset < 0) qualityPreset = 0;
    if (qualityPreset > 3) qualityPreset = 3;

    if (id == null || id.trim().isEmpty()) {
      id = "char_" + UUID.randomUUID().toString().substring(0, 8);
    }
    if (displayName == null || displayName.trim().isEmpty()) {
      displayName = "شخصية بدون اسم";
    }
    if (revision < 1) revision = 1;
  }

  public CharacterDefinitionModel copy() {
    CharacterDefinitionModel c = new CharacterDefinitionModel();
    c.id = id;
    c.displayName = displayName;
    c.revision = revision;
    c.updatedAtMs = updatedAtMs;
    c.heightScale = heightScale;
    c.shoulderScale = shoulderScale;
    c.torsoScale = torsoScale;
    c.limbLengthScale = limbLengthScale;
    c.waistScale = waistScale;
    c.headScale = headScale;
    c.jawWidth = jawWidth;
    c.noseLength = noseLength;
    c.lipFullness = lipFullness;
    c.cheekFullness = cheekFullness;
    c.eyeSpacing = eyeSpacing;
    c.expressionPreset = expressionPreset;
    c.skinColor = skinColor;
    c.hairStyle = hairStyle;
    c.hairColor = hairColor;
    c.topStyle = topStyle;
    c.topColor = topColor;
    c.bottomColor = bottomColor;
    c.shoesColor = shoesColor;
    c.clipName = clipName;
    c.animSpeed = animSpeed;
    c.ikEnabled = ikEnabled;
    c.qualityPreset = qualityPreset;
    return c;
  }

  public JSONObject toJson() throws JSONException {
    clamp();
    JSONObject o = new JSONObject();
    o.put("schemaVersion", SCHEMA_VERSION);
    o.put("id", id);
    o.put("displayName", displayName);
    o.put("revision", revision);
    o.put("updatedAtMs", updatedAtMs);
    o.put("baseMeshRef", "rakan_base_humanoid_v1");
    o.put("rigRef", "rakan_standard_humanoid_20");

    JSONObject body = new JSONObject();
    body.put("heightScale", heightScale);
    body.put("shoulderScale", shoulderScale);
    body.put("torsoScale", torsoScale);
    body.put("limbLengthScale", limbLengthScale);
    body.put("waistScale", waistScale);
    body.put("headScale", headScale);
    o.put("body", body);

    JSONObject face = new JSONObject();
    face.put("jawWidth", jawWidth);
    face.put("noseLength", noseLength);
    face.put("lipFullness", lipFullness);
    face.put("cheekFullness", cheekFullness);
    face.put("eyeSpacing", eyeSpacing);
    face.put("expressionPreset", expressionPreset);
    o.put("face", face);

    JSONObject app = new JSONObject();
    app.put("skinColor", skinColor);
    app.put("hairStyle", hairStyle);
    app.put("hairColor", hairColor);
    app.put("topStyle", topStyle);
    app.put("topColor", topColor);
    app.put("bottomColor", bottomColor);
    app.put("shoesColor", shoesColor);
    o.put("appearance", app);

    JSONObject anim = new JSONObject();
    anim.put("clipName", clipName);
    anim.put("animSpeed", animSpeed);
    anim.put("ikEnabled", ikEnabled);
    anim.put("qualityPreset", qualityPreset);
    o.put("animation", anim);

    o.put("integritySha256", computeIntegritySha256());
    return o;
  }

  public static CharacterDefinitionModel fromJson(JSONObject o) {
    CharacterDefinitionModel d = new CharacterDefinitionModel();
    int schema = o.optInt("schemaVersion", 0);
    // Automatic v0 -> v1 migration preserves identity & defaults cleanly
    if (schema < 0 || schema > SCHEMA_VERSION) {
      throw new IllegalArgumentException("unsupported_schema_" + schema);
    }
    d.id = o.optString("id", d.id);
    d.displayName = o.optString("displayName", d.displayName);
    d.revision = Math.max(1, o.optInt("revision", 1));
    d.updatedAtMs = o.optLong("updatedAtMs", System.currentTimeMillis());

    JSONObject body = o.optJSONObject("body");
    if (body != null) {
      d.heightScale = (float) body.optDouble("heightScale", 1.0);
      d.shoulderScale = (float) body.optDouble("shoulderScale", 1.0);
      d.torsoScale = (float) body.optDouble("torsoScale", 1.0);
      d.limbLengthScale = (float) body.optDouble("limbLengthScale", 1.0);
      d.waistScale = (float) body.optDouble("waistScale", 1.0);
      d.headScale = (float) body.optDouble("headScale", 1.0);
    }

    JSONObject face = o.optJSONObject("face");
    if (face != null) {
      d.jawWidth = (float) face.optDouble("jawWidth", 0.0);
      d.noseLength = (float) face.optDouble("noseLength", 0.0);
      d.lipFullness = (float) face.optDouble("lipFullness", 0.0);
      d.cheekFullness = (float) face.optDouble("cheekFullness", 0.0);
      d.eyeSpacing = (float) face.optDouble("eyeSpacing", 0.0);
      d.expressionPreset = face.optString("expressionPreset", "neutral");
    }

    JSONObject app = o.optJSONObject("appearance");
    if (app != null) {
      d.skinColor = app.optInt("skinColor", d.skinColor);
      d.hairStyle = app.optString("hairStyle", d.hairStyle);
      d.hairColor = app.optInt("hairColor", d.hairColor);
      d.topStyle = app.optString("topStyle", d.topStyle);
      d.topColor = app.optInt("topColor", d.topColor);
      d.bottomColor = app.optInt("bottomColor", d.bottomColor);
      d.shoesColor = app.optInt("shoesColor", d.shoesColor);
    }

    JSONObject anim = o.optJSONObject("animation");
    if (anim != null) {
      d.clipName = anim.optString("clipName", d.clipName);
      d.animSpeed = (float) anim.optDouble("animSpeed", 1.0);
      d.ikEnabled = anim.optBoolean("ikEnabled", true);
      d.qualityPreset = anim.optInt("qualityPreset", 1);
    }

    d.clamp();
    return d;
  }

  public String computeIntegritySha256() {
    String payload = SCHEMA_VERSION + "|" + id + "|" + displayName + "|" + revision + "|" +
        heightScale + "|" + shoulderScale + "|" + jawWidth + "|" + topStyle + "|" + hairStyle;
    try {
      MessageDigest md = MessageDigest.getInstance("SHA-256");
      byte[] digest = md.digest(payload.getBytes(StandardCharsets.UTF_8));
      StringBuilder sb = new StringBuilder(digest.length * 2);
      for (byte b : digest) {
        sb.append(String.format("%02x", b));
      }
      return sb.toString();
    } catch (Exception e) {
      return Integer.toHexString(payload.hashCode());
    }
  }

  /** Bounded Undo/Redo snapshot history mirroring engine/character/character_lod.h. */
  public static final class History {
    private static final int MAX_STEPS = 40;
    private final List<CharacterDefinitionModel> stack = new ArrayList<>();
    private int cursor = -1;

    public void reset(CharacterDefinitionModel initial) {
      stack.clear();
      stack.add(initial.copy());
      cursor = 0;
    }

    public void push(CharacterDefinitionModel snap) {
      if (cursor + 1 < stack.size()) {
        stack.subList(cursor + 1, stack.size()).clear();
      }
      stack.add(snap.copy());
      if (stack.size() > MAX_STEPS) {
        stack.remove(0);
      } else {
        cursor++;
      }
      cursor = stack.size() - 1;
    }

    public boolean canUndo() {
      return cursor > 0;
    }

    public boolean canRedo() {
      return cursor >= 0 && cursor + 1 < stack.size();
    }

    public CharacterDefinitionModel undo() {
      if (!canUndo()) return null;
      cursor--;
      return stack.get(cursor).copy();
    }

    public CharacterDefinitionModel redo() {
      if (!canRedo()) return null;
      cursor++;
      return stack.get(cursor).copy();
    }
  }
}
