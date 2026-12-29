package no.dekkord.spill;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/** Viser lokalspillet fra appens egne filer. Appen har ikke tilgang til nettet. */
public class MainActivity extends Activity {
  private static final int VELG_FIL = 1;
  private WebView web;
  private ValueCallback<Uri[]> venter;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
    web = new WebView(this);
    web.setBackgroundColor(Color.rgb(16, 16, 25));
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setVerticalScrollBarEnabled(false);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setSupportZoom(false);
    s.setAllowContentAccess(true);
    s.setTextZoom(Math.min(s.getTextZoom(), 130)); // Følger telefonens tekststørrelse så langt skjermene tåler.
    web.addJavascriptInterface(new Bro(), "DekkordApp");
    web.setWebViewClient(new WebViewClient() {
      // Lenker ut av spillet åpnes aldri her inne.
      @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
        return !url.startsWith("file:///android_asset/");
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> svar, FileChooserParams p) {
        if (venter != null) venter.onReceiveValue(null);
        venter = svar;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try { startActivityForResult(i, VELG_FIL); return true; }
        catch (ActivityNotFoundException e) { venter = null; return false; }
      }
    });
    setContentView(web);
    web.loadUrl("file:///android_asset/index.html");
  }

  @Override protected void onActivityResult(int kode, int svar, Intent data) {
    if (kode != VELG_FIL || venter == null) return;
    venter.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(svar, data));
    venter = null;
  }

  @Override public void onBackPressed() {
    web.evaluateJavascript("!!(window.dekkordBack && window.dekkordBack())", new ValueCallback<String>() {
      @Override public void onReceiveValue(String v) { if (!"true".equals(v)) moveTaskToBack(true); }
    });
  }

  @Override protected void onPause() { web.onPause(); super.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

  private final class Bro {
    @JavascriptInterface public void awake(final boolean paa) {
      runOnUiThread(new Runnable() { @Override public void run() {
        if (paa) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      } });
    }

    @JavascriptInterface public void bars(final String farge) {
      runOnUiThread(new Runnable() { @Override public void run() {
        final int c;
        try { c = Color.parseColor(farge); } catch (IllegalArgumentException e) { return; }
        boolean lys = Color.red(c) * 0.3 + Color.green(c) * 0.59 + Color.blue(c) * 0.11 > 150;
        getWindow().setStatusBarColor(c);
        // Lyse ikoner i navigasjonslinjen kan først byttes ut fra Android 8.
        boolean ny = android.os.Build.VERSION.SDK_INT >= 26;
        getWindow().setNavigationBarColor(lys && !ny ? Color.BLACK : c);
        getWindow().getDecorView().setSystemUiVisibility(lys ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | (ny ? 0x10 : 0) : 0);
        web.setBackgroundColor(c);
      } });
    }

    @JavascriptInterface public void save(String navn, final String type, String data) {
      try {
        File mappe = new File(getCacheDir(), Filer.MAPPE);
        if (!mappe.isDirectory() && !mappe.mkdirs()) return;
        final File fil = new File(mappe, navn.replaceAll("[^A-Za-z0-9._-]", "-"));
        FileOutputStream ut = new FileOutputStream(fil);
        try { ut.write(Base64.decode(data, Base64.DEFAULT)); } finally { ut.close(); }
        final Uri uri = new Uri.Builder().scheme("content").authority(Filer.ADRESSE).appendPath(fil.getName()).build();
        runOnUiThread(new Runnable() { @Override public void run() {
          Intent i = new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
          i.setClipData(ClipData.newRawUri(fil.getName(), uri));
          startActivity(Intent.createChooser(i, null));
        } });
      } catch (IOException e) { /* Fullt lager. Spillet fortsetter. */ }
    }
  }
}
