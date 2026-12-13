package in.stillworks.play;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.Shader;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.media.app.NotificationCompat.MediaStyle;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Foreground media service for StillWorks Play.
 * Guarantees immediate startForeground() on Android 8-15, runs all MediaSession/UI updates
 * on the main looper, and lazily initializes ExoPlayer only if native URL playback is requested.
 */
public class StillWorksMediaService extends Service {
    public static final String ACTION_PLAY_URL = "in.stillworks.play.ACTION_PLAY_URL";
    public static final String ACTION_PAUSE = "in.stillworks.play.ACTION_PAUSE";
    public static final String ACTION_RESUME = "in.stillworks.play.ACTION_RESUME";
    public static final String ACTION_SEEK = "in.stillworks.play.ACTION_SEEK";
    public static final String ACTION_STOP = "in.stillworks.play.ACTION_STOP";
    public static final String ACTION_UPDATE_STATE = "in.stillworks.play.ACTION_UPDATE_STATE";
    public static final String ACTION_NOTIF_PLAY_PAUSE = "in.stillworks.play.ACTION_NOTIF_PLAY_PAUSE";
    public static final String ACTION_NOTIF_NEXT = "in.stillworks.play.ACTION_NOTIF_NEXT";
    public static final String ACTION_NOTIF_PREV = "in.stillworks.play.ACTION_NOTIF_PREV";
    public static final String ACTION_MEDIA_CMD = "in.stillworks.play.ACTION_MEDIA_CMD";
    public static final String EXTRA_CMD = "cmd";

    private static final String CHANNEL_ID = "stillworks_playback";
    private static final int NOTIFICATION_ID = 4010;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService artExecutor = Executors.newSingleThreadExecutor();

    private ExoPlayer player;
    private MediaSessionCompat mediaSession;
    private NotificationManager notificationManager;

    private String currentTitle = "StillWorks Play";
    private String currentArtist = "StillWorks Music";
    private String currentAlbum = "StillWorks Play";
    private String currentArtworkUrl = "";
    private Bitmap currentCoverBitmap = null;
    private Bitmap currentStyledBitmap = null;
    private int currentAccentColor = Color.parseColor("#6D28D9");
    private boolean currentIsPlaying = false;
    private long currentDurationMs = 0L;
    private long currentPositionMs = 0L;

    @Override
    public void onCreate() {
        super.onCreate();
        notificationManager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        createNotificationChannel();
        initMediaSession();
    }

    private void initMediaSession() {
        try {
            mediaSession = new MediaSessionCompat(this, "StillWorksPlaySession");
            mediaSession.setFlags(
                    MediaSessionCompat.FLAG_HANDLES_MEDIA_BUTTONS
                            | MediaSessionCompat.FLAG_HANDLES_TRANSPORT_CONTROLS
            );
            mediaSession.setCallback(new MediaSessionCompat.Callback() {
                @Override
                public void onPlay() {
                    if (player != null && player.getMediaItemCount() > 0) {
                        player.play();
                    } else {
                        currentIsPlaying = true;
                        dispatchToApp("play");
                        updateSessionAndNotification(false);
                    }
                }

                @Override
                public void onPause() {
                    if (player != null && player.isPlaying()) {
                        player.pause();
                    } else {
                        currentIsPlaying = false;
                        dispatchToApp("pause");
                        updateSessionAndNotification(false);
                    }
                }

                @Override
                public void onSkipToNext() {
                    dispatchToApp("next");
                }

                @Override
                public void onSkipToPrevious() {
                    dispatchToApp("prev");
                }

                @Override
                public void onSeekTo(long pos) {
                    if (player != null && player.getMediaItemCount() > 0) {
                        player.seekTo(Math.max(0L, pos));
                    }
                    currentPositionMs = Math.max(0L, pos);
                    dispatchToApp("seek:" + currentPositionMs);
                    updateSessionAndNotification(false);
                }

                @Override
                public void onStop() {
                    currentIsPlaying = false;
                    dispatchToApp("pause");
                    stopForegroundCompat();
                    stopSelf();
                }
            });
            mediaSession.setActive(true);
        } catch (Throwable ignored) {
            mediaSession = null;
        }
    }

    private ExoPlayer ensurePlayer() {
        if (player == null) {
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(C.USAGE_MEDIA)
                    .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                    .build();

            player = new ExoPlayer.Builder(this)
                    .setAudioAttributes(attrs, true)
                    .setHandleAudioBecomingNoisy(true)
                    .build();

            player.addListener(new Player.Listener() {
                @Override
                public void onIsPlayingChanged(boolean isPlaying) {
                    currentIsPlaying = isPlaying;
                    dispatchToApp(isPlaying ? "playing" : "paused");
                    updateSessionAndNotification(false);
                }

                @Override
                public void onPlaybackStateChanged(int playbackState) {
                    if (playbackState == Player.STATE_ENDED) {
                        dispatchToApp("ended");
                    }
                }
            });
        }
        return player;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && notificationManager != null) {
            try {
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL_ID,
                        "StillWorks Playback",
                        NotificationManager.IMPORTANCE_LOW
                );
                channel.setDescription("Playback controls and now playing status");
                channel.setShowBadge(false);
                channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                notificationManager.createNotificationChannel(channel);
            } catch (Throwable ignored) {}
        }
    }

    private void dispatchToApp(String cmd) {
        try {
            Intent i = new Intent(ACTION_MEDIA_CMD);
            i.setPackage(getPackageName());
            i.putExtra(EXTRA_CMD, cmd);
            sendBroadcast(i);
        } catch (Throwable ignored) {}
    }

    @Override
    public int onStartCommand(@Nullable Intent intent, int flags, int startId) {
        if (intent == null) {
            ensureForegroundIfNeeded();
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            if (player != null && player.isPlaying()) {
                player.stop();
            }
            currentIsPlaying = false;
            stopForegroundCompat();
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ACTION_UPDATE_STATE.equals(action)) {
            String title = intent.getStringExtra("title");
            String artist = intent.getStringExtra("artist");
            String album = intent.getStringExtra("album");
            String artworkUrl = intent.getStringExtra("artworkUrl");
            currentTitle = (title != null && !title.isEmpty()) ? title : "StillWorks Play";
            currentArtist = (artist != null && !artist.isEmpty()) ? artist : "StillWorks Music";
            currentAlbum = (album != null && !album.isEmpty()) ? album : "StillWorks Play";
            currentIsPlaying = intent.getBooleanExtra("isPlaying", false);
            currentDurationMs = Math.max(0L, intent.getLongExtra("durationMs", 0L));
            currentPositionMs = Math.max(0L, intent.getLongExtra("positionMs", 0L));

            if (artworkUrl != null && !artworkUrl.equals(currentArtworkUrl)) {
                currentArtworkUrl = artworkUrl;
                fetchArtworkAsync(artworkUrl);
            }
            updateSessionAndNotification(true);
        } else if (ACTION_NOTIF_PLAY_PAUSE.equals(action)) {
            if (currentIsPlaying) {
                currentIsPlaying = false;
                dispatchToApp("pause");
            } else {
                currentIsPlaying = true;
                dispatchToApp("play");
            }
            updateSessionAndNotification(true);
        } else if (ACTION_NOTIF_NEXT.equals(action)) {
            dispatchToApp("next");
            updateSessionAndNotification(true);
        } else if (ACTION_NOTIF_PREV.equals(action)) {
            dispatchToApp("prev");
            updateSessionAndNotification(true);
        } else if (ACTION_PLAY_URL.equals(action)) {
            String url = intent.getStringExtra("url");
            String title = intent.getStringExtra("title");
            String artist = intent.getStringExtra("artist");
            String album = intent.getStringExtra("album");
            String artworkUrl = intent.getStringExtra("artworkUrl");
            currentTitle = (title != null && !title.isEmpty()) ? title : "StillWorks Play";
            currentArtist = (artist != null && !artist.isEmpty()) ? artist : "StillWorks Music";
            currentAlbum = (album != null && !album.isEmpty()) ? album : "StillWorks Play";
            if (artworkUrl != null && !artworkUrl.equals(currentArtworkUrl)) {
                currentArtworkUrl = artworkUrl;
                fetchArtworkAsync(artworkUrl);
            }
            if (url != null && !url.isEmpty()) {
                ExoPlayer ep = ensurePlayer();
                MediaItem item = new MediaItem.Builder().setUri(Uri.parse(url)).build();
                ep.setMediaItem(item);
                ep.prepare();
                ep.play();
                currentIsPlaying = true;
            }
            updateSessionAndNotification(true);
        } else if (ACTION_PAUSE.equals(action)) {
            if (player != null && player.isPlaying()) player.pause();
            currentIsPlaying = false;
            updateSessionAndNotification(true);
        } else if (ACTION_RESUME.equals(action)) {
            if (player != null && player.getMediaItemCount() > 0) player.play();
            currentIsPlaying = true;
            updateSessionAndNotification(true);
        } else if (ACTION_SEEK.equals(action)) {
            long posMs = intent.getLongExtra("positionMs", 0L);
            currentPositionMs = Math.max(0L, posMs);
            if (player != null && player.getMediaItemCount() > 0) player.seekTo(currentPositionMs);
            updateSessionAndNotification(true);
        } else {
            ensureForegroundIfNeeded();
        }
        return START_NOT_STICKY;
    }

    private void ensureForegroundIfNeeded() {
        try {
            Notification notif = buildNotification();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIFICATION_ID, notif);
            }
        } catch (Throwable ignored) {}
    }

    private void fetchArtworkAsync(final String urlStr) {
        if (urlStr == null || urlStr.isEmpty()) {
            currentCoverBitmap = null;
            currentStyledBitmap = null;
            return;
        }
        artExecutor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);
                conn.setInstanceFollowRedirects(true);
                conn.connect();
                try (InputStream is = conn.getInputStream()) {
                    Bitmap raw = BitmapFactory.decodeStream(is);
                    if (raw != null) {
                        final Bitmap scaled = Bitmap.createScaledBitmap(raw, 384, 384, true);
                        if (raw != scaled) raw.recycle();
                        final int dominant = extractAccentColor(scaled);
                        final Bitmap styled = createGradientBlurPoster(scaled, dominant);
                        mainHandler.post(() -> {
                            if (urlStr.equals(currentArtworkUrl)) {
                                currentCoverBitmap = scaled;
                                currentStyledBitmap = styled;
                                currentAccentColor = dominant;
                                updateSessionAndNotification(false);
                            }
                        });
                    }
                }
            } catch (Throwable ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private int extractAccentColor(Bitmap bmp) {
        try {
            Bitmap tiny = Bitmap.createScaledBitmap(bmp, 8, 8, true);
            long r = 0, g = 0, b = 0;
            int count = 0;
            for (int y = 0; y < 8; y++) {
                for (int x = 0; x < 8; x++) {
                    int px = tiny.getPixel(x, y);
                    r += Color.red(px);
                    g += Color.green(px);
                    b += Color.blue(px);
                    count++;
                }
            }
            if (tiny != bmp) tiny.recycle();
            return Color.rgb(
                    (int) Math.max(24, Math.min(180, r / count)),
                    (int) Math.max(20, Math.min(160, g / count)),
                    (int) Math.max(36, Math.min(200, b / count))
            );
        } catch (Throwable e) {
            return Color.parseColor("#6D28D9");
        }
    }

    private Bitmap createGradientBlurPoster(Bitmap cover, int accent) {
        int size = 384;
        Bitmap out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);

        Bitmap tiny = Bitmap.createScaledBitmap(cover, 16, 16, true);
        Bitmap blurredBg = Bitmap.createScaledBitmap(tiny, size, size, true);
        if (tiny != cover) tiny.recycle();
        canvas.drawBitmap(blurredBg, 0, 0, null);
        if (blurredBg != out) blurredBg.recycle();

        Paint gradPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        gradPaint.setShader(new LinearGradient(
                0, 0, size, size,
                Color.argb(175, Color.red(accent), Color.green(accent), Color.blue(accent)),
                Color.argb(210, 10, 9, 18),
                Shader.TileMode.CLAMP
        ));
        canvas.drawRect(0, 0, size, size, gradPaint);

        int pad = 32;
        Rect dst = new Rect(pad, pad, size - pad, size - pad);
        Paint artPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        canvas.drawBitmap(cover, null, dst, artPaint);
        return out;
    }

    private void updateSessionAndNotification(boolean ensureForeground) {
        try {
            if (mediaSession != null) {
                long actions = PlaybackStateCompat.ACTION_PLAY
                        | PlaybackStateCompat.ACTION_PAUSE
                        | PlaybackStateCompat.ACTION_PLAY_PAUSE
                        | PlaybackStateCompat.ACTION_SKIP_TO_NEXT
                        | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS
                        | PlaybackStateCompat.ACTION_SEEK_TO
                        | PlaybackStateCompat.ACTION_STOP;

                int state = currentIsPlaying ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED;
                mediaSession.setPlaybackState(
                        new PlaybackStateCompat.Builder()
                                .setActions(actions)
                                .setState(state, currentPositionMs, currentIsPlaying ? 1.0f : 0f)
                                .build()
                );

                MediaMetadataCompat.Builder meta = new MediaMetadataCompat.Builder()
                        .putString(MediaMetadataCompat.METADATA_KEY_TITLE, currentTitle)
                        .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, currentArtist)
                        .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, currentAlbum)
                        .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, currentDurationMs);

                Bitmap artForSession = currentCoverBitmap != null ? currentCoverBitmap : currentStyledBitmap;
                if (artForSession != null && !artForSession.isRecycled()) {
                    meta.putBitmap(MediaMetadataCompat.METADATA_KEY_ART, artForSession);
                    meta.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, artForSession);
                }
                mediaSession.setMetadata(meta.build());
            }

            Notification notif = buildNotification();
            if (ensureForeground) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(NOTIFICATION_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
                } else {
                    startForeground(NOTIFICATION_ID, notif);
                }
            } else if (notificationManager != null) {
                notificationManager.notify(NOTIFICATION_ID, notif);
            }
        } catch (Throwable ignored) {}
    }

    private PendingIntent serviceActionIntent(String action, int requestCode) {
        Intent intent = new Intent(this, StillWorksMediaService.class);
        intent.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getService(this, requestCode, intent, flags);
    }

    private Notification buildNotification() {
        Intent openApp = new Intent(this, MainActivity.class);
        openApp.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
                this,
                100,
                openApp,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        PendingIntent prevIntent = serviceActionIntent(ACTION_NOTIF_PREV, 101);
        PendingIntent playPauseIntent = serviceActionIntent(ACTION_NOTIF_PLAY_PAUSE, 102);
        PendingIntent nextIntent = serviceActionIntent(ACTION_NOTIF_NEXT, 103);

        int playPauseIcon = currentIsPlaying
                ? android.R.drawable.ic_media_pause
                : android.R.drawable.ic_media_play;
        String playPauseLabel = currentIsPlaying ? "Pause" : "Play";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stillworks_notif)
                .setContentTitle(currentTitle)
                .setContentText(currentArtist)
                .setSubText("StillWorks Play")
                .setContentIntent(contentIntent)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(currentIsPlaying)
                .setShowWhen(false)
                .setColor(currentAccentColor)
                .setColorized(true)
                .addAction(android.R.drawable.ic_media_previous, "Previous", prevIntent)
                .addAction(playPauseIcon, playPauseLabel, playPauseIntent)
                .addAction(android.R.drawable.ic_media_next, "Next", nextIntent);

        if (mediaSession != null) {
            builder.setStyle(
                    new MediaStyle()
                            .setMediaSession(mediaSession.getSessionToken())
                            .setShowActionsInCompactView(0, 1, 2)
            );
        }

        if (currentStyledBitmap != null && !currentStyledBitmap.isRecycled()) {
            builder.setLargeIcon(currentStyledBitmap);
        } else if (currentCoverBitmap != null && !currentCoverBitmap.isRecycled()) {
            builder.setLargeIcon(currentCoverBitmap);
        }

        return builder.build();
    }

    private void stopForegroundCompat() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        } catch (Throwable ignored) {}
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        artExecutor.shutdownNow();
        if (mediaSession != null) {
            try {
                mediaSession.setActive(false);
                mediaSession.release();
            } catch (Throwable ignored) {}
            mediaSession = null;
        }
        if (player != null) {
            try {
                player.release();
            } catch (Throwable ignored) {}
            player = null;
        }
        super.onDestroy();
    }
}
