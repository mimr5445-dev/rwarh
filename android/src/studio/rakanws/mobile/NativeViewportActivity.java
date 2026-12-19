package studio.rakanws.mobile;

import android.app.Activity;
import android.opengl.GLES30;
import android.opengl.GLSurfaceView;
import android.opengl.Matrix;
import android.os.Bundle;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/**
 * Interactive OpenGL ES 3.0 viewport Activity rendering a real rotating 3D cube
 * with touch-orbit rotation and live JNI engine status HUD.
 */
public class NativeViewportActivity extends Activity implements GLSurfaceView.Renderer {
    private static final String VERTEX_SHADER =
        "#version 300 es\n" +
        "uniform mat4 uMvp;\n" +
        "layout(location = 0) in vec3 aPos;\n" +
        "layout(location = 1) in vec3 aColor;\n" +
        "out vec3 vColor;\n" +
        "void main() {\n" +
        "  vColor = aColor;\n" +
        "  gl_Position = uMvp * vec4(aPos, 1.0);\n" +
        "}\n";

    private static final String FRAGMENT_SHADER =
        "#version 300 es\n" +
        "precision mediump float;\n" +
        "in vec3 vColor;\n" +
        "out vec4 fragColor;\n" +
        "void main() {\n" +
        "  fragColor = vec4(vColor, 1.0);\n" +
        "}\n";

    // 12 triangles (36 vertices), each: x, y, z, r, g, b
    private static final float[] CUBE_DATA = {
        // Front (+Z) - Gold
        -1,-1, 1, 0.96f,0.77f,0.26f,  1,-1, 1, 0.96f,0.77f,0.26f,  1, 1, 1, 1.00f,0.88f,0.45f,
        -1,-1, 1, 0.96f,0.77f,0.26f,  1, 1, 1, 1.00f,0.88f,0.45f, -1, 1, 1, 0.85f,0.62f,0.18f,
        // Back (-Z) - Cyan
        -1,-1,-1, 0.10f,0.65f,0.85f, -1, 1,-1, 0.15f,0.80f,0.95f,  1, 1,-1, 0.15f,0.80f,0.95f,
        -1,-1,-1, 0.10f,0.65f,0.85f,  1, 1,-1, 0.15f,0.80f,0.95f,  1,-1,-1, 0.08f,0.50f,0.70f,
        // Left (-X) - Indigo
        -1,-1,-1, 0.35f,0.40f,0.95f, -1,-1, 1, 0.35f,0.40f,0.95f, -1, 1, 1, 0.55f,0.58f,1.00f,
        -1,-1,-1, 0.35f,0.40f,0.95f, -1, 1, 1, 0.55f,0.58f,1.00f, -1, 1,-1, 0.28f,0.32f,0.80f,
        // Right (+X) - Coral
         1,-1,-1, 0.95f,0.35f,0.42f,  1, 1,-1, 1.00f,0.50f,0.55f,  1, 1, 1, 1.00f,0.50f,0.55f,
         1,-1,-1, 0.95f,0.35f,0.42f,  1, 1, 1, 1.00f,0.50f,0.55f,  1,-1, 1, 0.80f,0.25f,0.32f,
        // Top (+Y) - Emerald
        -1, 1,-1, 0.18f,0.82f,0.58f, -1, 1, 1, 0.28f,0.92f,0.68f,  1, 1, 1, 0.28f,0.92f,0.68f,
        -1, 1,-1, 0.18f,0.82f,0.58f,  1, 1, 1, 0.28f,0.92f,0.68f,  1, 1,-1, 0.12f,0.68f,0.48f,
        // Bottom (-Y) - Slate
        -1,-1,-1, 0.22f,0.28f,0.38f,  1,-1,-1, 0.22f,0.28f,0.38f,  1,-1, 1, 0.32f,0.40f,0.52f,
        -1,-1,-1, 0.22f,0.28f,0.38f,  1,-1, 1, 0.32f,0.40f,0.52f, -1,-1, 1, 0.18f,0.22f,0.30f,
    };

    private GLSurfaceView glView;
    private TextView hudText;
    private AndroidAudioPlayer audioPlayer;
    private long engineHandle = 0L;
    private int program = 0;
    private int uMvpLoc = -1;
    private FloatBuffer cubeBuffer;
    private final float[] projMatrix = new float[16];
    private final float[] viewMatrix = new float[16];
    private final float[] modelMatrix = new float[16];
    private final float[] vpMatrix = new float[16];
    private final float[] mvpMatrix = new float[16];
    private volatile float yawDeg = 35f;
    private volatile float pitchDeg = 22f;
    private float lastTouchX = 0f;
    private float lastTouchY = 0f;
    private long startTimeMs = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        startTimeMs = System.currentTimeMillis();

        ByteBuffer bb = ByteBuffer.allocateDirect(CUBE_DATA.length * 4);
        bb.order(ByteOrder.nativeOrder());
        cubeBuffer = bb.asFloatBuffer();
        cubeBuffer.put(CUBE_DATA).position(0);

        if (NativeEngineBridge.isLoaded()) {
            engineHandle = NativeEngineBridge.nativeCreate(
                getCacheDir().getAbsolutePath(),
                getFilesDir().getAbsolutePath()
            );
        }

        FrameLayout container = new FrameLayout(this);

        glView = new GLSurfaceView(this);
        glView.setEGLContextClientVersion(3);
        glView.setRenderer(this);
        glView.setRenderMode(GLSurfaceView.RENDERMODE_CONTINUOUSLY);
        container.addView(glView, new FrameLayout.LayoutParams(-1, -1));

        LinearLayout overlay = new LinearLayout(this);
        overlay.setOrientation(LinearLayout.VERTICAL);
        overlay.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        overlay.setPadding(36, 48, 36, 24);
        overlay.setBackgroundColor(0x990a0f1e);

        TextView backBtn = new TextView(this);
        backBtn.setText("→  رجوع للاستوديوهات");
        backBtn.setTextColor(0xfff5c542);
        backBtn.setTextSize(16);
        backBtn.setPadding(0, 0, 0, 12);
        backBtn.setOnClickListener(v -> finish());
        overlay.addView(backBtn);

        String appVer = "3.1.12";
        try {
            appVer = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception ignored) {}
        hudText = new TextView(this);
        hudText.setText("v" + appVer + " · OpenGL ES 3.0 · مكعب 3D · اسحب لتدوير الكاميرا" +
            (engineHandle != 0L ? " · JNI متصل" : " · وضع Java"));
        hudText.setTextColor(0xfff8fafc);
        hudText.setTextSize(14);
        overlay.addView(hudText);

        audioPlayer = new AndroidAudioPlayer();
        TextView audioBtn = new TextView(this);
        audioBtn.setText("🔊  اختبار الصوت (AudioTrack 440Hz)");
        audioBtn.setTextColor(0xff38bdf8);
        audioBtn.setTextSize(14);
        audioBtn.setPadding(0, 12, 0, 0);
        audioBtn.setOnClickListener(v -> {
            if (audioPlayer != null) audioPlayer.playChime(0.6f);
        });
        overlay.addView(audioBtn);

        TextView exportBtn = new TextView(this);
        exportBtn.setText("🎬  اختبار تصدير MP4 (MediaCodec)");
        exportBtn.setTextColor(0xff4ade80);
        exportBtn.setTextSize(14);
        exportBtn.setPadding(0, 10, 0, 0);
        exportBtn.setOnClickListener(v -> {
            exportBtn.setText("⏳  جاري التصدير...");
            new Thread(() -> {
                final String result = QuickMp4Exporter.exportSampleMp4(getApplicationContext());
                exportBtn.post(() -> exportBtn.setText("🎬  " + result));
            }).start();
        });
        overlay.addView(exportBtn);

        FrameLayout.LayoutParams overlayParams = new FrameLayout.LayoutParams(-1, -2);
        overlayParams.gravity = Gravity.TOP;
        container.addView(overlay, overlayParams);

        setContentView(container);
    }

    private int compileShader(int type, String src) {
        int s = GLES30.glCreateShader(type);
        GLES30.glShaderSource(s, src);
        GLES30.glCompileShader(s);
        return s;
    }

    @Override
    public void onSurfaceCreated(GL10 unused, EGLConfig config) {
        GLES30.glEnable(GLES30.GL_DEPTH_TEST);
        int vs = compileShader(GLES30.GL_VERTEX_SHADER, VERTEX_SHADER);
        int fs = compileShader(GLES30.GL_FRAGMENT_SHADER, FRAGMENT_SHADER);
        program = GLES30.glCreateProgram();
        GLES30.glAttachShader(program, vs);
        GLES30.glAttachShader(program, fs);
        GLES30.glLinkProgram(program);
        GLES30.glDeleteShader(vs);
        GLES30.glDeleteShader(fs);
        uMvpLoc = GLES30.glGetUniformLocation(program, "uMvp");

        Matrix.setLookAtM(viewMatrix, 0, 0f, 0f, 5.2f, 0f, 0f, 0f, 0f, 1f, 0f);
        if (engineHandle != 0L) {
            NativeEngineBridge.nativeSurfaceCreated(
                engineHandle, glView.getWidth(), glView.getHeight()
            );
        }
    }

    @Override
    public void onSurfaceChanged(GL10 unused, int width, int height) {
        GLES30.glViewport(0, 0, width, height);
        float ratio = (float) width / Math.max(1f, (float) height);
        Matrix.perspectiveM(projMatrix, 0, 48f, ratio, 0.1f, 100f);
        Matrix.multiplyMM(vpMatrix, 0, projMatrix, 0, viewMatrix, 0);
        if (engineHandle != 0L) {
            NativeEngineBridge.nativeSurfaceChanged(engineHandle, width, height);
        }
    }

    @Override
    public void onDrawFrame(GL10 unused) {
        GLES30.glClearColor(0.04f, 0.07f, 0.14f, 1.0f);
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT | GLES30.GL_DEPTH_BUFFER_BIT);

        float t = (System.currentTimeMillis() - startTimeMs) * 0.001f;
        Matrix.setIdentityM(modelMatrix, 0);
        Matrix.rotateM(modelMatrix, 0, pitchDeg, 1f, 0f, 0f);
        Matrix.rotateM(modelMatrix, 0, yawDeg + t * 28f, 0f, 1f, 0f);
        Matrix.multiplyMM(mvpMatrix, 0, vpMatrix, 0, modelMatrix, 0);

        GLES30.glUseProgram(program);
        GLES30.glUniformMatrix4fv(uMvpLoc, 1, false, mvpMatrix, 0);

        int stride = 6 * 4;
        cubeBuffer.position(0);
        GLES30.glEnableVertexAttribArray(0);
        GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, stride, cubeBuffer);

        cubeBuffer.position(3);
        GLES30.glEnableVertexAttribArray(1);
        GLES30.glVertexAttribPointer(1, 3, GLES30.GL_FLOAT, false, stride, cubeBuffer);

        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 36);
        GLES30.glDisableVertexAttribArray(0);
        GLES30.glDisableVertexAttribArray(1);
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            lastTouchX = event.getX();
            lastTouchY = event.getY();
        } else if (action == MotionEvent.ACTION_MOVE) {
            float dx = event.getX() - lastTouchX;
            float dy = event.getY() - lastTouchY;
            lastTouchX = event.getX();
            lastTouchY = event.getY();
            yawDeg += dx * 0.45f;
            pitchDeg = Math.max(-80f, Math.min(80f, pitchDeg + dy * 0.45f));
        }
        return true;
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (glView != null) glView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (glView != null) glView.onResume();
    }

    @Override
    protected void onDestroy() {
        if (audioPlayer != null) {
            audioPlayer.stop();
            audioPlayer = null;
        }
        if (engineHandle != 0L) {
            NativeEngineBridge.nativeDestroy(engineHandle);
            engineHandle = 0L;
        }
        super.onDestroy();
    }
}
