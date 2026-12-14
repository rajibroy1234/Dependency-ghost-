package com.dependencyghost.mobile;

import android.app.Activity;
import android.graphics.Color;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.Gravity;
import android.view.inputmethod.EditorInfo;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.net.URL;
import java.util.Locale;
import org.json.JSONObject;
import org.json.JSONTokener;

/** An isolated browser surface for an on-device inspection. It exposes no JS interface to sites. */
public final class InteractiveBrowserView extends LinearLayout {
    public interface Listener {
        boolean isPublicHost(String host);
        void onRequest(String method, String origin);
        void onNavigationStarted(String url);
        void onPageSnapshot(JSONObject page);
        void onDomMutations(int count, String types, String actionId);
        void onUserAction(String actionId, String target);
        void onConsoleMessage(String level, String source, int line);
        void onPageError(String url, String message);
        void onReturnToReport();
    }

    public interface SnapshotCallback {
        void onSnapshot(JSONObject page);
        void onError(Exception error);
    }

    private static final String SNAPSHOT_SCRIPT = "(function(){var a=[...document.querySelectorAll('a[href]')].map(x=>{var u=new URL(x.href),text=(x.innerText||x.textContent||'').trim();return{href:u.origin,text:text.slice(0,120),hint:/privacy|cookie|data-protection|legal/i.test(u.pathname+' '+text)}}).filter(x=>x.hint).map(x=>({href:x.href,text:x.text})).slice(0,80);var e=document.querySelectorAll('*'),t={},n=[];for(var i=0;i<Math.min(e.length,1200);i++){var k=e[i].tagName.toLowerCase();t[k]=(t[k]||0)+1}for(var k in t)n.push(k+':'+t[k]);n.sort((x,y)=>parseInt(y.split(':')[1])-parseInt(x.split(':')[1]));n=n.slice(0,18);var f=[...document.querySelectorAll('input,select,textarea')].slice(0,100).map(x=>({type:(x.type||x.tagName.toLowerCase()).slice(0,40),name:(x.name||'').slice(0,80),id:(x.id||'').slice(0,80),placeholder:(x.placeholder||'').slice(0,120),label:((x.labels&&x.labels[0]?x.labels[0].innerText:'')||'').slice(0,120),required:!!x.required}));var b=[...document.querySelectorAll('button,[role=button],input[type=button],input[type=submit]')].map(x=>(x.innerText||x.value||x.getAttribute('aria-label')||'').trim().slice(0,120)).filter(x=>/(cookie|consent|accept|reject|privacy|preferences)/i.test(x)).slice(0,30);var c=document.cookie.split(';').map(x=>x.split('=')[0].trim().slice(0,100)).filter(Boolean).join('; ').slice(0,500);return JSON.stringify({url:location.href,title:document.title.slice(0,180),domElements:e.length,tagCounts:n,links:a,forms:f,buttons:b,cookies:c})})()";
    private static final String INSTALL_DOM_MONITOR = "(function(){if(window.__dgMutationObserver)return 'ready';window.__dgMutationBuffer=[];window.__dgActions=[];window.__dgChangedFields=new WeakSet();window.__dgActionSeq=window.__dgActionSeq||0;window.__dgCurrentActionId='';function push(target){if(window.__dgActions.length>=100)return;var id='tap-'+Date.now()+'-'+(++window.__dgActionSeq);window.__dgCurrentActionId=id;window.__dgCurrentActionAt=Date.now();window.__dgActions.push({id:id,target:target})}function safeLabel(s){return String(s||'').replace(/\\s+/g,' ').trim().replace(/\\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}\\b/ig,'[contact]').replace(/(?:\\+?\\d[\\d(). -]{7,}\\d)/g,'[number]').slice(0,64)}document.addEventListener('click',function(e){var t=e.target&&e.target.nodeType===1?e.target:e.target&&e.target.parentElement;if(t&&t.closest)t=t.closest('a,button,input,select,textarea,[role=button]')||t;var tag=t&&t.tagName?t.tagName.toLowerCase():'element';var role=t&&t.getAttribute?t.getAttribute('role')||'':'';var label=t&&t.getAttribute?(t.getAttribute('aria-label')||t.getAttribute('title')||((tag==='a'||tag==='button'||role==='button')?(t.innerText||t.textContent||''):'')):'';label=safeLabel(label);push(tag+(role?'/'+role:'')+(label?': '+label:''))},true);document.addEventListener('change',function(e){var t=e.target;if(!t||!t.tagName||!(/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName))||window.__dgChangedFields.has(t))return;window.__dgChangedFields.add(t);var tag=t.tagName.toLowerCase(),type=String(t.type||tag).toLowerCase(),kind=type==='password'?'a password field':type==='search'?'a search field':type==='email'?'an email field':type==='tel'?'a phone field':tag==='select'?'a selection control':type==='checkbox'||type==='radio'?'a choice control':type==='number'?'a numeric field':type==='url'?'a URL field':'a text field';push('changed '+kind)},true);document.addEventListener('submit',function(e){var f=e.target,m=String(f&&f.method||'GET').toUpperCase(),u;try{u=new URL(f&&f.action||location.href).origin}catch(_){u=location.origin}push('form submission: '+m+' to '+u)},true);var ob=new MutationObserver(function(rs){if(window.__dgMutationBuffer.length>=200)return;var types=[...new Set(rs.map(r=>r.type))];window.__dgMutationBuffer.push({count:rs.length,types:types})});if(document.documentElement)ob.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['href','src','class','aria-expanded','hidden']});window.__dgMutationObserver=ob;return 'ready'})()";
    private static final String DRAIN_DOM_MONITOR = "(function(){var a=window.__dgMutationBuffer||[];window.__dgMutationBuffer=[];var actions=window.__dgActions||[];window.__dgActions=[];return JSON.stringify({count:a.reduce((n,x)=>n+x.count,0),types:[...new Set(a.flatMap(x=>x.types||[]))].slice(0,5),actions:actions,actionId:Date.now()-(window.__dgCurrentActionAt||0)<10000?(window.__dgCurrentActionId||''):''})})()";

    private final Activity activity;
    private final Listener listener;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private WebView webView;
    private EditText addressInput;
    private boolean destroyed = false;
    private long navigationCheckGeneration = 0;
    private boolean domPollingStarted = false;

    private final Runnable domPoll = new Runnable() {
        @Override public void run() {
            WebView current = webView;
            if (destroyed || current == null) return;
            current.evaluateJavascript(DRAIN_DOM_MONITOR, value -> {
                if (destroyed || current != webView) return;
                try {
                    JSONObject result = parseJavascriptJson(value);
                    org.json.JSONArray actions = result.optJSONArray("actions");
                    if (actions != null) for (int i = 0; i < actions.length(); i++) {
                        JSONObject action = actions.optJSONObject(i);
                        if (action != null) listener.onUserAction(action.optString("id", ""), action.optString("target", "element"));
                    }
                    int count = result.optInt("count", 0);
                    if (count > 0) listener.onDomMutations(count, result.optString("types", ""), result.optString("actionId", ""));
                } catch (Exception ignored) { }
                if (!destroyed && current == webView) handler.postDelayed(domPoll, 500);
            });
        }
    };

    public InteractiveBrowserView(Activity activity, String initialUrl, Listener listener) {
        super(activity);
        this.activity = activity;
        this.listener = listener;
        setOrientation(VERTICAL);
        setBackgroundColor(Color.WHITE);
        addView(createToolbar(initialUrl), new LayoutParams(LayoutParams.MATCH_PARENT, dp(56)));

        webView = new WebView(activity);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setLoadsImagesAutomatically(true);
        settings.setAllowFileAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        if (Build.VERSION.SDK_INT >= 26) settings.setSafeBrowsingEnabled(true);
        addView(webView, new LayoutParams(LayoutParams.MATCH_PARENT, 0, 1f));

        webView.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage message) {
                if (message.messageLevel() == ConsoleMessage.MessageLevel.ERROR || message.messageLevel() == ConsoleMessage.MessageLevel.WARNING) {
                    listener.onConsoleMessage(message.messageLevel().name(), safeSource(message.sourceId()), message.lineNumber());
                }
                return true;
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String scheme = request.getUrl().getScheme();
                if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) {
                    Toast.makeText(activity, "Only HTTP and HTTPS websites can be opened here.", Toast.LENGTH_SHORT).show();
                    return true;
                }
                if (request.getUrl().getUserInfo() != null) {
                    Toast.makeText(activity, "URLs containing usernames or passwords are blocked.", Toast.LENGTH_SHORT).show();
                    return true;
                }
                return false;
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                try {
                    URL url = new URL(request.getUrl().toString());
                    String host = url.getHost();
                    if (host == null || !isPublicHost(host)) return blockedResponse();
                    String authority = host.toLowerCase(Locale.US) + (url.getPort() == -1 ? "" : ":" + url.getPort());
                    String origin = url.getProtocol().toLowerCase(Locale.US) + "://" + authority;
                    listener.onRequest(request.getMethod(), origin);
                    return super.shouldInterceptRequest(view, request);
                } catch (Exception ignored) {
                    return blockedResponse();
                }
            }

            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                if (addressInput != null) addressInput.setText(url);
                listener.onNavigationStarted(url);
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (destroyed || view != webView) return;
                if (addressInput != null) addressInput.setText(url);
                view.evaluateJavascript(INSTALL_DOM_MONITOR, null);
                view.evaluateJavascript(SNAPSHOT_SCRIPT, value -> {
                    if (destroyed || view != webView) return;
                    try {
                        JSONObject page = parseJavascriptJson(value);
                        if (page.optString("url", "").isEmpty()) page.put("url", url);
                        listener.onPageSnapshot(page);
                    } catch (Exception e) {
                        listener.onPageError(url, "The page loaded, but its DOM snapshot could not be read.");
                    }
                });
                if (!domPollingStarted) {
                    domPollingStarted = true;
                    handler.postDelayed(domPoll, 500);
                }
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request, android.webkit.WebResourceError error) {
                if (request.isForMainFrame()) listener.onPageError(request.getUrl().toString(), "Page load error (code " + error.getErrorCode() + ").");
            }

            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
                if (request.isForMainFrame() && errorResponse != null && errorResponse.getStatusCode() >= 400) {
                    listener.onPageError(request.getUrl().toString(), "Website returned HTTP " + errorResponse.getStatusCode() + ".");
                }
            }
        });
        webView.loadUrl(initialUrl);
    }

    public WebView getWebView() {
        return webView;
    }

    public void captureCurrentPage(SnapshotCallback callback) {
        if (webView == null || destroyed) {
            callback.onError(new IllegalStateException("The inspection browser is closed."));
            return;
        }
        WebView current = webView;
        current.evaluateJavascript(SNAPSHOT_SCRIPT, value -> {
            if (destroyed || current != webView) {
                callback.onError(new IllegalStateException("The inspection browser is closed."));
                return;
            }
            try {
                JSONObject page = parseJavascriptJson(value);
                if (page.optString("url", "").isEmpty()) page.put("url", current.getUrl() == null ? "" : current.getUrl());
                callback.onSnapshot(page);
            } catch (Exception e) {
                callback.onError(e);
            }
        });
    }

    public void dispose() {
        destroyed = true;
        handler.removeCallbacks(domPoll);
        navigationCheckGeneration++;
        if (webView != null) {
            webView.stopLoading();
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            removeView(webView);
            webView.destroy();
            webView = null;
        }
    }

    private LinearLayout createToolbar(String initialUrl) {
        LinearLayout toolbar = new LinearLayout(activity);
        toolbar.setOrientation(HORIZONTAL);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(4), dp(4), dp(4), dp(4));
        toolbar.setBackgroundColor(Color.rgb(24, 25, 31));
        addToolbarButton(toolbar, "‹", "Back", dp(34), () -> { if (webView != null && webView.canGoBack()) webView.goBack(); });
        addToolbarButton(toolbar, "›", "Forward", dp(34), () -> { if (webView != null && webView.canGoForward()) webView.goForward(); });
        addToolbarButton(toolbar, "↻", "Reload", dp(36), () -> { if (webView != null) webView.reload(); });

        addressInput = new EditText(activity);
        addressInput.setSingleLine(true);
        addressInput.setTextSize(14);
        addressInput.setTextColor(Color.WHITE);
        addressInput.setHintTextColor(Color.LTGRAY);
        addressInput.setHint("google.com or website URL");
        addressInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        addressInput.setImeOptions(EditorInfo.IME_ACTION_GO);
        addressInput.setPadding(dp(8), 0, dp(8), 0);
        addressInput.setBackgroundColor(Color.rgb(43, 45, 53));
        addressInput.setText(initialUrl);
        LayoutParams addressParams = new LayoutParams(0, dp(42), 1f);
        addressParams.setMargins(dp(3), 0, dp(3), 0);
        toolbar.addView(addressInput, addressParams);
        addressInput.setOnEditorActionListener((view, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO) {
                navigateFromAddress();
                return true;
            }
            return false;
        });
        addToolbarButton(toolbar, "Go", "Open URL", dp(38), this::navigateFromAddress);
        addToolbarButton(toolbar, "Report", "Return to report", dp(62), listener::onReturnToReport);
        return toolbar;
    }

    private void addToolbarButton(LinearLayout toolbar, String text, String description, int width, Runnable action) {
        TextView button = new TextView(activity);
        button.setText(text);
        button.setContentDescription(description);
        button.setTextColor(Color.WHITE);
        button.setTextSize(text.length() > 2 ? 12 : 20);
        button.setGravity(Gravity.CENTER);
        button.setBackgroundColor(Color.rgb(37, 39, 47));
        LayoutParams params = new LayoutParams(width, dp(42));
        params.setMargins(dp(2), 0, dp(2), 0);
        toolbar.addView(button, params);
        button.setOnClickListener(view -> action.run());
    }

    private void navigateFromAddress() {
        if (webView == null || destroyed) return;
        String address = addressInput.getText() == null ? "" : addressInput.getText().toString().trim();
        if (address.isEmpty()) {
            Toast.makeText(activity, "Enter a website such as google.com.", Toast.LENGTH_SHORT).show();
            return;
        }
        String normalized = WebsiteAddress.normalize(address);
        try {
            URL url = new URL(normalized);
            if ((!("http".equalsIgnoreCase(url.getProtocol()) || "https".equalsIgnoreCase(url.getProtocol()))) || url.getHost() == null || url.getUserInfo() != null) {
                throw new IllegalArgumentException("Only public HTTP/HTTPS URLs are supported.");
            }
            String target = url.toString();
            String host = url.getHost();
            long generation = ++navigationCheckGeneration;
            new Thread(() -> {
                boolean allowed = listener.isPublicHost(host);
                handler.post(() -> {
                    if (destroyed || webView == null || generation != navigationCheckGeneration) return;
                    if (!allowed) {
                        Toast.makeText(activity, "Private or reserved network destinations are blocked.", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    webView.loadUrl(target);
                });
            }, "DependencyGhostHostCheck").start();
        } catch (Exception e) {
            Toast.makeText(activity, "Enter a valid public website URL.", Toast.LENGTH_SHORT).show();
        }
    }

    private boolean isPublicHost(String host) {
        return host != null && !host.isEmpty() && listener.isPublicHost(host);
    }

    private WebResourceResponse blockedResponse() {
        byte[] message = "Blocked by Dependency Ghost local network safety checks".getBytes(StandardCharsets.UTF_8);
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", java.util.Collections.singletonMap("Access-Control-Allow-Origin", "*"), new ByteArrayInputStream(message));
    }

    private JSONObject parseJavascriptJson(String value) throws Exception {
        String decoded = value == null ? "null" : value;
        if (decoded.startsWith("\"") && decoded.endsWith("\"")) decoded = new JSONTokener(decoded).nextValue().toString();
        return new JSONObject(decoded);
    }

    private String safeSource(String source) {
        if (source == null || source.isEmpty()) return "website console";
        try {
            URL url = new URL(source);
            String host = url.getHost();
            if (host.indexOf(':') >= 0 && !host.startsWith("[")) host = "[" + host + "]";
            String authority = host + (url.getPort() == -1 ? "" : ":" + url.getPort());
            return url.getProtocol() + "://" + authority;
        } catch (Exception ignored) {
            return "website console";
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
