package in.stillworks.play;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import android.webkit.WebView;

/**
 * Keeps the WebView media and JS timers active when the screen turns off or the app is backgrounded.
 */
public class StillWorksWebView extends WebView {
    private boolean keepAliveWhenBackgrounded = false;

    public StillWorksWebView(Context context) {
        super(context);
    }

    public StillWorksWebView(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    public void setKeepAliveWhenBackgrounded(boolean keepAlive) {
        this.keepAliveWhenBackgrounded = keepAlive;
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        try {
            if (keepAliveWhenBackgrounded && visibility != View.GONE) {
                super.onWindowVisibilityChanged(View.VISIBLE);
            } else {
                super.onWindowVisibilityChanged(visibility);
            }
        } catch (Throwable ignored) {
            // Prevent vendor WebView WindowVisibility crashes on background/screen-off transitions
        }
    }
}
