package in.stillworks.play;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import androidx.media3.session.SessionCommand;
import androidx.media3.session.SessionResult;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;

/**
 * Media3 MediaSessionService owning ExoPlayer for native audio playback,
 * audio focus, headphone/Bluetooth noisy handling, and lock-screen MediaSession controls.
 */
public class StillWorksMediaService extends MediaSessionService {
    public static final String ACTION_PLAY_URL = "in.stillworks.play.ACTION_PLAY_URL";
    public static final String ACTION_PAUSE = "in.stillworks.play.ACTION_PAUSE";
    public static final String ACTION_RESUME = "in.stillworks.play.ACTION_RESUME";
    public static final String ACTION_SEEK = "in.stillworks.play.ACTION_SEEK";
    public static final String ACTION_STOP = "in.stillworks.play.ACTION_STOP";
    public static final String ACTION_MEDIA_CMD = "in.stillworks.play.ACTION_MEDIA_CMD";
    public static final String EXTRA_CMD = "cmd";

    private ExoPlayer player;
    private MediaSession mediaSession;

    @Override
    public void onCreate() {
        super.onCreate();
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
                dispatchToApp(isPlaying ? "playing" : "paused");
            }

            @Override
            public void onPlaybackStateChanged(int playbackState) {
                if (playbackState == Player.STATE_ENDED) {
                    dispatchToApp("ended");
                }
            }
        });

        mediaSession = new MediaSession.Builder(this, player)
                .setCallback(new MediaSession.Callback() {
                    @NonNull
                    @Override
                    public ListenableFuture<SessionResult> onCustomCommand(
                            @NonNull MediaSession session,
                            @NonNull MediaSession.ControllerInfo controller,
                            @NonNull SessionCommand customCommand,
                            @NonNull Bundle args) {
                        return Futures.immediateFuture(new SessionResult(SessionResult.RESULT_SUCCESS));
                    }
                })
                .build();
    }

    private void dispatchToApp(String cmd) {
        Intent i = new Intent(ACTION_MEDIA_CMD);
        i.setPackage(getPackageName());
        i.putExtra(EXTRA_CMD, cmd);
        sendBroadcast(i);
    }

    @Override
    public int onStartCommand(@Nullable Intent intent, int flags, int startId) {
        super.onStartCommand(intent, flags, startId);
        if (intent == null) return START_STICKY;

        String action = intent.getAction();
        if (ACTION_PLAY_URL.equals(action)) {
            String url = intent.getStringExtra("url");
            String title = intent.getStringExtra("title");
            String artist = intent.getStringExtra("artist");
            String album = intent.getStringExtra("album");
            String artworkUrl = intent.getStringExtra("artworkUrl");
            if (url != null && !url.isEmpty()) {
                MediaMetadata.Builder meta = new MediaMetadata.Builder()
                        .setTitle(title != null ? title : "StillWorks Play")
                        .setArtist(artist != null ? artist : "StillWorks Music")
                        .setAlbumTitle(album != null ? album : "StillWorks Play");
                if (artworkUrl != null && !artworkUrl.isEmpty()) {
                    meta.setArtworkUri(Uri.parse(artworkUrl));
                }
                MediaItem item = new MediaItem.Builder()
                        .setUri(url)
                        .setMediaMetadata(meta.build())
                        .build();
                player.setMediaItem(item);
                player.prepare();
                player.play();
            }
        } else if (ACTION_PAUSE.equals(action)) {
            player.pause();
        } else if (ACTION_RESUME.equals(action)) {
            player.play();
        } else if (ACTION_SEEK.equals(action)) {
            long posMs = intent.getLongExtra("positionMs", 0L);
            player.seekTo(Math.max(0L, posMs));
        } else if (ACTION_STOP.equals(action)) {
            player.stop();
            stopSelf();
        }
        return START_STICKY;
    }

    @Nullable
    @Override
    public MediaSession onGetSession(@NonNull MediaSession.ControllerInfo controllerInfo) {
        return mediaSession;
    }

    @Override
    public void onDestroy() {
        if (mediaSession != null) {
            mediaSession.release();
            mediaSession = null;
        }
        if (player != null) {
            player.release();
            player = null;
        }
        super.onDestroy();
    }
}
