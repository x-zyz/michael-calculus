package com.michael.calculus;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SystemBarTheme")
public class SystemBarTheme extends Plugin {
    @PluginMethod
    public void apply(PluginCall call) {
        String background = call.getString("background", "");
        if (!background.matches("#[0-9a-fA-F]{6}")) {
            call.reject("Expected an opaque background color");
            return;
        }
        int color = Color.parseColor(background);
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark"));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            WebView webView = getBridge().getWebView();
            window.setBackgroundDrawable(new ColorDrawable(color));
            if (webView.getParent() instanceof View container) {
                container.setBackgroundColor(color);
            }
            webView.setBackgroundColor(color);
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                window.setStatusBarColor(color);
                window.setNavigationBarColor(color);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                window.setNavigationBarContrastEnforced(false);
            }
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
            controller.setAppearanceLightStatusBars(!dark);
            controller.setAppearanceLightNavigationBars(!dark);
            call.resolve();
        });
    }
}
