package in.stillworks.play;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import android.webkit.WebView;

/**
 * Keeps the WebView media and JS timers active when the screen turns off or the app is backgrounded.
 */
public class StillWorksWebView extends WebView {
    public StillWorksWebView(Context context) {
        super(context);
    }

    public StillWorksWebView(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        if (visibility != View.GONE) {
            super.onWindowVisibilityChanged(View.VISIBLE);
        }
    }
}
