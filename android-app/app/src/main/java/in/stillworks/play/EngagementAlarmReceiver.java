package in.stillworks.play;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.Shader;
import android.os.Build;
import android.os.SystemClock;
import android.webkit.CookieManager;
import androidx.core.app.NotificationCompat;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.UUID;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * Periodic background receiver that fetches personalized Hinglish engagement notifications
 * when StillWorks Play is closed/unused and renders a colorful gradient-blur notification
 * with the StillWorks Play logo.
 */
public class EngagementAlarmReceiver extends BroadcastReceiver {
    private static final String CHANNEL_ID = "stillworks_engagement";
    private static final int NOTIF_ID = 4099;
    private static final int ALARM_REQ_CODE = 4098;
    private static final long INITIAL_DELAY_MS = 45 * 60 * 1000L; // 45 mins
    private static final long REPEAT_INTERVAL_MS = 4 * 60 * 60 * 1000L; // 4 hours

    public static void schedule(Context context) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(context, EngagementAlarmReceiver.class);
            PendingIntent pi = PendingIntent.getBroadcast(
                    context,
                    ALARM_REQ_CODE,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            long triggerAt = SystemClock.elapsedRealtime() + INITIAL_DELAY_MS;
            am.setInexactRepeating(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, REPEAT_INTERVAL_MS, pi);
        } catch (Throwable ignored) {}
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        // Only notify when the user is NOT actively using the app
        if (MainActivity.isAppInForeground) {
            return;
        }
        final PendingResult pendingResult = goAsync();
        Executors.newSingleThreadExecutor().execute(() -> {
            try {
                fetchAndShowNotification(context.getApplicationContext());
            } catch (Throwable ignored) {
            } finally {
                try {
                    pendingResult.finish();
                } catch (Throwable ignored) {}
            }
        });
    }

    private String getOrCreateGuestId(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences("stillworks_bg", Context.MODE_PRIVATE);
        String id = prefs.getString("guest_id", null);
        if (id == null || id.length() < 8) {
            id = "android_bg_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
            prefs.edit().putString("guest_id", id).apply();
        }
        return id;
    }

    private void fetchAndShowNotification(Context ctx) throws Exception {
        String guestId = getOrCreateGuestId(ctx);
        String endpoint = "https://play.stillworks.in/api/notifications/next-engagement?guestId="
                + URLEncoder.encode(guestId, "UTF-8");

        String cookie = "";
        try {
            cookie = CookieManager.getInstance().getCookie("https://play.stillworks.in/");
        } catch (Throwable ignored) {}

        HttpURLConnection conn = (HttpURLConnection) new URL(endpoint).openConnection();
        conn.setConnectTimeout(8000);
        conn.setReadTimeout(8000);
        if (cookie != null && !cookie.isEmpty()) {
            conn.setRequestProperty("Cookie", cookie);
        }
        int code = conn.getResponseCode();
        if (code != 200) {
            conn.disconnect();
            return;
        }

        StringBuilder sb = new StringBuilder();
        try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream()))) {
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
        } finally {
            conn.disconnect();
        }

        JSONObject root = new JSONObject(sb.toString());
        if (!root.optBoolean("ready", false)) return;

        JSONObject notif = root.optJSONObject("notification");
        if (notif == null) return;

        String title = notif.optString("title", "StillWorks Play");
        String body = notif.optString("body", "Kuch naya sunna hai?");
        String artworkUrl = notif.optString("artwork", "");

        Bitmap cover = artworkUrl != null && artworkUrl.startsWith("http")
                ? downloadBitmap(artworkUrl)
                : null;
        Bitmap logoBmp = BitmapFactory.decodeResource(ctx.getResources(), R.mipmap.ic_launcher);
        Bitmap banner = createColorfulGradientBanner(cover, logoBmp);

        showStyledNotification(ctx, title, body, banner, logoBmp);
    }

    private Bitmap downloadBitmap(String urlStr) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            conn.setInstanceFollowRedirects(true);
            try (InputStream is = conn.getInputStream()) {
                return BitmapFactory.decodeStream(is);
            }
        } catch (Throwable e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private Bitmap createColorfulGradientBanner(Bitmap cover, Bitmap logoBmp) {
        int w = 720;
        int h = 360;
        Bitmap out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);

        if (cover != null) {
            Bitmap tiny = Bitmap.createScaledBitmap(cover, 16, 16, true);
            Bitmap blurred = Bitmap.createScaledBitmap(tiny, w, h, true);
            if (tiny != cover) tiny.recycle();
            canvas.drawBitmap(blurred, 0, 0, null);
            if (blurred != out) blurred.recycle();
        }

        Paint grad = new Paint(Paint.ANTI_ALIAS_FLAG);
        grad.setShader(new LinearGradient(
                0, 0, w, h,
                new int[]{
                        Color.argb(190, 124, 58, 237),
                        Color.argb(165, 236, 72, 153),
                        Color.argb(205, 15, 23, 42)
                },
                new float[]{0f, 0.55f, 1f},
                Shader.TileMode.CLAMP
        ));
        canvas.drawRect(0, 0, w, h, grad);

        Paint artPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        if (cover != null) {
            int artSize = 240;
            int left = 48;
            int top = (h - artSize) / 2;
            canvas.drawBitmap(cover, null, new Rect(left, top, left + artSize, top + artSize), artPaint);
        }
        if (logoBmp != null) {
            int logoSize = 96;
            int lx = w - logoSize - 42;
            int ly = (h - logoSize) / 2;
            canvas.drawBitmap(logoBmp, null, new Rect(lx, ly, lx + logoSize, ly + logoSize), artPaint);
        }
        return out;
    }

    private void showStyledNotification(
            Context ctx,
            String title,
            String body,
            Bitmap banner,
            Bitmap logoBmp
    ) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "StillWorks Picks & Reminders",
                    NotificationManager.IMPORTANCE_DEFAULT
            );
            ch.setDescription("Personalized music suggestions and reminders");
            nm.createNotificationChannel(ch);
        }

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(
                ctx,
                NOTIF_ID,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stillworks_notif)
                .setContentTitle(title)
                .setContentText(body)
                .setSubText("StillWorks Play")
                .setColor(Color.parseColor("#8B5CF6"))
                .setAutoCancel(true)
                .setContentIntent(pi)
                .addAction(android.R.drawable.ic_media_play, "Play Now", pi)
                .setStyle(
                        new NotificationCompat.BigPictureStyle()
                                .bigPicture(banner)
                                .bigLargeIcon(logoBmp)
                                .setSummaryText(body)
                );

        if (logoBmp != null) {
            builder.setLargeIcon(logoBmp);
        }

        Notification notif = builder.build();
        nm.notify(NOTIF_ID, notif);
    }
}
