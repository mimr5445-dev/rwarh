package studio.rakanws.mobile;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;

/** Seven native studio presets built only from the existing rakan.film assets. */
final class StudioCatalog {
  static final String EXTRA_STUDIO_ID = "studio_id";

  private StudioCatalog() {}

  static JSONArray studios(Context context) throws Exception {
    JSONObject catalog =
      new JSONObject(FilmModel.read(context.getAssets().open("studios.json")));
    return catalog.getJSONArray("studios");
  }

  static String demoFor(Context context, String id) throws Exception {
    JSONArray studios = studios(context);
    for (int i = 0; i < studios.length(); i++) {
      JSONObject studio = studios.getJSONObject(i);
      if (!id.equals(studio.getString("id"))) continue;
      String stage = studio.getString("stage");
      String actor = studio.getString("actor");
      String sound = studio.getString("sound");
      String look = studio.getString("look");
      if (!FilmModel.stages.containsKey(stage) ||
        !FilmModel.actors.containsKey(actor) ||
        !FilmModel.sounds.containsKey(sound) ||
        !FilmModel.looks.containsKey(look))
        throw new Exception("إعداد الاستوديو غير صالح");
      JSONObject film =
        new JSONObject(FilmModel.read(context.getAssets().open("demo.json")));
      film.put("title", studio.getString("name"));
      JSONObject shot = film.getJSONArray("shots").getJSONObject(0);
      shot.put("title", FilmModel.stages.get(stage));
      shot.put("stage", stage);
      shot.put("actor", actor);
      shot.put("sound", sound);
      shot.put("look", look);
      JSONArray shots = new JSONArray();
      shots.put(shot);
      film.put("shots", shots);
      return film.toString();
    }
    throw new Exception("الاستوديو غير معروف");
  }
}
