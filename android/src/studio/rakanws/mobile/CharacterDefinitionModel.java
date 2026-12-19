package studio.rakanws.mobile;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Native Android CharacterDefinition model mirroring engine/character/character_contracts.h
 * and engine/character/smooth_character_mesh.h.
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
  public float noseWidth = 0.0f;
  public float lipFullness = 0.0f;
  public float cheekFullness = 0.0f;
  public float eyeSpacing = 0.0f;
  public float browHeight = 0.0f;
  public float chinLength = 0.0f;
  public float gazeYawDeg = 0.0f;
  public String expressionPreset = "neutral"; // neutral | smile | angry | blink | jaw_open | surprise

  // Lip Sync & viewport preferences
  public String lipSyncText = "مرحبا بكم في محرك راكان";
  public boolean lipSyncActive = false;
  public boolean autoBlink = true;
  public int lightingPreset = 0; // 0=Studio, 1=Golden, 2=Cyber

  // Appearance parameters
  public int skinColor = 0xffc69470;
  public String hairStyle = "short"; // short | medium | cap | ponytail | shemagh
  public int hairColor = 0xff1f1916;
  public String topStyle = "jacket"; // tee | jacket | armor | thobe
  public String accessory = "none"; // none | glasses | backpack | circlet
  public int topColor = 0xff28466e;
  public int bottomColor = 0xff1f2735;
  public int shoesColor = 0xff1a1715;

  // Animation, Engine 21.0 physics & quality
  public String clipName = "idle"; // idle | walk | run | wave
  public float animSpeed = 1.0f;
  public float windStrength = 0.35f;   // [0..2.0]
  public float physicsDamping = 0.55f; // [0.1..1.0]
  public float lookAtYawDeg = 0.0f;    // [-65..65]
  // Engine 23.0–25.0 manual Pose Editor overrides
  public float spinePitchDeg = 0.0f;      // [-40..40]
  public float leftArmRaiseDeg = 0.0f;    // [-110..110]
  public float rightArmRaiseDeg = 0.0f;   // [-110..110]
  public float jawOpenOverrideDeg = 0.0f; // [0..28]
  public float elbowBendDeg = 0.0f;       // [0..110]
  public float headTiltDeg = 0.0f;        // [-35..35]
  public float shoulderShrugDeg = 0.0f;   // [-18..24]
  public float kneeSquatDeg = 0.0f;       // [0..55]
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
    noseWidth = clamp(noseWidth, -1.0f, 1.0f);
    lipFullness = clamp(lipFullness, -1.0f, 1.0f);
    cheekFullness = clamp(cheekFullness, -1.0f, 1.0f);
    eyeSpacing = clamp(eyeSpacing, -1.0f, 1.0f);
    browHeight = clamp(browHeight, -1.0f, 1.0f);
    chinLength = clamp(chinLength, -1.0f, 1.0f);
    gazeYawDeg = clamp(gazeYawDeg, -25.0f, 25.0f);

    animSpeed = clamp(animSpeed, 0.25f, 2.25f);
    if (qualityPreset < 0) qualityPreset = 0;
    if (qualityPreset > 3) qualityPreset = 3;
    if (lightingPreset < 0) lightingPreset = 0;
    if (lightingPreset > 2) lightingPreset = 2;
    windStrength = clamp(windStrength, 0.0f, 2.0f);
    physicsDamping = clamp(physicsDamping, 0.1f, 1.0f);
    lookAtYawDeg = clamp(lookAtYawDeg, -65.0f, 65.0f);
    spinePitchDeg = clamp(spinePitchDeg, -40.0f, 40.0f);
    leftArmRaiseDeg = clamp(leftArmRaiseDeg, -110.0f, 110.0f);
    rightArmRaiseDeg = clamp(rightArmRaiseDeg, -110.0f, 110.0f);
    jawOpenOverrideDeg = clamp(jawOpenOverrideDeg, 0.0f, 28.0f);
    elbowBendDeg = clamp(elbowBendDeg, 0.0f, 110.0f);
    headTiltDeg = clamp(headTiltDeg, -35.0f, 35.0f);
    shoulderShrugDeg = clamp(shoulderShrugDeg, -18.0f, 24.0f);
    kneeSquatDeg = clamp(kneeSquatDeg, 0.0f, 55.0f);

    if (lipSyncText == null) {
      lipSyncText = "";
    }
    if (id == null || id.trim().isEmpty()) {
      id = "char_" + UUID.randomUUID().toString().substring(0, 8);
    }
    if (displayName == null || displayName.trim().isEmpty()) {
      displayName = "شخصية بدون اسم";
    }
    if (revision < 1) revision = 1;
  }

  public int expressionId() {
    if ("smile".equals(expressionPreset)) return 1;
    if ("angry".equals(expressionPreset)) return 2;
    if ("blink".equals(expressionPreset)) return 3;
    if ("jaw_open".equals(expressionPreset)) return 4;
    if ("surprise".equals(expressionPreset)) return 5;
    return 0;
  }

  public int hairStyleId() {
    if ("medium".equals(hairStyle)) return 1;
    if ("cap".equals(hairStyle)) return 2;
    if ("ponytail".equals(hairStyle)) return 3;
    if ("shemagh".equals(hairStyle)) return 4;
    return 0;
  }

  public int topStyleId() {
    if ("tee".equals(topStyle)) return 0;
    if ("armor".equals(topStyle)) return 2;
    if ("thobe".equals(topStyle)) return 3;
    return 1;
  }

  public int accessoryId() {
    if ("glasses".equals(accessory)) return 1;
    if ("backpack".equals(accessory)) return 2;
    if ("circlet".equals(accessory)) return 3;
    return 0;
  }

  public int clipId() {
    if ("walk".equals(clipName)) return 1;
    if ("run".equals(clipName)) return 2;
    if ("wave".equals(clipName)) return 3;
    if ("combat".equals(clipName)) return 4;
    if ("talk".equals(clipName)) return 5;
    if ("victory".equals(clipName)) return 6;
    if ("stealth".equals(clipName)) return 7;
    return 0;
  }

  /**
   * Packs parameters into float[32] matching unpackSmoothParams() in engine/core/engine_core.cpp.
   */
  public float[] toNativeParams(
      float animTimeSec, float blinkAmount, float lipJawDeg, float lipRound, float lipSpread
  ) {
    clamp();
    return new float[] {
        heightScale,
        shoulderScale,
        torsoScale,
        limbLengthScale,
        waistScale,
        headScale,
        jawWidth,
        noseLength,
        noseWidth,
        lipFullness,
        cheekFullness,
        eyeSpacing,
        browHeight,
        chinLength,
        gazeYawDeg,
        (float) expressionId(),
        (float) hairStyleId(),
        (float) topStyleId(),
        (float) clipId(),
        animTimeSec,
        clamp(blinkAmount, 0.0f, 1.0f),
        clamp(lipJawDeg, 0.0f, 26.0f),
        clamp(lipRound, 0.0f, 1.0f),
        clamp(lipSpread, 0.0f, 1.0f),
        (float) accessoryId(),
        clamp(windStrength, 0.0f, 2.0f),
        clamp(physicsDamping, 0.1f, 1.0f),
        clamp(lookAtYawDeg, -65.0f, 65.0f),
        clamp(spinePitchDeg, -40.0f, 40.0f),
        clamp(leftArmRaiseDeg, -110.0f, 110.0f),
        clamp(rightArmRaiseDeg, -110.0f, 110.0f),
        clamp(jawOpenOverrideDeg, 0.0f, 28.0f),
        clamp(elbowBendDeg, 0.0f, 110.0f),
        clamp(headTiltDeg, -35.0f, 35.0f),
        clamp(shoulderShrugDeg, -18.0f, 24.0f),
        clamp(kneeSquatDeg, 0.0f, 55.0f)
    };
  }

  /** Packs the 11 PBR ARGB colors matching SmoothMaterialId 0..10 for colored GLB 2.0 export. */
  public int[] toNativeMaterialColors11() {
    int brow = StudioShaderHelper.darkenColor(hairColor, 0.85f);
    int lips = StudioShaderHelper.blendColor(skinColor, 0xff9e3b3a, 0.58f);
    return new int[] {
        skinColor, hairColor, topColor, bottomColor, shoesColor,
        0xfff8fafc, 0xff1e3a5f, brow, 0xff2b0e12, lips, 0xffcbd5e1
    };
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
    c.noseWidth = noseWidth;
    c.lipFullness = lipFullness;
    c.cheekFullness = cheekFullness;
    c.eyeSpacing = eyeSpacing;
    c.browHeight = browHeight;
    c.chinLength = chinLength;
    c.gazeYawDeg = gazeYawDeg;
    c.expressionPreset = expressionPreset;
    c.lipSyncText = lipSyncText;
    c.lipSyncActive = lipSyncActive;
    c.autoBlink = autoBlink;
    c.lightingPreset = lightingPreset;
    c.skinColor = skinColor;
    c.hairStyle = hairStyle;
    c.hairColor = hairColor;
    c.topStyle = topStyle;
    c.accessory = accessory;
    c.topColor = topColor;
    c.bottomColor = bottomColor;
    c.shoesColor = shoesColor;
    c.clipName = clipName;
    c.animSpeed = animSpeed;
    c.windStrength = windStrength;
    c.physicsDamping = physicsDamping;
    c.lookAtYawDeg = lookAtYawDeg;
    c.spinePitchDeg = spinePitchDeg;
    c.leftArmRaiseDeg = leftArmRaiseDeg;
    c.rightArmRaiseDeg = rightArmRaiseDeg;
    c.jawOpenOverrideDeg = jawOpenOverrideDeg;
    c.elbowBendDeg = elbowBendDeg;
    c.headTiltDeg = headTiltDeg;
    c.shoulderShrugDeg = shoulderShrugDeg;
    c.kneeSquatDeg = kneeSquatDeg;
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
    o.put("baseMeshRef", "rakan_smooth_hybrid_v2");
    o.put("rigRef", "rakan_standard_humanoid_36");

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
    face.put("noseWidth", noseWidth);
    face.put("lipFullness", lipFullness);
    face.put("cheekFullness", cheekFullness);
    face.put("eyeSpacing", eyeSpacing);
    face.put("browHeight", browHeight);
    face.put("chinLength", chinLength);
    face.put("gazeYawDeg", gazeYawDeg);
    face.put("expressionPreset", expressionPreset);
    face.put("lipSyncText", lipSyncText);
    face.put("autoBlink", autoBlink);
    o.put("face", face);

    JSONObject app = new JSONObject();
    app.put("skinColor", skinColor);
    app.put("hairStyle", hairStyle);
    app.put("hairColor", hairColor);
    app.put("topStyle", topStyle);
    app.put("accessory", accessory);
    app.put("topColor", topColor);
    app.put("bottomColor", bottomColor);
    app.put("shoesColor", shoesColor);
    app.put("lightingPreset", lightingPreset);
    o.put("appearance", app);

    JSONObject anim = new JSONObject();
    anim.put("clipName", clipName);
    anim.put("animSpeed", animSpeed);
    anim.put("windStrength", windStrength);
    anim.put("physicsDamping", physicsDamping);
    anim.put("lookAtYawDeg", lookAtYawDeg);
    anim.put("spinePitchDeg", spinePitchDeg);
    anim.put("leftArmRaiseDeg", leftArmRaiseDeg);
    anim.put("rightArmRaiseDeg", rightArmRaiseDeg);
    anim.put("jawOpenOverrideDeg", jawOpenOverrideDeg);
    anim.put("elbowBendDeg", elbowBendDeg);
    anim.put("headTiltDeg", headTiltDeg);
    anim.put("shoulderShrugDeg", shoulderShrugDeg);
    anim.put("kneeSquatDeg", kneeSquatDeg);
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
      d.noseWidth = (float) face.optDouble("noseWidth", 0.0);
      d.lipFullness = (float) face.optDouble("lipFullness", 0.0);
      d.cheekFullness = (float) face.optDouble("cheekFullness", 0.0);
      d.eyeSpacing = (float) face.optDouble("eyeSpacing", 0.0);
      d.browHeight = (float) face.optDouble("browHeight", 0.0);
      d.chinLength = (float) face.optDouble("chinLength", 0.0);
      d.gazeYawDeg = (float) face.optDouble("gazeYawDeg", 0.0);
      d.expressionPreset = face.optString("expressionPreset", "neutral");
      d.lipSyncText = face.optString("lipSyncText", d.lipSyncText);
      d.autoBlink = face.optBoolean("autoBlink", true);
    }

    JSONObject app = o.optJSONObject("appearance");
    if (app != null) {
      d.skinColor = app.optInt("skinColor", d.skinColor);
      d.hairStyle = app.optString("hairStyle", d.hairStyle);
      d.hairColor = app.optInt("hairColor", d.hairColor);
      d.topStyle = app.optString("topStyle", d.topStyle);
      d.accessory = app.optString("accessory", "none");
      d.topColor = app.optInt("topColor", d.topColor);
      d.bottomColor = app.optInt("bottomColor", d.bottomColor);
      d.shoesColor = app.optInt("shoesColor", d.shoesColor);
      d.lightingPreset = app.optInt("lightingPreset", 0);
    }

    JSONObject anim = o.optJSONObject("animation");
    if (anim != null) {
      d.clipName = anim.optString("clipName", d.clipName);
      d.animSpeed = (float) anim.optDouble("animSpeed", 1.0);
      d.windStrength = (float) anim.optDouble("windStrength", 0.35);
      d.physicsDamping = (float) anim.optDouble("physicsDamping", 0.55);
      d.lookAtYawDeg = (float) anim.optDouble("lookAtYawDeg", 0.0);
      d.spinePitchDeg = (float) anim.optDouble("spinePitchDeg", 0.0);
      d.leftArmRaiseDeg = (float) anim.optDouble("leftArmRaiseDeg", 0.0);
      d.rightArmRaiseDeg = (float) anim.optDouble("rightArmRaiseDeg", 0.0);
      d.jawOpenOverrideDeg = (float) anim.optDouble("jawOpenOverrideDeg", 0.0);
      d.elbowBendDeg = (float) anim.optDouble("elbowBendDeg", 0.0);
      d.headTiltDeg = (float) anim.optDouble("headTiltDeg", 0.0);
      d.shoulderShrugDeg = (float) anim.optDouble("shoulderShrugDeg", 0.0);
      d.kneeSquatDeg = (float) anim.optDouble("kneeSquatDeg", 0.0);
      d.ikEnabled = anim.optBoolean("ikEnabled", true);
      d.qualityPreset = anim.optInt("qualityPreset", 1);
    }

    d.clamp();
    return d;
  }

  public String computeIntegritySha256() {
    String payload = SCHEMA_VERSION + "|" + id + "|" + displayName + "|" + revision + "|" +
        heightScale + "|" + shoulderScale + "|" + jawWidth + "|" + noseWidth + "|" +
        browHeight + "|" + chinLength + "|" + topStyle + "|" + hairStyle;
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
